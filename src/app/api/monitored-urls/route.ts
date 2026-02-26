import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { z } from "zod";

const createMonitoredUrlSchema = z.object({
  name: z.string().min(1, "Name is required"),
  url: z.string().url("Valid URL is required"),
  scheme: z.enum(["http", "https"]).default("https"),
  host: z.string().min(1, "Host is required"),
  path: z.string().optional(),
  checkInterval: z.number().int().positive().default(30),
  timeout: z.number().int().positive().default(5000),
  expectedStatus: z.number().int().default(200),
  isActive: z.boolean().default(true),
  serverId: z.string().uuid("Valid server ID is required"),
});

// GET /api/monitored-urls - Get all monitored URLs
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const serverId = searchParams.get("serverId");
    const activeOnly = searchParams.get("activeOnly") === "true";

    const where: {
      serverId?: string;
      isActive?: boolean;
    } = {};

    if (serverId) {
      where.serverId = serverId;
    }

    if (activeOnly) {
      where.isActive = true;
    }

    const urls = await prisma.monitoredUrl.findMany({
      where,
      orderBy: { createdAt: "desc" },
      include: {
        server: {
          select: {
            name: true,
            host: true,
          },
        },
      },
    });

    return NextResponse.json({
      success: true,
      data: urls,
    });
  } catch (error) {
    console.error("Error fetching monitored URLs:", error);
    return NextResponse.json(
      { success: false, error: "Failed to fetch monitored URLs" },
      { status: 500 }
    );
  }
}

// POST /api/monitored-urls - Create a new monitored URL
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const validatedData = createMonitoredUrlSchema.parse(body);

    // Verify server exists
    const server = await prisma.server.findUnique({
      where: { id: validatedData.serverId },
    });

    if (!server) {
      return NextResponse.json(
        { success: false, error: "Server not found" },
        { status: 404 }
      );
    }

    const monitoredUrl = await prisma.monitoredUrl.create({
      data: {
        ...validatedData,
        isAutoDiscovered: false,
      },
      include: {
        server: {
          select: {
            name: true,
            host: true,
          },
        },
      },
    });

    return NextResponse.json(
      { success: true, data: monitoredUrl },
      { status: 201 }
    );
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { success: false, error: "Validation error", details: error.errors },
        { status: 400 }
      );
    }

    console.error("Error creating monitored URL:", error);
    return NextResponse.json(
      { success: false, error: "Failed to create monitored URL" },
      { status: 500 }
    );
  }
}
