import { NextRequest, NextResponse } from "next/server";
import { sseEmitter } from "@/lib/sse-emitter";

// GET /api/events - SSE endpoint for real-time updates
export const dynamic = "force-dynamic";
export const runtime = "nodejs";

// Logging helper
function log(message: string, level: "info" | "warn" | "error" = "info") {
  const timestamp = new Date().toISOString();
  const prefix = level === "error" ? "❌" : level === "warn" ? "⚠️" : "📡";
  console.log(`[${timestamp}] ${prefix} [SSE-API] ${message}`);
}

export async function GET(request: NextRequest) {
  log("New SSE connection request");
  const encoder = new TextEncoder();
  
  // Create a TransformStream for SSE
  const stream = new TransformStream();
  const writer = stream.writable.getWriter();

  // Start async processing
  (async () => {
    let isClosed = false;

    try {
      // Send initial connection message
      await writer.write(encoder.encode(`event: connected\ndata: ${JSON.stringify({ timestamp: Date.now() })}\n\n`));
      log("Sent connected event to client");

      // Subscribe to SSE events
      const unsubscribe = sseEmitter.subscribe(async (event, data) => {
        if (isClosed) return;
        try {
          const message = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
          await writer.write(encoder.encode(message));
          log(`Sent event "${event}" to client`);
        } catch (error) {
          log(`Error sending event "${event}": ${error}`, "error");
          isClosed = true;
          unsubscribe();
        }
      });

      // Heartbeat every 15 seconds to keep connection alive
      const heartbeatInterval = setInterval(async () => {
        if (isClosed) {
          clearInterval(heartbeatInterval);
          return;
        }
        try {
          await writer.write(encoder.encode(`event: heartbeat\ndata: ${JSON.stringify({ timestamp: Date.now() })}\n\n`));
        } catch {
          isClosed = true;
          clearInterval(heartbeatInterval);
          unsubscribe();
        }
      }, 15000);

      // Handle client disconnect
      const cleanup = () => {
        if (isClosed) return;
        log("Client disconnected");
        isClosed = true;
        clearInterval(heartbeatInterval);
        unsubscribe();
        writer.close().catch(() => {});
      };

      // Clean up when request is aborted
      request.signal.addEventListener("abort", cleanup);
    } catch (error) {
      log(`Error in SSE stream: ${error}`, "error");
      isClosed = true;
      try {
        await writer.close();
      } catch {}
    }
  })();

  // Return SSE response
  return new Response(stream.readable, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      "Connection": "keep-alive",
      "Content-Encoding": "none",
      "X-Accel-Buffering": "no",
    },
  });
}

// POST /api/events - Broadcast SSE event (called from instrumentation.ts)
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { event, data } = body;

    if (!event || !data) {
      log("POST request missing event or data", "warn");
      return NextResponse.json(
        { success: false, error: "Event and data are required" },
        { status: 400 }
      );
    }

    log(`Broadcasting event "${event}" via POST`);
    
    // Emit the event to all connected SSE clients
    sseEmitter.emit(event, data);

    return NextResponse.json({ success: true });
  } catch (error) {
    log(`Error broadcasting SSE event: ${error}`, "error");
    return NextResponse.json(
      { success: false, error: "Failed to broadcast event" },
      { status: 500 }
    );
  }
}
