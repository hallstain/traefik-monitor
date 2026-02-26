import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

// Type for service with server info
interface ServiceWithServer {
  id: string;
  serverId: string;
  name: string;
  type: string;
  loadBalancer: unknown;
  status: string;
  provider: string;
  updatedAt: Date;
  server: {
    id: string;
    name: string;
    host: string;
  };
}

// Helper function to normalize service name (remove @provider suffix)
function normalizeServiceName(name: string): string {
  // Remove @provider suffix if present (e.g., "myservice@docker" -> "myservice")
  const atIndex = name.lastIndexOf("@");
  return atIndex > 0 ? name.substring(0, atIndex) : name;
}

// GET /api/services - Get all services with aggregated URLs
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const serverId = searchParams.get("serverId");

    // Build where clause for filtering
    const whereClause = serverId ? { serverId } : {};

    // Get all services with their server info
    const services = await prisma.service.findMany({
      where: whereClause,
      include: {
        server: {
          select: {
            id: true,
            name: true,
            host: true,
          },
        },
      },
      orderBy: [{ serverId: "asc" }, { name: "asc" }],
    });

    // Get all routers to map services to URLs
    const routers = await prisma.router.findMany({
      where: serverId ? { serverId } : {},
      include: {
        monitoredUrl: true,
      },
    });

    // Create a map of normalized service name to monitored URLs
    const serviceToUrlsMap = new Map<
      string,
      Array<{
        id: string;
        name: string;
        url: string;
        lastStatus: string | null;
        lastResponseTime: number | null;
        isActive: boolean;
      }>
    >();

    // Map routers to their services (normalize service names)
    for (const router of routers) {
      if (router.monitoredUrl) {
        // Normalize the service name from router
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

    // Aggregate services with their URLs
    const servicesWithUrls = services.map((service: ServiceWithServer) => {
      // Normalize service name for matching
      const normalizedName = normalizeServiceName(service.name);
      
      // Try to get URLs with normalized name first, then with full name
      const urls = serviceToUrlsMap.get(normalizedName) || 
                   serviceToUrlsMap.get(service.name) || [];
      
      return {
        id: service.id,
        name: service.name,
        displayName: normalizedName !== service.name 
          ? `${normalizedName} (${service.name})` 
          : service.name,
        normalizedName,
        type: service.type,
        status: service.status,
        provider: service.provider,
        loadBalancer: service.loadBalancer,
        server: service.server,
        urls,
        urlCount: urls.length,
      };
    });

    return NextResponse.json({
      success: true,
      data: servicesWithUrls,
    });
  } catch (error) {
    console.error("Error fetching services:", error);
    return NextResponse.json(
      { success: false, error: "Failed to fetch services" },
      { status: 500 }
    );
  }
}
