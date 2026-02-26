/**
 * Next.js Instrumentation
 * Runs when the server starts - used for background monitoring service
 */

export async function register() {
  // Only run on server side
  if (process.env.NEXT_RUNTIME === "nodejs") {
    startMonitoringService();
  }
}

// Monitoring service configuration
const SERVER_CHECK_INTERVAL = 60000; // 1 minute
const URL_CHECK_INTERVAL = 30000; // 30 seconds
const SYNC_INTERVAL = 30000; // 30 seconds - sync routers and services
const SERVER_TIMEOUT = 5000; // 5 seconds

// Logging helper
function log(message: string, level: "info" | "warn" | "error" = "info") {
  const timestamp = new Date().toISOString();
  const prefix = level === "error" ? "❌" : level === "warn" ? "⚠️" : "✅";
  console.log(`[${timestamp}] ${prefix} [Monitor] ${message}`);
}

// Broadcast SSE event directly using sseEmitter (same process)
async function broadcastEvent(event: string, data: unknown) {
  try {
    // Dynamic import to avoid bundling issues
    const { sseEmitter } = await import("@/lib/sse-emitter");
    
    log(`Broadcasting event "${event}" directly via sseEmitter`);
    sseEmitter.emit(event, data);
    log(`Successfully broadcasted event "${event}"`);
  } catch (error) {
    log(`Failed to broadcast SSE event: ${error}`, "error");
  }
}

