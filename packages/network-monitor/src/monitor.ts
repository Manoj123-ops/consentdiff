import {
  DEFAULT_REDACTION_POLICY,
  type RedactionPolicy,
  extractHostname,
  extractRegistrableDomain,
  isThirdPartyDomain,
  redactHeaders,
  redactUrl
} from "@consentdiff/core";
import type { NetworkObservation, TimingPhase } from "@consentdiff/snapshot-schema";

export interface PlaywrightRequestLike {
  url(): string;
  method(): string;
  resourceType(): string;
  headers(): Record<string, string>;
  redirectedFrom(): PlaywrightRequestLike | null;
  frame?(): { url(): string } | null;
}

export interface PlaywrightResponseLike {
  status(): number;
  request(): PlaywrightRequestLike;
}

export interface PlaywrightPageLike {
  on(event: "request", listener: (req: PlaywrightRequestLike) => void): void;
  on(event: "response", listener: (res: PlaywrightResponseLike) => void): void;
}

export interface NetworkMonitorOptions {
  targetUrl: string;
  redactionPolicy?: RedactionPolicy;
  enabled?: boolean;
  getTimingPhase: () => TimingPhase;
  getRelativeTimeMs: () => number;
}

interface PendingRequestRecord {
  observation: NetworkObservation;
}

export class NetworkMonitor {
  private readonly targetUrl: string;
  private readonly redactionPolicy: RedactionPolicy;
  private readonly enabled: boolean;
  private readonly getTimingPhase: () => TimingPhase;
  private readonly getRelativeTimeMs: () => number;

  private readonly records = new Map<PlaywrightRequestLike, PendingRequestRecord>();
  private readonly orderedRecords: PendingRequestRecord[] = [];
  private redactedQueryParamsCount = 0;
  private redactedHeadersCount = 0;

  constructor(options: NetworkMonitorOptions) {
    this.targetUrl = options.targetUrl;
    this.redactionPolicy = options.redactionPolicy ?? DEFAULT_REDACTION_POLICY;
    this.enabled = options.enabled ?? true;
    this.getTimingPhase = options.getTimingPhase;
    this.getRelativeTimeMs = options.getRelativeTimeMs;
  }

  public attach(page: PlaywrightPageLike): void {
    if (!this.enabled) return;

    page.on("request", (request) => {
      this.handleRequest(request);
    });

    page.on("response", (response) => {
      this.handleResponse(response);
    });
  }

  private handleRequest(request: PlaywrightRequestLike): void {
    const rawUrl = request.url();
    if (!rawUrl.startsWith("http://") && !rawUrl.startsWith("https://")) {
      return;
    }

    const { redactedUrl, redactedParams } = redactUrl(rawUrl, this.redactionPolicy);
    this.redactedQueryParamsCount += redactedParams.length;

    const { redactedHeaderNames } = redactHeaders(
      request.headers(),
      this.redactionPolicy
    );
    this.redactedHeadersCount += redactedHeaderNames.length;

    const hostname = extractHostname(rawUrl);
    const registrableDomain = extractRegistrableDomain(hostname);
    const thirdParty = isThirdPartyDomain(this.targetUrl, rawUrl);

    const redirectChain = this.buildRedirectChain(request);
    const frameUrl = request.frame?.()?.url();
    const initiator =
      frameUrl && (frameUrl.startsWith("http://") || frameUrl.startsWith("https://"))
        ? {
            type: "document",
            url: redactUrl(frameUrl, this.redactionPolicy).redactedUrl
          }
        : undefined;

    const observation: NetworkObservation = {
      url: redactedUrl,
      hostname,
      registrableDomain,
      method: request.method().toUpperCase(),
      resourceType: request.resourceType(),
      thirdParty,
      timingPhase: this.getTimingPhase(),
      relativeTimeMs: Math.max(0, Math.round(this.getRelativeTimeMs())),
      redirectChain,
      initiator
    };

    const record: PendingRequestRecord = { observation };
    this.records.set(request, record);
    this.orderedRecords.push(record);
  }

  private handleResponse(response: PlaywrightResponseLike): void {
    const request = response.request();
    const record = this.records.get(request);
    if (!record) return;
    record.observation.statusCode = response.status();
  }

  private buildRedirectChain(request: PlaywrightRequestLike): string[] {
    const chain: string[] = [];
    let current = request.redirectedFrom();
    while (current) {
      const url = current.url();
      if (url.startsWith("http://") || url.startsWith("https://")) {
        const redacted = redactUrl(url, this.redactionPolicy);
        this.redactedQueryParamsCount += redacted.redactedParams.length;
        chain.unshift(redacted.redactedUrl);
      }
      current = current.redirectedFrom();
    }
    return chain;
  }

  public getObservations(): NetworkObservation[] {
    return this.orderedRecords.map((r) => ({ ...r.observation }));
  }

  public getRedactionStats(): {
    redactedQueryParamsCount: number;
    redactedHeadersCount: number;
  } {
    return {
      redactedQueryParamsCount: this.redactedQueryParamsCount,
      redactedHeadersCount: this.redactedHeadersCount
    };
  }
}
