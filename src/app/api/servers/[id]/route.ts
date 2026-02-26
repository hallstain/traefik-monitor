import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { z } from "zod";

const updateServerSchema = z.object({
  name: z.string().min(1, "Name is required").optional(),
  host: z.string().min(1, "Host is required").optional(),
  apiPort: z.number().int().positive().optional(),
  apiUsername: z.string().nullable().optional(),
  apiPassword: z.string().nullable().optional(),
});

// GET /api/servers/[id] - Get server by ID
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;

    const server = await prisma.server.findUnique({
      where: { id },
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

    if (!server) {
      return NextResponse.json(
        { success: false, error: "Server not found" },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      data: {
        ...server,
        routerCount: server._count.routers,
        serviceCount: server._count.services,
        monitoredUrlCount: server._count.monitoredUrls,
      },
    });
  } catch (error) {
    console.error("Error fetching server:", error);
    return NextResponse.json(
      { success: false, error: "Failed to fetch server" },
      { status: 500 }
    );
  }
}

// PUT /api/servers/[id] - Update server
export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const body = await request.json();
    const validatedData = updateServerSchema.parse(body);

    const server = await prisma.server.update({
      where: { id },
      data: validatedData,
    });

    return NextResponse.json({ success: true, data: server });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { success: false, error: "Validation error", details: error.errors },
        { status: 400 }
      );
    }

    console.error("Error updating server:", error);
    return NextResponse.json(
      { success: false, error: "Failed to update server" },
      { status: 500 }
    );
  }
}

// DELETE /api/servers/[id] - Delete server
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;

    await prisma.server.delete({
      where: { id },
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Error deleting server:", error);
    return NextResponse.json(
      { success: false, error: "Failed to delete server" },
      { status: 500 }
    );
  }
}