// Start the monitoring service
async function startMonitoringService() {
  // Dynamic imports to avoid bundling issues
  const { PrismaClient } = await import("@prisma/client");
  const { createTraefikClient } = await import("@/lib/traefik/client");
  const { checkUrl } = await import("@/lib/monitoring/url-checker");
  const { syncTraefikData } = await import("@/lib/traefik/sync");
  type ServerConfig = {
    id: string;
    name: string;
    host: string;
    apiPort: number;
    apiUsername: string | null;
    apiPassword: string | null;
  };

  const prisma = new PrismaClient();

  log("🚀 Starting monitoring service...");
  log(`Server check interval: ${SERVER_CHECK_INTERVAL / 1000}s`);
  log(`URL check interval: ${URL_CHECK_INTERVAL / 1000}s`);
  log(`Sync interval: ${SYNC_INTERVAL / 1000}s`);

  // Sync all servers with Traefik
  async function syncAllServers() {
    try {
      const servers = await prisma.server.findMany({
        select: {
          id: true,
          name: true,
          host: true,
          apiPort: true,
          apiUsername: true,
          apiPassword: true,
        },
      });

      const results = await Promise.allSettled(
        servers.map(async (server: { id: string; name: string; host: string; apiPort: number; apiUsername: string | null; apiPassword: string | null }) => {
          const serverConfig: ServerConfig = {
            id: server.id,
            name: server.name,
            host: server.host,
            apiPort: server.apiPort,
            apiUsername: server.apiUsername,
            apiPassword: server.apiPassword,
          };
          
          const result = await syncTraefikData(serverConfig, SERVER_TIMEOUT);
          log(`Server "${server.name}": Synced ${result.routersSynced} routers, ${result.servicesSynced} services, deleted ${result.routersDeleted} routers, ${result.servicesDeleted} services, ${result.urlsDeleted} URLs`);
        })
      );

      // Broadcast services update after sync with full URL data
      const allServices = await prisma.service.findMany({
        select: {
          id: true,
          name: true,
          type: true,
          status: true,
          provider: true,
          serverId: true,
          server: {
            select: { name: true },
          },
        },
        orderBy: [{ serverId: "asc" }, { name: "asc" }],
      });

      // Get all routers to map services to URLs
      const allRouters = await prisma.router.findMany({
        include: {
          monitoredUrl: true,
        },
      });

      // Helper function to normalize service name
      const normalizeServiceName = (name: string): string => {
        const atIndex = name.lastIndexOf("@");
        return atIndex > 0 ? name.substring(0, atIndex) : name;
      };

      // Create a map of normalized service name to monitored URLs
      const serviceToUrlsMap = new Map<string, Array<{ id: string; name: string; url: string; lastStatus: string | null; lastResponseTime: number | null; isActive: boolean }>>();
      
      for (const router of allRouters) {
        if (router.monitoredUrl) {
          const normalizedServiceName = normalizeServiceName(router.service);
          const existingUrls = serviceToUrlsMap.get(normalizedServiceName) || [];
          existingUrls.push({
            id: router.monitoredUrl.id,
            name: router.monitoredUrl.name,
            url: router.monitoredUrl.url,
            lastStatus: router.monitoredUrl.lastStatus,
            lastResponseTime: router.monitoredUrl.lastResponseTime,
            isActive: router.monitoredUrl.isActive,
          });
          serviceToUrlsMap.set(normalizedServiceName, existingUrls);
        }
      }

      const servicesData = allServices.map((s: { id: string; name: string; type: string; status: string; provider: string; serverId: string; server: { name: string } }) => {
        const normalizedName = normalizeServiceName(s.name);
        const urls = serviceToUrlsMap.get(normalizedName) || serviceToUrlsMap.get(s.name) || [];
        
        return {
          id: s.id,
          name: s.name,
          displayName: normalizedName !== s.name 
            ? `${normalizedName} (${s.name})` 
            : s.name,
          normalizedName,
          type: s.type,
          status: s.status,
          provider: s.provider,
          serverId: s.serverId,
          serverName: s.server.name,
          urls,
          urlCount: urls.length,
        };
      });

      await broadcastEvent("services-update", servicesData);
    } catch (error) {
      log(`Sync all servers error: ${error}`, "error");
    }
  }

  // Check all servers health
  async function checkServers() {
    try {
      const servers = await prisma.server.findMany({
        select: {
          id: true,
          name: true,
          host: true,
          apiPort: true,
          apiUsername: true,
          apiPassword: true,
        },
      });

      await Promise.allSettled(
        servers.map(async (server: { id: string; name: string; host: string; apiPort: number; apiUsername: string | null; apiPassword: string | null }) => {
          try {
            const client = createTraefikClient({
              host: server.host,
              apiPort: server.apiPort,
              apiUsername: server.apiUsername ?? undefined,
              apiPassword: server.apiPassword ?? undefined,
              timeout: SERVER_TIMEOUT,
            });

            const isHealthy = await client.healthCheck();

            if (isHealthy) {
              await prisma.server.update({
                where: { id: server.id },
                data: { lastSeen: new Date() },
              });
              log(`Server "${server.name}" is online`);
            } else {
              log(`Server "${server.name}" is offline`, "warn");
            }
          } catch (error) {
            log(`Server "${server.name}" check failed: ${error}`, "error");
          }
        })
      );

      // Fetch updated servers with counts and broadcast
      const updatedServers = await prisma.server.findMany({
        select: {
          id: true,
          name: true,
          host: true,
          lastSeen: true,
          _count: {
            select: {
              routers: true,
              services: true,
              monitoredUrls: true,
            },
          },
        },
      });

      // Broadcast servers update via HTTP POST
      const serversData = updatedServers.map((s: { id: string; name: string; host: string; lastSeen: Date | null; _count: { routers: number; services: number; monitoredUrls: number } }) => ({
        id: s.id,
        name: s.name,
        host: s.host,
        lastSeen: s.lastSeen?.toISOString() ?? null,
        routerCount: s._count.routers,
        serviceCount: s._count.services,
        monitoredUrlCount: s._count.monitoredUrls,
      }));

      await broadcastEvent("servers-update", serversData);
    } catch (error) {
      log(`Server check error: ${error}`, "error");
    }
  }

  // Check all monitored URLs
  async function checkMonitoredUrls() {
    try {
      const urls = await prisma.monitoredUrl.findMany({
        where: { isActive: true },
        select: {
          id: true,
          name: true,
          url: true,
          timeout: true,
        },
      });

      await Promise.allSettled(
        urls.map(async (monitoredUrl: { id: string; name: string; url: string; timeout: number }) => {
          try {
            const result = await checkUrl(monitoredUrl.url, {
              timeout: monitoredUrl.timeout,
            });

            await prisma.monitoredUrl.update({
              where: { id: monitoredUrl.id },
              data: {
                lastCheck: new Date(),
                lastStatus: result.status,
                lastResponseTime: result.responseTime,
              },
            });

            await prisma.healthCheckHistory.create({
              data: {
                monitoredUrlId: monitoredUrl.id,
                status: result.status,
                responseTime: result.responseTime,
                statusCode: result.statusCode,
                error: result.error,
              },
            });

            const statusIcon = result.status === "up" ? "🟢" : "🔴";
            log(`${statusIcon} URL "${monitoredUrl.name}": ${result.status} (${result.responseTime}ms) [HTTP ${result.statusCode || 'N/A'}]${result.error ? ` - ${result.error}` : ''}`);

            // Broadcast URL update via HTTP POST
            await broadcastEvent("url-update", {
              id: monitoredUrl.id,
              name: monitoredUrl.name,
              url: monitoredUrl.url,
              lastCheck: new Date().toISOString(),
              lastStatus: result.status,
              lastResponseTime: result.responseTime,
            });
          } catch (error) {
            log(`URL "${monitoredUrl.name}" check failed: ${error}`, "error");

            await prisma.monitoredUrl.update({
              where: { id: monitoredUrl.id },
              data: {
                lastCheck: new Date(),
                lastStatus: "error",
              },
            });

            // Broadcast URL update via HTTP POST
            await broadcastEvent("url-update", {
              id: monitoredUrl.id,
              name: monitoredUrl.name,
              url: monitoredUrl.url,
              lastCheck: new Date().toISOString(),
              lastStatus: "error",
              lastResponseTime: null,
            });
          }
        })
      );
    } catch (error) {
      log(`URL check error: ${error}`, "error");
    }
  }

  // Initial check after a short delay
  setTimeout(async () => {
    await checkServers();
    await syncAllServers();
    await checkMonitoredUrls();
  }, 5000);

  // Schedule periodic checks
  setInterval(checkServers, SERVER_CHECK_INTERVAL);
  setInterval(syncAllServers, SYNC_INTERVAL);
  setInterval(checkMonitoredUrls, URL_CHECK_INTERVAL);

  log("Monitoring service is running in background");
}
