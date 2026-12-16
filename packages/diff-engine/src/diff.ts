import {
  normalizeSnapshot,
  type CookieObservation,
  type DomainInventoryEntry,
  type NetworkObservation,
  type PrivacySnapshot,
  type ScriptObservation,
  type StorageObservation
} from "@consentdiff/snapshot-schema";

export interface CookieAttributeChange {
  name: string;
  domain: string;
  path: string;
  field: "domain" | "expires" | "secure" | "httpOnly" | "sameSite";
  before: string | boolean;
  after: string | boolean;
}

export interface StorageBehaviorChange {
  storageType: "localStorage" | "sessionStorage";
  key: string;
  beforeOperation: string;
  afterOperation: string;
  beforeTimingPhase: string;
  afterTimingPhase: string;
}

export interface ConsentBehaviorChange {
  category: "network" | "cookie" | "storage" | "script";
  description: string;
  target: string;
  timingPhase: string;
}

export interface PrivacyDiffResult {
  scenario: string;
  baselineSnapshotId: string;
  currentSnapshotId: string;
  baselineTimestamp: string;
  currentTimestamp: string;
  hasChanges: boolean;
  network: {
    newDomains: DomainInventoryEntry[];
    newExternalDomains: DomainInventoryEntry[];
    removedDomains: DomainInventoryEntry[];
    newRequests: NetworkObservation[];
    removedRequests: NetworkObservation[];
    requestsBeforeConsent: NetworkObservation[];
  };
  cookies: {
    newCookies: CookieObservation[];
    removedCookies: CookieObservation[];
    attributeChanges: CookieAttributeChange[];
    cookiesBeforeConsent: CookieObservation[];
  };
  storage: {
    newKeys: StorageObservation[];
    removedKeys: StorageObservation[];
    writesBeforeConsent: StorageObservation[];
    behaviorChanges: StorageBehaviorChange[];
  };
  scripts: {
    newScripts: ScriptObservation[];
    newExternalScripts: ScriptObservation[];
    removedScripts: ScriptObservation[];
  };
  consentRegressions: ConsentBehaviorChange[];
}

function requestKey(r: NetworkObservation): string {
  return `${r.method}|${r.resourceType}|${r.url}|${r.timingPhase}`;
}

function cookieIdentityKey(c: CookieObservation): string {
  return `${c.name}|${c.path}`;
}

function cookieFullKey(c: CookieObservation): string {
  return `${c.domain}|${c.path}|${c.name}`;
}

function storageKey(s: StorageObservation): string {
  return `${s.storageType}|${s.key}|${s.operation}|${s.timingPhase}`;
}

function scriptKey(s: ScriptObservation): string {
  return `${s.origin}|${s.url}|${s.timingPhase}`;
}

