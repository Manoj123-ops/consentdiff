import {
  DEFAULT_REDACTION_POLICY,
  type RedactionPolicy,
  type ResolvedConsentDiffConfig,
  extractHostname,
  extractRegistrableDomain,
  isThirdPartyDomain,
  redactUrl,
  validateTargetUrl
} from "@consentdiff/core";
import { NetworkMonitor } from "@consentdiff/network-monitor";
import type {
  DomainInventoryEntry,
  NetworkObservation,
  ScriptObservation,
  TimingPhase
} from "@consentdiff/snapshot-schema";
import { StorageMonitor, type RawStorageEvent } from "@consentdiff/storage-monitor";
import { chromium, type Browser, type BrowserContext, type Page } from "playwright";

export interface NavigationEvent {
  url: string;
  timingPhase: TimingPhase;
  relativeTimeMs: number;
}

export interface BrowserCaptureResult {
  browserVersion: string;
  domains: DomainInventoryEntry[];
  requests: NetworkObservation[];
  cookies: ReturnType<StorageMonitor["getCookieObservations"]>;
  storage: ReturnType<StorageMonitor["getStorageObservations"]>;
  scripts: ScriptObservation[];
  navigations: NavigationEvent[];
  redaction: {
    enabled: boolean;
    redactedQueryParamsCount: number;
    redactedHeadersCount: number;
    sensitiveValuesFingerprinted: boolean;
  };
}

export function buildDomainInventory(
  requests: NetworkObservation[],
  scripts: ScriptObservation[],
  cookies: ReturnType<StorageMonitor["getCookieObservations"]>,
  targetUrl: string
): DomainInventoryEntry[] {
  const map = new Map<string, DomainInventoryEntry>();

  const ensure = (
    domain: string,
    registrableDomain: string,
    thirdParty: boolean
  ): DomainInventoryEntry => {
    const existing = map.get(domain);
    if (existing) return existing;
    const entry: DomainInventoryEntry = {
      domain,
      registrableDomain,
      thirdParty,
      requestCount: 0,
      scriptCount: 0,
      cookieCount: 0
    };
    map.set(domain, entry);
    return entry;
  };

  for (const req of requests) {
    const entry = ensure(req.hostname, req.registrableDomain, req.thirdParty);
    entry.requestCount += 1;
  }

  for (const script of scripts) {
    let hostname = "";
    try {
      hostname = extractHostname(script.url);
    } catch {
      continue;
    }
    const registrable = extractRegistrableDomain(hostname);
    const entry = ensure(hostname, registrable, script.external);
    entry.scriptCount += 1;
  }

  for (const cookie of cookies) {
    if (cookie.action === "deleted") continue;
    const cleanDomain = cookie.domain.replace(/^\./, "").toLowerCase();
    const registrable = extractRegistrableDomain(cleanDomain);
    const targetRegistrable = extractRegistrableDomain(extractHostname(targetUrl));
    const entry = ensure(
      cleanDomain,
      registrable,
      registrable !== targetRegistrable
    );
    entry.cookieCount += 1;
  }

  return Array.from(map.values()).sort((a, b) =>
    a.domain.localeCompare(b.domain)
  );
}

export class BrowserSession {
  private readonly config: ResolvedConsentDiffConfig;
  private readonly redactionPolicy: RedactionPolicy;
  private timingPhase: TimingPhase = "before-consent";
  private readonly startTimeMs = Date.now();

  private browser: Browser | null = null;
  private context: BrowserContext | null = null;
  private page: Page | null = null;

  private readonly networkMonitor: NetworkMonitor;
  private readonly storageMonitor: StorageMonitor;
  private readonly scripts: ScriptObservation[] = [];
  private readonly navigations: NavigationEvent[] = [];

  constructor(config: ResolvedConsentDiffConfig) {
    this.config = config;
    this.redactionPolicy = {
      ...DEFAULT_REDACTION_POLICY,
      enabled: config.privacy.redactSensitiveData,
      sensitiveQueryParams: config.privacy.sensitiveQueryParams,
      sensitiveHeaders: config.privacy.sensitiveHeaders
    };

    const getTimingPhase = () => this.timingPhase;
    const getRelativeTimeMs = () => Date.now() - this.startTimeMs;

    this.networkMonitor = new NetworkMonitor({
      targetUrl: config.target,
      redactionPolicy: this.redactionPolicy,
      enabled: config.capture.network,
      getTimingPhase,
      getRelativeTimeMs
    });

    this.storageMonitor = new StorageMonitor({
      cookiesEnabled: config.capture.cookies,
      localStorageEnabled: config.capture.localStorage,
      sessionStorageEnabled: config.capture.sessionStorage,
      getTimingPhase,
      getRelativeTimeMs
    });
  }

