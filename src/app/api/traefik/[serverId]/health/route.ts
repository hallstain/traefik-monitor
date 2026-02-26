import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { createTraefikClient } from "@/lib/traefik/client";

// GET /api/traefik/[serverId]/health - Check server health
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

    const client = createTraefikClient({
      host: server.host,
      apiPort: server.apiPort,
      apiUsername: server.apiUsername ?? undefined,
      apiPassword: server.apiPassword ?? undefined,
    });

    const isHealthy = await client.healthCheck();

    // Update lastSeen if healthy
    if (isHealthy) {
      await prisma.server.update({
        where: { id: serverId },
        data: { lastSeen: new Date() },
      });
    }

    return NextResponse.json({
      success: true,
      data: {
        status: isHealthy ? "online" : "offline",
        lastSeen: isHealthy ? new Date() : server.lastSeen,
      },
    });
  } catch (error) {
    console.error("Error checking server health:", error);
    return NextResponse.json(
      { success: false, error: "Failed to check server health" },
      { status: 500 }
    );
  }
}