export function diffSnapshots(
  rawBaseline: PrivacySnapshot,
  rawCurrent: PrivacySnapshot
): PrivacyDiffResult {
  const baseline = normalizeSnapshot(rawBaseline);
  const current = normalizeSnapshot(rawCurrent);

  // 1. Domains
  const baseDomainMap = new Map(
    baseline.observations.domains.map((d) => [d.domain, d])
  );
  const currDomainMap = new Map(
    current.observations.domains.map((d) => [d.domain, d])
  );

  const newDomains = current.observations.domains.filter(
    (d) => !baseDomainMap.has(d.domain)
  );
  const newExternalDomains = newDomains.filter((d) => d.thirdParty);
  const removedDomains = baseline.observations.domains.filter(
    (d) => !currDomainMap.has(d.domain)
  );

  // 2. Network requests
  const baseReqKeys = new Set(
    baseline.observations.requests.map((r) => requestKey(r))
  );
  const currReqKeys = new Set(
    current.observations.requests.map((r) => requestKey(r))
  );

  const newRequests = current.observations.requests.filter(
    (r) => !baseReqKeys.has(requestKey(r))
  );
  const removedRequests = baseline.observations.requests.filter(
    (r) => !currReqKeys.has(requestKey(r))
  );
  const requestsBeforeConsent = newRequests.filter(
    (r) => r.timingPhase === "before-consent"
  );

  // 3. Cookies
  const baseCookieByFull = new Map<string, CookieObservation>();
  const baseCookieByIdentity = new Map<string, CookieObservation>();
  for (const c of baseline.observations.cookies) {
    if (c.action === "deleted") continue;
    baseCookieByFull.set(cookieFullKey(c), c);
    baseCookieByIdentity.set(cookieIdentityKey(c), c);
  }

  const currCookieByFull = new Map<string, CookieObservation>();
  for (const c of current.observations.cookies) {
    if (c.action === "deleted") continue;
    currCookieByFull.set(cookieFullKey(c), c);
  }

  const newCookies: CookieObservation[] = [];
  const attributeChanges: CookieAttributeChange[] = [];

  for (const curr of currCookieByFull.values()) {
    const exactMatch = baseCookieByFull.get(cookieFullKey(curr));
    const identityMatch = baseCookieByIdentity.get(cookieIdentityKey(curr));

    if (!exactMatch && !identityMatch) {
      newCookies.push(curr);
      continue;
    }

    const prev = exactMatch ?? identityMatch!;
    if (prev.domain !== curr.domain) {
      attributeChanges.push({
        name: curr.name,
        domain: curr.domain,
        path: curr.path,
        field: "domain",
        before: prev.domain,
        after: curr.domain
      });
    }
    if (prev.expires !== curr.expires) {
      attributeChanges.push({
        name: curr.name,
        domain: curr.domain,
        path: curr.path,
        field: "expires",
        before: prev.expires,
        after: curr.expires
      });
    }
    if (prev.secure !== curr.secure) {
      attributeChanges.push({
        name: curr.name,
        domain: curr.domain,
        path: curr.path,
        field: "secure",
        before: prev.secure,
        after: curr.secure
      });
    }
    if (prev.httpOnly !== curr.httpOnly) {
      attributeChanges.push({
        name: curr.name,
        domain: curr.domain,
        path: curr.path,
        field: "httpOnly",
        before: prev.httpOnly,
        after: curr.httpOnly
      });
    }
    if (prev.sameSite !== curr.sameSite) {
      attributeChanges.push({
        name: curr.name,
        domain: curr.domain,
        path: curr.path,
        field: "sameSite",
        before: prev.sameSite,
        after: curr.sameSite
      });
    }
  }

  const removedCookies = Array.from(baseCookieByFull.values()).filter(
    (c) => !currCookieByFull.has(cookieFullKey(c))
  );
  const cookiesBeforeConsent = newCookies.filter(
    (c) => c.timingPhase === "before-consent"
  );

  // 4. Storage
  const baseStorageByKey = new Map<string, StorageObservation>();
  for (const s of baseline.observations.storage) {
    baseStorageByKey.set(`${s.storageType}|${s.key}`, s);
  }
  const currStorageByKey = new Map<string, StorageObservation>();
  for (const s of current.observations.storage) {
    currStorageByKey.set(`${s.storageType}|${s.key}`, s);
  }

  const baseStorageExact = new Set(
    baseline.observations.storage.map((s) => storageKey(s))
  );
  const newKeys: StorageObservation[] = [];
  const behaviorChanges: StorageBehaviorChange[] = [];

  for (const curr of current.observations.storage) {
    const idKey = `${curr.storageType}|${curr.key}`;
    const prev = baseStorageByKey.get(idKey);
    if (!prev) {
      newKeys.push(curr);
    } else if (!baseStorageExact.has(storageKey(curr))) {
      behaviorChanges.push({
        storageType: curr.storageType,
        key: curr.key,
        beforeOperation: prev.operation,
        afterOperation: curr.operation,
        beforeTimingPhase: prev.timingPhase,
        afterTimingPhase: curr.timingPhase
      });
    }
  }

  const removedKeys = baseline.observations.storage.filter(
    (s) => !currStorageByKey.has(`${s.storageType}|${s.key}`)
  );

  const writesBeforeConsent = current.observations.storage.filter(
    (s) =>
      s.timingPhase === "before-consent" &&
      s.operation === "set" &&
      !baseStorageExact.has(storageKey(s))
  );

  // 5. Scripts
  const baseScriptKeys = new Set(
    baseline.observations.scripts.map((s) => scriptKey(s))
  );
  const currScriptKeys = new Set(
    current.observations.scripts.map((s) => scriptKey(s))
  );

  const newScripts = current.observations.scripts.filter(
    (s) => !baseScriptKeys.has(scriptKey(s))
  );
  const newExternalScripts = newScripts.filter((s) => s.external);
  const removedScripts = baseline.observations.scripts.filter(
    (s) => !currScriptKeys.has(scriptKey(s))
  );

  // 6. Consent regressions summary
  const consentRegressions: ConsentBehaviorChange[] = [];
  for (const req of requestsBeforeConsent) {
    if (req.thirdParty) {
      consentRegressions.push({
        category: "network",
        description: `Third-party ${req.method} request observed before consent`,
        target: req.hostname,
        timingPhase: req.timingPhase
      });
    }
  }
  for (const cookie of cookiesBeforeConsent) {
    consentRegressions.push({
      category: "cookie",
      description: `Cookie "${cookie.name}" created before consent`,
      target: cookie.name,
      timingPhase: cookie.timingPhase
    });
  }
  for (const write of writesBeforeConsent) {
    consentRegressions.push({
      category: "storage",
      description: `${write.storageType} key "${write.key}" written before consent`,
      target: write.key,
      timingPhase: write.timingPhase
    });
  }
  for (const script of newExternalScripts) {
    if (script.timingPhase === "before-consent") {
      consentRegressions.push({
        category: "script",
        description: `External script loaded before consent`,
        target: script.url,
        timingPhase: script.timingPhase
      });
    }
  }

  const hasChanges =
    newDomains.length > 0 ||
    removedDomains.length > 0 ||
    newRequests.length > 0 ||
    removedRequests.length > 0 ||
    newCookies.length > 0 ||
    removedCookies.length > 0 ||
    attributeChanges.length > 0 ||
    newKeys.length > 0 ||
    removedKeys.length > 0 ||
    behaviorChanges.length > 0 ||
    newScripts.length > 0 ||
    removedScripts.length > 0;

  return {
    scenario: current.scenario.name,
    baselineSnapshotId: baseline.snapshotId,
    currentSnapshotId: current.snapshotId,
    baselineTimestamp: baseline.timestamp,
    currentTimestamp: current.timestamp,
    hasChanges,
    network: {
      newDomains,
      newExternalDomains,
      removedDomains,
      newRequests,
      removedRequests,
      requestsBeforeConsent
    },
    cookies: {
      newCookies,
      removedCookies,
      attributeChanges,
      cookiesBeforeConsent
    },
    storage: {
      newKeys,
      removedKeys,
      writesBeforeConsent,
      behaviorChanges
    },
    scripts: {
      newScripts,
      newExternalScripts,
      removedScripts
    },
    consentRegressions
  };
}
