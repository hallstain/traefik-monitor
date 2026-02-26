/**
 * Traefik synchronization module
 * Centralized logic for syncing routers, services, and monitored URLs
 */

import { prisma } from "@/lib/prisma";
import { createTraefikClient } from "./client";
import { extractUrlsFromRouter, generateFullUrl } from "./url-extractor";

// Type for existing router/service from DB
interface ExistingItem {
  id: string;
  name: string;
}

// Server configuration for sync
export interface ServerConfig {
  id: string;
  name: string;
  host: string;
  apiPort: number;
  apiUsername: string | null;
  apiPassword: string | null;
}

// Sync result
export interface SyncResult {
  routersSynced: number;
  servicesSynced: number;
  routersDeleted: number;
  servicesDeleted: number;
  urlsDeleted: number;
}

/**
 * Sync routers, services, and monitored URLs from Traefik to database
 */
export async function syncTraefikData(
  server: ServerConfig,
  timeout: number = 5000
): Promise<SyncResult> {
  const result: SyncResult = {
    routersSynced: 0,
    servicesSynced: 0,
    routersDeleted: 0,
    servicesDeleted: 0,
    urlsDeleted: 0,
  };

  try {
    const client = createTraefikClient({
      host: server.host,
      apiPort: server.apiPort,
      apiUsername: server.apiUsername ?? undefined,
      apiPassword: server.apiPassword ?? undefined,
      timeout,
    });

    // Fetch routers and services from Traefik
    const [routers, services] = await Promise.all([
      client.getRouters(),
      client.getServices(),
    ]);

    // Get existing data from DB
    const existingRouters: ExistingItem[] = await prisma.router.findMany({
      where: { serverId: server.id },
      select: { id: true, name: true },
    });
    const existingServices: ExistingItem[] = await prisma.service.findMany({
      where: { serverId: server.id },
      select: { id: true, name: true },
    });

    const traefikRouterNames = new Set(routers.map((r) => r.name));
    const traefikServiceNames = new Set(services.map((s) => s.name));

    // Find routers to delete (in DB but not in Traefik)
    const routersToDelete = existingRouters
      .filter((r) => !traefikRouterNames.has(r.name))
      .map((r) => r.id);

    // Find services to delete (in DB but not in Traefik)
    const servicesToDelete = existingServices.filter(
      (s) => !traefikServiceNames.has(s.name)
    );

    // Delete old routers (monitoredUrls will be deleted via cascade or SetNull)
    if (routersToDelete.length > 0) {
      await prisma.router.deleteMany({
        where: { id: { in: routersToDelete } },
      });
      result.routersDeleted = routersToDelete.length;
    }

    // Delete monitored URLs and routers associated with deleted services
    if (servicesToDelete.length > 0) {
      const serviceNamesToDelete = servicesToDelete.map((s) => s.name);

      // Find routers that reference the deleted services
      const routersWithDeletedServices = await prisma.router.findMany({
        where: {
          serverId: server.id,
          service: { in: serviceNamesToDelete },
        },
        select: { id: true },
      });

      const routerIds = routersWithDeletedServices.map((r: { id: string }) => r.id);

      // Delete monitored URLs associated with these routers
      if (routerIds.length > 0) {
        await prisma.monitoredUrl.deleteMany({
          where: { routerId: { in: routerIds } },
        });
        result.urlsDeleted = routerIds.length;

        // Delete routers that reference deleted services
        await prisma.router.deleteMany({
          where: { id: { in: routerIds } },
        });
      }

      // Delete the services
      await prisma.service.deleteMany({
        where: { id: { in: servicesToDelete.map((s) => s.id) } },
      });
      result.servicesDeleted = servicesToDelete.length;
    }

    // Upsert services
    for (const service of services) {
      await prisma.service.upsert({
        where: {
          serverId_name: {
            serverId: server.id,
            name: service.name,
          },
        },
        update: {
          type: service.type || "loadbalancer",
          loadBalancer: service.loadBalancer ?? {},
          status: service.status,
          provider: service.provider,
        },
        create: {
          serverId: server.id,
          name: service.name,
          type: service.type || "loadbalancer",
          loadBalancer: service.loadBalancer ?? {},
          status: service.status,
          provider: service.provider,
        },
      });
      result.servicesSynced++;
    }

    // Upsert routers and their monitored URLs
    for (const router of routers) {
      const existingRouter = await prisma.router.upsert({
        where: {
          serverId_name: {
            serverId: server.id,
            name: router.name,
          },
        },
        update: {
          rule: router.rule,
          service: router.service,
          entryPoints: router.entryPoints ?? [],
          tls: !!router.tls,
          status: router.status,
          provider: router.provider,
        },
        create: {
          serverId: server.id,
          name: router.name,
          rule: router.rule,
          service: router.service,
          entryPoints: router.entryPoints ?? [],
          tls: !!router.tls,
          status: router.status,
          provider: router.provider,
        },
      });

      // Extract URLs and create monitored URLs
      const extractedUrls = extractUrlsFromRouter(router);
      for (const extracted of extractedUrls) {
        const fullUrl = generateFullUrl(extracted);
        await prisma.monitoredUrl.upsert({
          where: {
            routerId: existingRouter.id,
          },
          update: {
            url: fullUrl,
            scheme: extracted.scheme,
            host: extracted.host,
            path: extracted.path,
            name: `${extracted.host}${extracted.path || ""}`,
          },
          create: {
            serverId: server.id,
            routerId: existingRouter.id,
            name: `${extracted.host}${extracted.path || ""}`,
            url: fullUrl,
            scheme: extracted.scheme,
            host: extracted.host,
            path: extracted.path,
            isAutoDiscovered: true,
          },
        });
      }
      result.routersSynced++;
    }

    return result;
  } catch (error) {
    console.error(`Error syncing Traefik data for server ${server.id}:`, error);
    throw error;
  }
}

