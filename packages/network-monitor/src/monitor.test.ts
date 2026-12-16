import { describe, expect, it } from "vitest";
import {
  NetworkMonitor,
  type PlaywrightPageLike,
  type PlaywrightRequestLike,
  type PlaywrightResponseLike
} from "./index.js";

function createMockPage() {
  const listeners: Record<string, Array<(arg: unknown) => void>> = {
    request: [],
    response: []
  };

  const page: PlaywrightPageLike = {
    on(event: string, listener: (arg: never) => void) {
      listeners[event]?.push(listener as (arg: unknown) => void);
    }
  };

  return {
    page,
    emitRequest(req: PlaywrightRequestLike) {
      for (const fn of listeners["request"] ?? []) fn(req);
    },
    emitResponse(res: PlaywrightResponseLike) {
      for (const fn of listeners["response"] ?? []) fn(res);
    }
  };
}

describe("@consentdiff/network-monitor", () => {
  it("captures requests, redacts secrets, tracks redirects and status codes", () => {
    const mock = createMockPage();
    let phase: "before-consent" | "after-consent" = "before-consent";
    const monitor = new NetworkMonitor({
      targetUrl: "https://app.example.com",
      getTimingPhase: () => phase,
      getRelativeTimeMs: () => 42
    });

    monitor.attach(mock.page);

    const prevReq: PlaywrightRequestLike = {
      url: () => "https://short.thirdparty.net/r?token=secret123",
      method: () => "GET",
      resourceType: () => "script",
      headers: () => ({}),
      redirectedFrom: () => null
    };

    const finalReq: PlaywrightRequestLike = {
      url: () => "https://tracker.thirdparty.net/collect?uid=99&auth=xyz",
      method: () => "POST",
      resourceType: () => "fetch",
      headers: () => ({ Authorization: "Bearer secret", Accept: "*/*" }),
      redirectedFrom: () => prevReq
    };

    mock.emitRequest(finalReq);
    mock.emitResponse({ status: () => 204, request: () => finalReq });

    phase = "after-consent";
    const firstPartyReq: PlaywrightRequestLike = {
      url: () => "https://api.example.com/profile",
      method: () => "GET",
      resourceType: () => "xhr",
      headers: () => ({}),
      redirectedFrom: () => null
    };
    mock.emitRequest(firstPartyReq);
    mock.emitResponse({ status: () => 200, request: () => firstPartyReq });

    const obs = monitor.getObservations();
    expect(obs).toHaveLength(2);
    expect(obs[0]!.thirdParty).toBe(true);
    expect(obs[0]!.timingPhase).toBe("before-consent");
    expect(obs[0]!.statusCode).toBe(204);
    expect(obs[0]!.url).not.toContain("xyz");
    expect(obs[0]!.redirectChain[0]).not.toContain("secret123");

    expect(obs[1]!.thirdParty).toBe(false);
    expect(obs[1]!.timingPhase).toBe("after-consent");

    const stats = monitor.getRedactionStats();
    expect(stats.redactedQueryParamsCount).toBe(2);
    expect(stats.redactedHeadersCount).toBe(1);
  });
});
