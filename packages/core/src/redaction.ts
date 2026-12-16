import { createHash } from "node:crypto";

export interface RedactionPolicy {
  enabled: boolean;
  sensitiveQueryParams: string[];
  sensitiveHeaders: string[];
  redactedPlaceholder: string;
}

export const DEFAULT_SENSITIVE_QUERY_PARAMS = [
  "token",
  "access_token",
  "id_token",
  "refresh_token",
  "auth",
  "authorization",
  "secret",
  "api_key",
  "apikey",
  "key",
  "password",
  "passwd",
  "pwd",
  "code",
  "session",
  "sessionid",
  "sid",
  "email",
  "e-mail",
  "phone",
  "ssn",
  "jwt",
  "signature",
  "sig"
];

export const DEFAULT_SENSITIVE_HEADERS = [
  "authorization",
  "proxy-authorization",
  "cookie",
  "set-cookie",
  "x-api-key",
  "x-auth-token",
  "x-csrf-token",
  "x-xsrf-token"
];

export const DEFAULT_REDACTION_POLICY: RedactionPolicy = {
  enabled: true,
  sensitiveQueryParams: DEFAULT_SENSITIVE_QUERY_PARAMS,
  sensitiveHeaders: DEFAULT_SENSITIVE_HEADERS,
  redactedPlaceholder: "[REDACTED]"
};

export interface RedactedUrlResult {
  redactedUrl: string;
  redactedParams: string[];
}

export function redactUrl(
  rawUrl: string,
  policy: RedactionPolicy = DEFAULT_REDACTION_POLICY
): RedactedUrlResult {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return {
      redactedUrl: rawUrl,
      redactedParams: []
    };
  }

  // Strip embedded credentials if present
  if (parsed.username || parsed.password) {
    parsed.username = policy.enabled ? policy.redactedPlaceholder : "";
    parsed.password = policy.enabled ? policy.redactedPlaceholder : "";
  }

  if (!policy.enabled) {
    return {
      redactedUrl: parsed.toString(),
      redactedParams: []
    };
  }

  const sensitiveSet = new Set(
    policy.sensitiveQueryParams.map((p) => p.toLowerCase())
  );
  const redactedParams: string[] = [];

  for (const key of Array.from(parsed.searchParams.keys())) {
    const normalizedKey = key.toLowerCase();
    const isSensitive =
      sensitiveSet.has(normalizedKey) ||
      normalizedKey.includes("token") ||
      normalizedKey.includes("secret") ||
      normalizedKey.includes("password") ||
      normalizedKey.includes("auth");

    if (isSensitive) {
      parsed.searchParams.set(key, policy.redactedPlaceholder);
      if (!redactedParams.includes(key)) {
        redactedParams.push(key);
      }
    }
  }

  return {
    redactedUrl: parsed.toString(),
    redactedParams: redactedParams.sort()
  };
}

export interface RedactedHeadersResult {
  safeHeaders: Record<string, string>;
  redactedHeaderNames: string[];
}

export function redactHeaders(
  headers: Record<string, string>,
  policy: RedactionPolicy = DEFAULT_REDACTION_POLICY
): RedactedHeadersResult {
  const sensitiveSet = new Set(
    policy.sensitiveHeaders.map((h) => h.toLowerCase())
  );
  const safeHeaders: Record<string, string> = {};
  const redactedHeaderNames: string[] = [];

  for (const [name, value] of Object.entries(headers)) {
    const lowerName = name.toLowerCase();
    if (policy.enabled && sensitiveSet.has(lowerName)) {
      safeHeaders[lowerName] = policy.redactedPlaceholder;
      redactedHeaderNames.push(lowerName);
    } else {
      safeHeaders[lowerName] = value;
    }
  }

  return {
    safeHeaders,
    redactedHeaderNames: redactedHeaderNames.sort()
  };
}

export interface ValueFingerprint {
  sha256Prefix: string;
  length: number;
}

/**
 * Produces a non-reversible fingerprint of cookie or storage values so
 * changes can be detected without persisting sensitive user data.
 */
export function fingerprintValue(value: string): ValueFingerprint {
  const hash = createHash("sha256").update(value, "utf8").digest("hex");
  return {
    sha256Prefix: hash.slice(0, 16),
    length: Buffer.byteLength(value, "utf8")
  };
}