  public setTimingPhase(phase: TimingPhase): void {
    this.timingPhase = phase;
  }

  public getTimingPhase(): TimingPhase {
    return this.timingPhase;
  }

  public getPage(): Page {
    if (!this.page) {
      throw new Error("BrowserSession has not been started.");
    }
    return this.page;
  }

  public async start(): Promise<void> {
    validateTargetUrl(this.config.target, {
      allowLocalhost: this.config.privacy.allowLocalhost,
      allowPrivateNetworks: this.config.privacy.allowPrivateNetworks
    });

    this.browser = await chromium.launch({
      headless: this.config.browser.headless
    });

    this.context = await this.browser.newContext({
      viewport: this.config.browser.viewport
    });

    if (this.config.capture.localStorage || this.config.capture.sessionStorage) {
      await this.context.addInitScript(StorageMonitor.getBrowserInitScript());
    }

    this.page = await this.context.newPage();
    this.page.setDefaultTimeout(this.config.browser.timeoutMs);

    if (this.config.capture.localStorage || this.config.capture.sessionStorage) {
      await this.page.exposeFunction(
        "__consentdiffRecordStorage",
        (event: RawStorageEvent) => {
          this.storageMonitor.recordStorageEvent(event);
        }
      );
    }

    this.networkMonitor.attach(this.page);

    if (this.config.capture.scripts) {
      this.page.on("request", (req) => {
        if (req.resourceType() !== "script") return;
        const rawUrl = req.url();
        if (!rawUrl.startsWith("http://") && !rawUrl.startsWith("https://")) {
          return;
        }
        const parsed = new URL(rawUrl);
        const { redactedUrl } = redactUrl(rawUrl, this.redactionPolicy);
        this.scripts.push({
          url: redactedUrl,
          origin: parsed.origin,
          external: isThirdPartyDomain(this.config.target, rawUrl),
          loadOrder: this.scripts.length,
          timingPhase: this.timingPhase
        });
      });
    }

    this.page.on("framenavigated", (frame) => {
      if (frame === this.page?.mainFrame()) {
        const rawUrl = frame.url();
        if (rawUrl.startsWith("http://") || rawUrl.startsWith("https://")) {
          this.navigations.push({
            url: redactUrl(rawUrl, this.redactionPolicy).redactedUrl,
            timingPhase: this.timingPhase,
            relativeTimeMs: Math.max(0, Date.now() - this.startTimeMs)
          });
        }
      }
    });

    await this.page.goto(this.config.target, {
      waitUntil: "domcontentloaded",
      timeout: this.config.browser.timeoutMs
    });

    await this.page.waitForLoadState("networkidle").catch(() => undefined);
    await this.syncCookies();
  }

  public async syncCookies(): Promise<void> {
    if (!this.context || !this.config.capture.cookies) return;
    const cookies = await this.context.cookies();
    this.storageMonitor.syncCookies(cookies);
  }

  public async closeAndCollect(): Promise<BrowserCaptureResult> {
    await this.syncCookies();
    const browserVersion = this.browser?.version() ?? "unknown";

    await this.context?.close().catch(() => undefined);
    await this.browser?.close().catch(() => undefined);
    this.context = null;
    this.browser = null;
    this.page = null;

    const requests = this.networkMonitor.getObservations();
    const cookies = this.storageMonitor.getCookieObservations();
    const storage = this.storageMonitor.getStorageObservations();
    const domains = buildDomainInventory(
      requests,
      this.scripts,
      cookies,
      this.config.target
    );
    const stats = this.networkMonitor.getRedactionStats();

    return {
      browserVersion,
      domains,
      requests,
      cookies,
      storage,
      scripts: [...this.scripts],
      navigations: [...this.navigations],
      redaction: {
        enabled: this.config.privacy.redactSensitiveData,
        redactedQueryParamsCount: stats.redactedQueryParamsCount,
        redactedHeadersCount: stats.redactedHeadersCount,
        sensitiveValuesFingerprinted: true
      }
    };
  }
}
