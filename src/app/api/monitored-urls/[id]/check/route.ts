import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { checkUrl } from "@/lib/monitoring/url-checker";

// POST /api/monitored-urls/[id]/check - Manually check a URL
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;

    const monitoredUrl = await prisma.monitoredUrl.findUnique({
      where: { id },
    });

    if (!monitoredUrl) {
      return NextResponse.json(
        { success: false, error: "Monitored URL not found" },
        { status: 404 }
      );
    }

    const result = await checkUrl(monitoredUrl.url, {
      timeout: monitoredUrl.timeout,
    });

    // Update monitored URL with result
    const updatedUrl = await prisma.monitoredUrl.update({
      where: { id },
      data: {
        lastCheck: new Date(),
        lastStatus: result.status,
        lastResponseTime: result.responseTime,
      },
    });

    // Save to history
    await prisma.healthCheckHistory.create({
      data: {
        monitoredUrlId: id,
        status: result.status,
        responseTime: result.responseTime,
        statusCode: result.statusCode,
        error: result.error,
      },
    });

    return NextResponse.json({
      success: true,
      data: {
        ...updatedUrl,
        checkResult: result,
      },
    });
  } catch (error) {
    console.error("Error checking URL:", error);
    return NextResponse.json(
      { success: false, error: "Failed to check URL" },
      { status: 500 }
    );
  }
}
