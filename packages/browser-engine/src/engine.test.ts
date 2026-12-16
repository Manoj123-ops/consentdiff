import { describe, expect, it } from "vitest";
import { buildDomainInventory } from "./index.js";

describe("@consentdiff/browser-engine", () => {
  it("builds sorted domain inventory from requests, scripts, and cookies", () => {
    const domains = buildDomainInventory(
      [
        {
          url: "https://analytics.example.net/collect",
          hostname: "analytics.example.net",
          registrableDomain: "example.net",
          method: "POST",
          resourceType: "fetch",
          thirdParty: true,
          timingPhase: "before-consent",
          redirectChain: []
        }
      ],
      [
        {
          url: "https://app.example.com/main.js",
          origin: "https://app.example.com",
          external: false,
          loadOrder: 0,
          timingPhase: "before-consent"
        }
      ],
      [
        {
          name: "sid",
          domain: ".app.example.com",
          path: "/",
          action: "created",
          expires: "session",
          secure: true,
          httpOnly: true,
          sameSite: "Lax",
          timingPhase: "before-consent"
        }
      ],
      "https://app.example.com"
    );

    expect(domains).toHaveLength(2);
    expect(domains[0]!.domain).toBe("analytics.example.net");
    expect(domains[0]!.thirdParty).toBe(true);
    expect(domains[0]!.requestCount).toBe(1);
    expect(domains[1]!.domain).toBe("app.example.com");
    expect(domains[1]!.thirdParty).toBe(false);
    expect(domains[1]!.scriptCount).toBe(1);
    expect(domains[1]!.cookieCount).toBe(1);
  });
});
