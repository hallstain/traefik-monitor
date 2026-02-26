import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { sseEmitter } from "@/lib/sse-emitter";
import { syncServicesOnly, type ServerConfig } from "@/lib/traefik/sync";

// Helper function to normalize service name (remove @provider suffix)
function normalizeServiceName(name: string): string {
  // Remove @provider suffix if present (e.g., "myservice@docker" -> "myservice")
  const atIndex = name.lastIndexOf("@");
  return atIndex > 0 ? name.substring(0, atIndex) : name;
}

// GET /api/traefik/[serverId]/services - Get services from Traefik and sync to DB
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ serverId: string }> }
) {
  try {
    const { serverId } = await params;

    const server = await prisma.server.findUnique({
      where: { id: serverId },
    });

    if (!server) {
      return NextResponse.json(
        { success: false, error: "Server not found" },
        { status: 404 }
      );
    }

    const serverConfig: ServerConfig = {
      id: server.id,
      name: server.name,
      host: server.host,
      apiPort: server.apiPort,
      apiUsername: server.apiUsername,
      apiPassword: server.apiPassword,
    };

    const result = await syncServicesOnly(serverConfig);

    // Broadcast services update via SSE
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

    const servicesData = allServices.map((s: { id: string; name: string; type: string; status: string; provider: string; serverId: string; server: { name: string } }) => {
      const normalizedName = normalizeServiceName(s.name);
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
        urlCount: 0,
      };
    });

    sseEmitter.emit("services-update", servicesData);

    return NextResponse.json({
      success: true,
      data: { servicesSynced: result.servicesSynced },
      deleted: result.servicesDeleted,
      urlsDeleted: result.urlsDeleted,
    });
  } catch (error) {
    console.error("Error fetching services:", error);
    return NextResponse.json(
      { success: false, error: "Failed to fetch services" },
      { status: 500 }
    );
  }
}
