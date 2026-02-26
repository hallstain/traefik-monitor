// Global SSE Event Emitter
// Used to broadcast events from server-side to connected SSE clients

type SSEListener = (event: string, data: unknown) => void;

// Logging helper for SSE
function logSSE(message: string, level: "info" | "warn" | "error" | "debug" = "info") {
  const timestamp = new Date().toISOString();
  const prefix = level === "error" ? "❌" : level === "warn" ? "⚠️" : level === "debug" ? "🔍" : "📡";
  console.log(`[${timestamp}] ${prefix} [SSE] ${message}`);
}

class SSEEmitter {
  private listeners: Set<SSEListener> = new Set();

  subscribe(listener: SSEListener) {
    this.listeners.add(listener);
    logSSE(`Client subscribed. Total listeners: ${this.listeners.size}`, "info");
    return () => {
      this.listeners.delete(listener);
      logSSE(`Client unsubscribed. Total listeners: ${this.listeners.size}`, "info");
    };
  }

  emit(event: string, data: unknown) {
    logSSE(`Emitting "${event}" to ${this.listeners.size} listeners`, "debug");
    if (this.listeners.size === 0) {
      logSSE(`No listeners for event "${event}"`, "warn");
    }
    this.listeners.forEach((listener) => {
      try {
        listener(event, data);
      } catch (error) {
        console.error("SSE listener error:", error);
      }
    });
  }

  // Emit server update event
  emitServerUpdate(data: {
    id: string;
    name: string;
    host: string;
    lastSeen: Date | null;
    routerCount: number;
    serviceCount: number;
    monitoredUrlCount: number;
  }) {
    this.emit("server-update", {
      ...data,
      lastSeen: data.lastSeen?.toISOString() ?? null,
    });
  }

  // Emit all servers update event
  emitServersUpdate(servers: Array<{
    id: string;
    name: string;
    host: string;
    lastSeen: Date | null;
    routerCount: number;
    serviceCount: number;
    monitoredUrlCount: number;
  }>) {
    this.emit("servers-update", servers.map((s) => ({
      ...s,
      lastSeen: s.lastSeen?.toISOString() ?? null,
    })));
  }

  // Emit URL update event
  emitUrlUpdate(data: {
    id: string;
    name: string;
    url: string;
    lastCheck: Date | null;
    lastStatus: string | null;
    lastResponseTime: number | null;
  }) {
    this.emit("url-update", {
      ...data,
      lastCheck: data.lastCheck?.toISOString() ?? null,
    });
  }

  // Emit all URLs update event
  emitUrlsUpdate(urls: Array<{
    id: string;
    name: string;
    url: string;
    lastCheck: Date | null;
    lastStatus: string | null;
    lastResponseTime: number | null;
  }>) {
    this.emit("urls-update", urls.map((u) => ({
      ...u,
      lastCheck: u.lastCheck?.toISOString() ?? null,
    })));
  }

  // Emit service update event
  emitServiceUpdate(data: {
    id: string;
    name: string;
    displayName: string;
    normalizedName: string;
    type: string;
    status: string;
    provider: string;
    serverId: string;
    serverName: string;
    urlCount: number;
  }) {
    this.emit("service-update", data);
  }

  // Emit all services update event
  emitServicesUpdate(services: Array<{
    id: string;
    name: string;
    displayName: string;
    normalizedName: string;
    type: string;
    status: string;
    provider: string;
    serverId: string;
    serverName: string;
    urlCount: number;
  }>) {
    this.emit("services-update", services);
  }
}

// Use globalThis to share the emitter across all modules
// This is necessary because Next.js may run different modules in different contexts
// IMPORTANT: Always save to globalThis, even in production!
const globalForSSE = globalThis as unknown as {
  sseEmitter: SSEEmitter | undefined;
};

// Always use globalThis to ensure singleton across all imports
export const sseEmitter = globalForSSE.sseEmitter ?? new SSEEmitter();
globalForSSE.sseEmitter = sseEmitter;
