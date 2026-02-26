import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { z } from "zod";
import { createTraefikClient } from "@/lib/traefik/client";
import { syncTraefikData, type ServerConfig } from "@/lib/traefik/sync";

const createServerSchema = z.object({
  name: z.string().min(1, "Name is required"),
  host: z.string().min(1, "Host is required"),
  apiPort: z.number().int().positive().default(8080),
  apiUsername: z.string().nullable().optional(),
  apiPassword: z.string().nullable().optional(),
});

// GET /api/servers - Get all servers
export async function GET() {
  try {
    const servers = await prisma.server.findMany({
      orderBy: { createdAt: "desc" },
      include: {
        _count: {
          select: {
            routers: true,
            services: true,
            monitoredUrls: true,
          },
        },
      },
    });

    return NextResponse.json({
      success: true,
      data: servers.map((server: { 
        id: string; 
        name: string; 
        host: string; 
        apiPort: number; 
        apiUsername: string | null; 
        apiPassword: string | null; 
        isActive: boolean; 
        lastSeen: Date | null; 
        createdAt: Date; 
        updatedAt: Date; 
        _count: { routers: number; services: number; monitoredUrls: number } 
      }) => ({
        ...server,
        routerCount: server._count.routers,
        serviceCount: server._count.services,
        monitoredUrlCount: server._count.monitoredUrls,
      })),
    });
  } catch (error) {
    console.error("Error fetching servers:", error);
    return NextResponse.json(
      { success: false, error: "Failed to fetch servers" },
      { status: 500 }
    );
  }
}

// POST /api/servers - Create a new server
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const validatedData = createServerSchema.parse(body);

    // Check if server with same host already exists
    const existingServer = await prisma.server.findFirst({
      where: { host: validatedData.host },
    });

    if (existingServer) {
      return NextResponse.json(
        { success: false, error: "Server with this host already exists" },
        { status: 400 }
      );
    }

    const server = await prisma.server.create({
      data: validatedData,
    });

    // Check server health and update lastSeen
    const client = createTraefikClient({
      host: server.host,
      apiPort: server.apiPort,
      apiUsername: server.apiUsername ?? undefined,
      apiPassword: server.apiPassword ?? undefined,
      timeout: 5000,
    });

    const isHealthy = await client.healthCheck();
    
    // Update lastSeen if server is healthy
    let updatedServer = server;
    if (isHealthy) {
      updatedServer = await prisma.server.update({
        where: { id: server.id },
        data: { lastSeen: new Date() },
      });

      // Sync Traefik data immediately after creating server (in background)
      const serverConfig: ServerConfig = {
        id: server.id,
        name: server.name,
        host: server.host,
        apiPort: server.apiPort,
        apiUsername: server.apiUsername,
        apiPassword: server.apiPassword,
      };
      syncTraefikData(serverConfig).catch((error) => {
        console.error("Background sync failed:", error);
      });
    }

    return NextResponse.json({ 
      success: true, 
      data: {
        ...updatedServer,
        status: isHealthy ? "online" : "offline",
      }
    }, { status: 201 });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { success: false, error: "Validation error", details: error.errors },
        { status: 400 }
      );
    }

    console.error("Error creating server:", error);
    return NextResponse.json(
      { success: false, error: "Failed to create server" },
      { status: 500 }
    );
  }
}
