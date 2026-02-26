export type CheckStatus = "up" | "down" | "slow";

export interface CheckResult {
  status: CheckStatus;
  responseTime: number;
  statusCode?: number;
  error?: string;
}

export interface UrlCheckerConfig {
  timeout?: number;
  slowThreshold?: number;
}

const DEFAULT_TIMEOUT = 5000;
const SLOW_THRESHOLD = 2000; // 2 seconds

/**
 * HTTP status codes that indicate Traefik backend errors
 * These are the only statuses we consider as "down"
 */
const TRAEFIK_ERROR_CODES = new Set([
  502, // Bad Gateway - backend unreachable
  503, // Service Unavailable - no healthy backends
  504, // Gateway Timeout - backend timeout
]);

/**
 * Check if a URL is accessible via Traefik
 *
 * This function only considers a URL "down" when Traefik itself reports an error
 * (502, 503, 504). Other status codes like 401, 403, 404, etc. are considered "up"
 * because they indicate the backend service is responding, even if it requires
 * authentication or returns a client error.
 */
export async function checkUrl(
  url: string,
  config: UrlCheckerConfig = {}
): Promise<CheckResult> {
  const timeout = config.timeout || DEFAULT_TIMEOUT;
  const slowThreshold = config.slowThreshold || SLOW_THRESHOLD;

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeout);

  const startTime = Date.now();

  try {
    const response = await fetch(url, {
      method: "GET",
      signal: controller.signal,
      redirect: "follow",
      headers: {
        "User-Agent": "TraefikManager/1.0 HealthCheck",
      },
    });

    const responseTime = Date.now() - startTime;
    clearTimeout(timeoutId);

    const statusCode = response.status;

    // Only Traefik gateway errors indicate the service is truly down
    if (TRAEFIK_ERROR_CODES.has(statusCode)) {
      return {
        status: "down",
        responseTime,
        statusCode,
        error: getTraefikErrorMessage(statusCode),
      };
    }

    // All other status codes (including 4xx auth errors) mean the service is up
    // The backend is responding, even if it requires authentication
    return {
      status: responseTime > slowThreshold ? "slow" : "up",
      responseTime,
      statusCode,
    };
  } catch (error) {
    clearTimeout(timeoutId);
    const responseTime = Date.now() - startTime;

    if (error instanceof Error) {
      if (error.name === "AbortError") {
        return {
          status: "down",
          responseTime,
          error: "Request timeout",
        };
      }

      return {
        status: "down",
        responseTime,
        error: error.message,
      };
    }

    return {
      status: "down",
      responseTime,
      error: "Unknown error",
    };
  }
}

/**
 * Get human-readable error message for Traefik error codes
 */
function getTraefikErrorMessage(statusCode: number): string {
  switch (statusCode) {
    case 502:
      return "Bad Gateway - backend service unreachable";
    case 503:
      return "Service Unavailable - no healthy backends available";
    case 504:
      return "Gateway Timeout - backend service timed out";
    default:
      return `Traefik error: ${statusCode}`;
  }
}

/**
 * Check multiple URLs in parallel
 */
export async function checkUrls(
  urls: { id: string; url: string; timeout?: number }[]
): Promise<Map<string, CheckResult>> {
  const results = new Map<string, CheckResult>();

  const checks = urls.map(async ({ id, url, timeout }) => {
    const result = await checkUrl(url, { timeout });
    results.set(id, result);
  });

  await Promise.allSettled(checks);

  return results;
}
