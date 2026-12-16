import { describe, expect, it } from "vitest";
import { StorageMonitor, type BrowserCookieLike } from "./index.js";

describe("@consentdiff/storage-monitor", () => {
  it("tracks cookie creation, modification, and deletion without raw values", () => {
    let phase: "before-consent" | "after-consent" = "before-consent";
    const monitor = new StorageMonitor({
      getTimingPhase: () => phase,
      getRelativeTimeMs: () => 10
    });

    const cookieA: BrowserCookieLike = {
      name: "session_id",
      value: "super-secret-value-1",
      domain: "localhost",
      path: "/",
      expires: -1,
      httpOnly: true,
      secure: false,
      sameSite: "Lax"
    };

    monitor.syncCookies([cookieA]);
    phase = "after-consent";
    monitor.syncCookies([{ ...cookieA, value: "super-secret-value-2" }]);
    monitor.syncCookies([]);

    const obs = monitor.getCookieObservations();
    expect(obs).toHaveLength(3);
    expect(obs.map((o) => o.action)).toEqual([
      "created",
      "modified",
      "deleted"
    ]);
    expect(obs[0]!.expires).toBe("session");
    expect(obs[0]!.valueFingerprint?.sha256Prefix).toHaveLength(16);
    expect(JSON.stringify(obs)).not.toContain("super-secret-value");
  });

  it("records localStorage and sessionStorage mutations with fingerprints", () => {
    const monitor = new StorageMonitor({
      getTimingPhase: () => "before-consent",
      getRelativeTimeMs: () => 55
    });

    monitor.recordStorageEvent({
      storageType: "localStorage",
      key: "analytics_uid",
      operation: "set",
      value: "secret-user-123"
    });
    monitor.recordStorageEvent({
      storageType: "sessionStorage",
      key: "temp_flag",
      operation: "remove"
    });

    const obs = monitor.getStorageObservations();
    expect(obs).toHaveLength(2);
    expect(obs[0]!.key).toBe("analytics_uid");
    expect(obs[0]!.valueFingerprint?.length).toBe(15);
    expect(JSON.stringify(obs)).not.toContain("secret-user-123");
    expect(obs[1]!.operation).toBe("remove");
    expect(obs[1]!.valueFingerprint).toBeUndefined();
  });
});
