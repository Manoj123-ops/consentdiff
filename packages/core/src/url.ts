import { isIP } from "node:net";
import { ConsentDiffSecurityError } from "./errors.js";

const MULTI_PART_PUBLIC_SUFFIXES = new Set([
  "co.uk",
  "org.uk",
  "gov.uk",
  "ac.uk",
  "com.au",
  "net.au",
  "org.au",
  "co.jp",
  "ne.jp",
  "or.jp",
  "co.in",
  "com.br",
  "com.cn",
  "co.nz",
  "co.za"
]);

const CLOUD_METADATA_HOSTS = new Set([
  "169.254.169.254",
  "169.254.170.2",
  "metadata.google.internal",
  "metadata.goog",
  "100.100.100.200",
  "fd00:ec2::254"
]);

export function parseSafeUrl(rawUrl: string): URL {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new ConsentDiffSecurityError(`Invalid URL: "${rawUrl}"`);
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new ConsentDiffSecurityError(
      `Unsupported URL protocol "${parsed.protocol}". Only http: and https: are allowed.`
    );
  }

  return parsed;
}

export function extractHostname(rawUrl: string): string {
  const parsed = parseSafeUrl(rawUrl);
  return parsed.hostname.toLowerCase().replace(/^\[|\]$/g, "");
}

export function extractRegistrableDomain(hostname: string): string {
  const normalized = hostname.toLowerCase().replace(/\.$/, "");
  if (!normalized || normalized === "localhost" || isIP(normalized) !== 0) {
    return normalized;
  }

  const parts = normalized.split(".").filter(Boolean);
  if (parts.length <= 2) {
    return normalized;
  }

  const lastTwo = `${parts[parts.length - 2]}.${parts[parts.length - 1]}`;
  if (MULTI_PART_PUBLIC_SUFFIXES.has(lastTwo) && parts.length >= 3) {
    return `${parts[parts.length - 3]}.${lastTwo}`;
  }

  return lastTwo;
}

export function isThirdPartyDomain(
  targetUrl: string,
  requestUrl: string
): boolean {
  const targetHost = extractHostname(targetUrl);
  const requestHost = extractHostname(requestUrl);
  return (
    extractRegistrableDomain(targetHost) !==
    extractRegistrableDomain(requestHost)
  );
}

export function isPrivateOrLoopbackIp(ip: string): boolean {
  const normalized = ip.toLowerCase();

  if (normalized === "::1" || normalized === "0:0:0:0:0:0:0:1") {
    return true;
  }
  if (normalized.startsWith("fc") || normalized.startsWith("fd")) {
    return true;
  }
  if (normalized.startsWith("fe80:")) {
    return true;
  }

  // IPv4-mapped IPv6
  const ipv4Candidate = normalized.startsWith("::ffff:")
    ? normalized.slice(7)
    : normalized;

  const octets = ipv4Candidate.split(".").map((n) => Number.parseInt(n, 10));
  if (octets.length !== 4 || octets.some((o) => Number.isNaN(o))) {
    return false;
  }

  const [a = 0, b = 0] = octets;
  if (a === 127) return true; // 127.0.0.0/8 loopback
  if (a === 10) return true; // 10.0.0.0/8 private
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12 private
  if (a === 192 && b === 168) return true; // 192.168.0.0/16 private
  if (a === 169 && b === 254) return true; // 169.254.0.0/16 link-local / metadata
  if (a === 0) return true; // 0.0.0.0/8

  return false;
}

export interface TargetValidationOptions {
  allowLocalhost?: boolean;
  allowPrivateNetworks?: boolean;
}

export interface TargetValidationResult {
  valid: true;
  url: URL;
  hostname: string;
  isLocalhost: boolean;
}

export function validateTargetUrl(
  rawUrl: string,
  options: TargetValidationOptions = {}
): TargetValidationResult {
  const { allowLocalhost = true, allowPrivateNetworks = false } = options;
  const parsed = parseSafeUrl(rawUrl);
  const hostname = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, "");

  if (CLOUD_METADATA_HOSTS.has(hostname)) {
    throw new ConsentDiffSecurityError(
      `Target host "${hostname}" is blocked because cloud metadata endpoints are never permitted.`
    );
  }

  const isLocalhost =
    hostname === "localhost" ||
    hostname.endsWith(".localhost") ||
    hostname === "127.0.0.1" ||
    hostname === "::1";

  if (isLocalhost) {
    if (!allowLocalhost) {
      throw new ConsentDiffSecurityError(
        `Target host "${hostname}" is blocked because allowLocalhost is disabled.`
      );
    }
    return { valid: true, url: parsed, hostname, isLocalhost: true };
  }

  if (isIP(hostname) !== 0 && isPrivateOrLoopbackIp(hostname)) {
    if (!allowPrivateNetworks) {
      throw new ConsentDiffSecurityError(
        `Target IP "${hostname}" is in a private or link-local network range and is blocked unless allowPrivateNetworks is explicitly enabled.`
      );
    }
  }

  return { valid: true, url: parsed, hostname, isLocalhost: false };
}
