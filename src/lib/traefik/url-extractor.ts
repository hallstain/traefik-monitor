import type { TraefikRouter } from "./types";

export interface ExtractedUrl {
  host: string;
  path?: string;
  scheme: "http" | "https";
  rule: string;
}

/**
 * Parse Host() rule from Traefik router rule string
 * Supports: Host(`example.com`), HostRegexp(`example.com`, `api.example.com`)
 */
export function parseHostFromRule(rule: string): string[] {
  const hosts: string[] = [];

  // Match Host(`example.com`) or Host("example.com")
  const hostMatch = rule.match(/Host\s*\(\s*[`"']([^`"']+)[`"']\s*\)/g);
  if (hostMatch) {
    hostMatch.forEach((match) => {
      const host = match.match(/[`"']([^`"']+)[`"']/);
      if (host && host[1]) {
        hosts.push(host[1]);
      }
    });
  }

  // Match HostRegexp(`example.com`, `api.example.com`)
  const hostRegexpMatch = rule.match(/HostRegexp\s*\(\s*([^)]+)\)/);
  if (hostRegexpMatch) {
    const args = hostRegexpMatch[1].match(/[`"']([^`"']+)[`"']/g);
    if (args) {
      args.forEach((arg) => {
        const host = arg.replace(/[`"']/g, "");
        if (host && !host.includes("{")) {
          // Skip regex patterns like {subdomain:[a-z]+}
          hosts.push(host);
        }
      });
    }
  }

  return hosts;
}

/**
 * Parse Path() rule from Traefik router rule string
 * Supports: Path(`/api`), PathPrefix(`/api`)
 */
export function parsePathFromRule(rule: string): string | undefined {
  // Match Path(`/api`) or Path("api")
  const pathMatch = rule.match(/Path\s*\(\s*[`"']([^`"']+)[`"']\s*\)/);
  if (pathMatch) {
    return pathMatch[1];
  }

  // Match PathPrefix(`/api`)
  const pathPrefixMatch = rule.match(/PathPrefix\s*\(\s*[`"']([^`"']+)[`"']\s*\)/);
  if (pathPrefixMatch) {
    return pathPrefixMatch[1];
  }

  return undefined;
}

/**
 * Extract URLs from a Traefik router
 */
export function extractUrlsFromRouter(router: TraefikRouter): ExtractedUrl[] {
  const urls: ExtractedUrl[] = [];
  const hosts = parseHostFromRule(router.rule);
  const path = parsePathFromRule(router.rule);
  const scheme: "http" | "https" = router.tls ? "https" : "http";

  hosts.forEach((host) => {
    urls.push({
      host,
      path,
      scheme,
      rule: router.rule,
    });
  });

  return urls;
}

/**
 * Generate full URL from extracted URL data
 */
export function generateFullUrl(extracted: ExtractedUrl): string {
  const path = extracted.path || "/";
  return `${extracted.scheme}://${extracted.host}${path}`;
}

/**
 * Check if a router rule contains valid host information
 */
export function hasValidHost(rule: string): boolean {
  const hosts = parseHostFromRule(rule);
  return hosts.length > 0;
}
