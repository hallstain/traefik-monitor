import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { sseEmitter } from "@/lib/sse-emitter";
import { syncRoutersOnly, type ServerConfig } from "@/lib/traefik/sync";

// GET /api/traefik/[serverId]/routers - Get routers from Traefik and sync to DB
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

    const result = await syncRoutersOnly(serverConfig);

    // Broadcast servers update via SSE (to update router counts)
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

    const serversData = updatedServers.map((s: { id: string; name: string; host: string; lastSeen: Date | null; _count: { routers: number; services: number; monitoredUrls: number } }) => ({
      id: s.id,
      name: s.name,
      host: s.host,
      lastSeen: s.lastSeen?.toISOString() ?? null,
      routerCount: s._count.routers,
      serviceCount: s._count.services,
      monitoredUrlCount: s._count.monitoredUrls,
    }));

    sseEmitter.emit("servers-update", serversData);

    return NextResponse.json({
      success: true,
      data: { routersSynced: result.routersSynced },
      deleted: result.routersDeleted,
    });
  } catch (error) {
    console.error("Error fetching routers:", error);
    return NextResponse.json(
      { success: false, error: "Failed to fetch routers" },
      { status: 500 }
    );
  }
}
