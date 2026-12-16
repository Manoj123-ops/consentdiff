import { fingerprintValue } from "@consentdiff/core";
import type {
  CookieObservation,
  StorageObservation,
  TimingPhase
} from "@consentdiff/snapshot-schema";

export interface BrowserCookieLike {
  name: string;
  value: string;
  domain: string;
  path: string;
  expires: number;
  httpOnly: boolean;
  secure: boolean;
  sameSite: "Strict" | "Lax" | "None";
}

export interface RawStorageEvent {
  storageType: "localStorage" | "sessionStorage";
  key: string;
  operation: "set" | "remove" | "clear";
  value?: string;
}

export interface StorageMonitorOptions {
  cookiesEnabled?: boolean;
  localStorageEnabled?: boolean;
  sessionStorageEnabled?: boolean;
  getTimingPhase: () => TimingPhase;
  getRelativeTimeMs: () => number;
}

interface StoredCookieState {
  observation: CookieObservation;
}

export class StorageMonitor {
  private readonly cookiesEnabled: boolean;
  private readonly localStorageEnabled: boolean;
  private readonly sessionStorageEnabled: boolean;
  private readonly getTimingPhase: () => TimingPhase;
  private readonly getRelativeTimeMs: () => number;

  private readonly activeCookies = new Map<string, StoredCookieState>();
  private readonly cookieEvents: CookieObservation[] = [];
  private readonly storageEvents: StorageObservation[] = [];

  constructor(options: StorageMonitorOptions) {
    this.cookiesEnabled = options.cookiesEnabled ?? true;
    this.localStorageEnabled = options.localStorageEnabled ?? true;
    this.sessionStorageEnabled = options.sessionStorageEnabled ?? true;
    this.getTimingPhase = options.getTimingPhase;
    this.getRelativeTimeMs = options.getRelativeTimeMs;
  }

  private cookieKey(c: { domain: string; path: string; name: string }): string {
    return `${c.domain}|${c.path}|${c.name}`;
  }

  private formatExpires(expires: number): string {
    if (!Number.isFinite(expires) || expires <= 0) {
      return "session";
    }
    return new Date(expires * 1000).toISOString();
  }

  public syncCookies(currentCookies: BrowserCookieLike[]): void {
    if (!this.cookiesEnabled) return;

    const timingPhase = this.getTimingPhase();
    const seenKeys = new Set<string>();

    for (const cookie of currentCookies) {
      const key = this.cookieKey(cookie);
      seenKeys.add(key);

      const fingerprint = fingerprintValue(cookie.value);
      const expires = this.formatExpires(cookie.expires);
      const prev = this.activeCookies.get(key);

      if (!prev) {
        const obs: CookieObservation = {
          name: cookie.name,
          domain: cookie.domain,
          path: cookie.path || "/",
          action: "created",
          expires,
          secure: cookie.secure,
          httpOnly: cookie.httpOnly,
          sameSite: cookie.sameSite ?? "Unspecified",
          timingPhase,
          valueFingerprint: fingerprint
        };
        this.activeCookies.set(key, { observation: obs });
        this.cookieEvents.push(obs);
      } else {
        const changed =
          prev.observation.valueFingerprint?.sha256Prefix !==
            fingerprint.sha256Prefix ||
          prev.observation.expires !== expires ||
          prev.observation.secure !== cookie.secure ||
          prev.observation.httpOnly !== cookie.httpOnly ||
          prev.observation.sameSite !== cookie.sameSite;

        if (changed) {
          const obs: CookieObservation = {
            name: cookie.name,
            domain: cookie.domain,
            path: cookie.path || "/",
            action: "modified",
            expires,
            secure: cookie.secure,
            httpOnly: cookie.httpOnly,
            sameSite: cookie.sameSite ?? "Unspecified",
            timingPhase,
            valueFingerprint: fingerprint
          };
          this.activeCookies.set(key, { observation: obs });
          this.cookieEvents.push(obs);
        }
      }
    }

    for (const [key, prev] of Array.from(this.activeCookies.entries())) {
      if (!seenKeys.has(key)) {
        this.activeCookies.delete(key);
        this.cookieEvents.push({
          ...prev.observation,
          action: "deleted",
          timingPhase
        });
      }
    }
  }

  public recordStorageEvent(event: RawStorageEvent): void {
    if (event.storageType === "localStorage" && !this.localStorageEnabled) {
      return;
    }
    if (event.storageType === "sessionStorage" && !this.sessionStorageEnabled) {
      return;
    }

    const observation: StorageObservation = {
      storageType: event.storageType,
      key: event.key,
      operation: event.operation,
      timingPhase: this.getTimingPhase(),
      relativeTimeMs: Math.max(0, Math.round(this.getRelativeTimeMs())),
      valueFingerprint:
        event.operation === "set" && event.value !== undefined
          ? fingerprintValue(event.value)
          : undefined
    };

    this.storageEvents.push(observation);
  }

  public getCookieObservations(): CookieObservation[] {
    return this.cookieEvents.map((c) => ({ ...c }));
  }

  public getStorageObservations(): StorageObservation[] {
    return this.storageEvents.map((s) => ({ ...s }));
  }

  /**
   * Returns a browser-side init script that intercepts Storage.prototype
   * mutations and forwards them to `window.__consentdiffRecordStorage`.
   */
  public static getBrowserInitScript(): string {
    return `(() => {
      if (typeof window === "undefined" || typeof Storage === "undefined") return;
      const origSetItem = Storage.prototype.setItem;
      const origRemoveItem = Storage.prototype.removeItem;
      const origClear = Storage.prototype.clear;

      function getStorageType(target) {
        try {
          if (target === window.localStorage) return "localStorage";
          if (target === window.sessionStorage) return "sessionStorage";
        } catch {
          return null;
        }
        return null;
      }

      function emit(payload) {
        try {
          if (typeof window.__consentdiffRecordStorage === "function") {
            window.__consentdiffRecordStorage(payload);
          }
        } catch {
          // Ignore bridge errors
        }
      }

      Storage.prototype.setItem = function(key, value) {
        const storageType = getStorageType(this);
        if (storageType) {
          emit({
            storageType,
            key: String(key),
            operation: "set",
            value: String(value)
          });
        }
        return origSetItem.apply(this, arguments);
      };

      Storage.prototype.removeItem = function(key) {
        const storageType = getStorageType(this);
        if (storageType) {
          emit({
            storageType,
            key: String(key),
            operation: "remove"
          });
        }
        return origRemoveItem.apply(this, arguments);
      };

      Storage.prototype.clear = function() {
        const storageType = getStorageType(this);
        if (storageType) {
          emit({
            storageType,
            key: "*",
            operation: "clear"
          });
        }
        return origClear.apply(this, arguments);
      };
    })();`;
  }
}
