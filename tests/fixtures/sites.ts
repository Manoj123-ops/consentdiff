import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";

export type FixtureName =
  | "no-tracking"
  | "analytics-after-consent"
  | "new-external-domain"
  | "cookies-before-consent"
  | "localstorage-before-consent"
  | "proper-consent-banner";

export interface FixtureServerCluster {
  firstPartyBaseUrl: string;
  thirdPartyBaseUrl: string;
  close(): Promise<void>;
}

function renderFixtureHtml(name: FixtureName, thirdPartyUrl: string): string {
  switch (name) {
    case "no-tracking":
      return `<!DOCTYPE html>
<html><head><title>No Tracking</title></head>
<body><h1>Clean App</h1><p>No trackers, no cookies, no storage.</p></body></html>`;

    case "analytics-after-consent":
      return `<!DOCTYPE html>
<html><head><title>Analytics After Consent</title></head>
<body>
  <h1>Analytics App</h1>
  <button id="accept-analytics">Accept Analytics</button>
  <script>
    document.getElementById("accept-analytics").addEventListener("click", () => {
      fetch("${thirdPartyUrl}/collect?event=pageview");
      localStorage.setItem("analytics_enabled", "true");
    });
  </script>
</body></html>`;

    case "new-external-domain":
      return `<!DOCTYPE html>
<html><head><title>New External Domain</title></head>
<body>
  <h1>Regression App</h1>
  <script src="${thirdPartyUrl}/tracker.js"></script>
</body></html>`;

    case "cookies-before-consent":
      return `<!DOCTYPE html>
<html><head><title>Cookies Before Consent</title></head>
<body>
  <h1>Cookie Regression</h1>
  <script>
    document.cookie = "visitor_id=secret-visitor-42; path=/; SameSite=Lax";
  </script>
</body></html>`;

    case "localstorage-before-consent":
      return `<!DOCTYPE html>
<html><head><title>LocalStorage Before Consent</title></head>
<body>
  <h1>Storage Regression</h1>
  <script>
    localStorage.setItem("trk_uid", "secret-uid-777");
  </script>
</body></html>`;

    case "proper-consent-banner":
      return `<!DOCTYPE html>
<html><head><title>Proper Consent Banner</title></head>
<body>
  <h1>Banner App</h1>
  <div id="consent-banner">
    <button id="accept-necessary">Necessary Only</button>
    <button id="accept-analytics">Accept Analytics</button>
  </div>
  <script>
    document.getElementById("accept-necessary").addEventListener("click", () => {
      sessionStorage.setItem("consent_choice", "necessary");
    });
    document.getElementById("accept-analytics").addEventListener("click", () => {
      document.cookie = "analytics_consent=1; path=/; SameSite=Lax";
      fetch("${thirdPartyUrl}/collect?event=consent_granted");
    });
  </script>
</body></html>`;
  }
}

export async function startFixtureServers(): Promise<FixtureServerCluster> {
  const thirdPartyServer: Server = createServer(
    (req: IncomingMessage, res: ServerResponse) => {
      if (req.url?.startsWith("/tracker.js")) {
        res.writeHead(200, { "Content-Type": "application/javascript" });
        res.end(`fetch("/pixel").catch(() => {});`);
        return;
      }
      res.writeHead(204);
      res.end();
    }
  );

  await new Promise<void>((resolve) => {
    thirdPartyServer.listen(0, "127.0.0.1", () => resolve());
  });
  const tpPort = (thirdPartyServer.address() as AddressInfo).port;
  const thirdPartyBaseUrl = `http://127.0.0.1:${tpPort}`;

  const firstPartyServer: Server = createServer(
    (req: IncomingMessage, res: ServerResponse) => {
      const urlPath = (req.url ?? "/").split("?")[0] ?? "/";
      const fixtureName = (urlPath.replace(/^\//, "") || "no-tracking") as FixtureName;
      const html = renderFixtureHtml(fixtureName, thirdPartyBaseUrl);
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
      res.end(html);
    }
  );

  await new Promise<void>((resolve) => {
    firstPartyServer.listen(0, "localhost", () => resolve());
  });
  const fpPort = (firstPartyServer.address() as AddressInfo).port;
  const firstPartyBaseUrl = `http://localhost:${fpPort}`;

  return {
    firstPartyBaseUrl,
    thirdPartyBaseUrl,
    async close() {
      await Promise.all([
        new Promise<void>((r) => firstPartyServer.close(() => r())),
        new Promise<void>((r) => thirdPartyServer.close(() => r()))
      ]);
    }
  };
}