/**
 * Sync only services from Traefik to database
 */
export async function syncServicesOnly(
  server: ServerConfig,
  timeout: number = 5000
): Promise<{ servicesSynced: number; servicesDeleted: number; urlsDeleted: number }> {
  const result = {
    servicesSynced: 0,
    servicesDeleted: 0,
    urlsDeleted: 0,
  };

  try {
    const client = createTraefikClient({
      host: server.host,
      apiPort: server.apiPort,
      apiUsername: server.apiUsername ?? undefined,
      apiPassword: server.apiPassword ?? undefined,
      timeout,
    });

    const services = await client.getServices();
    const traefikServiceNames = new Set(services.map((s) => s.name));

    // Get existing services from DB
    const existingServices: ExistingItem[] = await prisma.service.findMany({
      where: { serverId: server.id },
      select: { id: true, name: true },
    });

    // Find services to delete (in DB but not in Traefik)
    const servicesToDelete = existingServices.filter(
      (s) => !traefikServiceNames.has(s.name)
    );

    // Delete monitored URLs and routers associated with deleted services
    if (servicesToDelete.length > 0) {
      const serviceNamesToDelete = servicesToDelete.map((s) => s.name);

      // Find routers that reference the deleted services
      const routersWithDeletedServices = await prisma.router.findMany({
        where: {
          serverId: server.id,
          service: { in: serviceNamesToDelete },
        },
        select: { id: true },
      });

      const routerIds = routersWithDeletedServices.map((r: { id: string }) => r.id);

      // Delete monitored URLs associated with these routers
      if (routerIds.length > 0) {
        await prisma.monitoredUrl.deleteMany({
          where: { routerId: { in: routerIds } },
        });
        result.urlsDeleted = routerIds.length;

        // Delete routers that reference deleted services
        await prisma.router.deleteMany({
          where: { id: { in: routerIds } },
        });
      }

      // Delete the services
      await prisma.service.deleteMany({
        where: { id: { in: servicesToDelete.map((s) => s.id) } },
      });
      result.servicesDeleted = servicesToDelete.length;
    }

    // Upsert services from Traefik
    for (const service of services) {
      await prisma.service.upsert({
        where: {
          serverId_name: {
            serverId: server.id,
            name: service.name,
          },
        },
        update: {
          type: service.type || "loadbalancer",
          loadBalancer: service.loadBalancer ?? {},
          status: service.status,
          provider: service.provider,
        },
        create: {
          serverId: server.id,
          name: service.name,
          type: service.type || "loadbalancer",
          loadBalancer: service.loadBalancer ?? {},
          status: service.status,
          provider: service.provider,
        },
      });
      result.servicesSynced++;
    }

    return result;
  } catch (error) {
    console.error(`Error syncing services for server ${server.id}:`, error);
    throw error;
  }
}

/**
 * Sync only routers from Traefik to database
 */
export async function syncRoutersOnly(
  server: ServerConfig,
  timeout: number = 5000
): Promise<{ routersSynced: number; routersDeleted: number }> {
  const result = {
    routersSynced: 0,
    routersDeleted: 0,
  };

  try {
    const client = createTraefikClient({
      host: server.host,
      apiPort: server.apiPort,
      apiUsername: server.apiUsername ?? undefined,
      apiPassword: server.apiPassword ?? undefined,
      timeout,
    });

    const routers = await client.getRouters();
    const traefikRouterNames = new Set(routers.map((r) => r.name));

    // Get existing routers from DB
    const existingRouters: ExistingItem[] = await prisma.router.findMany({
      where: { serverId: server.id },
      select: { id: true, name: true },
    });

    // Find routers to delete (in DB but not in Traefik)
    const routersToDelete = existingRouters
      .filter((r) => !traefikRouterNames.has(r.name))
      .map((r) => r.id);

    // Delete old routers (this will also delete associated monitoredUrls via cascade)
    if (routersToDelete.length > 0) {
      await prisma.router.deleteMany({
        where: { id: { in: routersToDelete } },
      });
      result.routersDeleted = routersToDelete.length;
    }

    // Upsert routers and their monitored URLs
    for (const router of routers) {
      const existingRouter = await prisma.router.upsert({
        where: {
          serverId_name: {
            serverId: server.id,
            name: router.name,
          },
        },
        update: {
          rule: router.rule,
          service: router.service,
          entryPoints: router.entryPoints ?? [],
          tls: !!router.tls,
          status: router.status,
          provider: router.provider,
        },
        create: {
          serverId: server.id,
          name: router.name,
          rule: router.rule,
          service: router.service,
          entryPoints: router.entryPoints ?? [],
          tls: !!router.tls,
          status: router.status,
          provider: router.provider,
        },
      });

      // Extract URLs and create monitored URLs
      const extractedUrls = extractUrlsFromRouter(router);
      for (const extracted of extractedUrls) {
        const fullUrl = generateFullUrl(extracted);
        await prisma.monitoredUrl.upsert({
          where: {
            routerId: existingRouter.id,
          },
          update: {
            url: fullUrl,
            scheme: extracted.scheme,
            host: extracted.host,
            path: extracted.path,
            name: `${extracted.host}${extracted.path || ""}`,
          },
          create: {
            serverId: server.id,
            routerId: existingRouter.id,
            name: `${extracted.host}${extracted.path || ""}`,
            url: fullUrl,
            scheme: extracted.scheme,
            host: extracted.host,
            path: extracted.path,
            isAutoDiscovered: true,
          },
        });
      }
      result.routersSynced++;
    }

    return result;
  } catch (error) {
    console.error(`Error syncing routers for server ${server.id}:`, error);
    throw error;
  }
}
