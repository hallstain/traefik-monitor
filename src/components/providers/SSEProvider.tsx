"use client";

import { createContext, useContext, useEffect, useState, useCallback, useRef } from "react";

// SSE event types
export type SSEEventType = 
  | "connected"
  | "heartbeat"
  | "server-update"
  | "servers-update"
  | "url-update"
  | "urls-update"
  | "service-update"
  | "services-update";

export interface SSEEvent {
  event: string;
  data: unknown;
}

export interface ServerUpdateData {
  id: string;
  name: string;
  host: string;
  lastSeen: string | null;
  routerCount: number;
  serviceCount: number;
  monitoredUrlCount: number;
}

export interface UrlUpdateData {
  id: string;
  name: string;
  url: string;
  lastCheck: string | null;
  lastStatus: string | null;
  lastResponseTime: number | null;
}

export interface ServiceUpdateData {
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
}

interface SSEContextValue {
  isConnected: boolean;
  subscribe: (event: string, callback: (data: unknown) => void) => () => void;
}

const SSEContext = createContext<SSEContextValue | null>(null);

// Global SSE manager - singleton pattern to share connection across components
class SSEManager {
  private eventSource: EventSource | null = null;
  private reconnectAttempts = 0;
  private reconnectTimeout: ReturnType<typeof setTimeout> | null = null;
  private listeners: Map<string, Set<(data: unknown) => void>> = new Map();
  private connectionListeners: Set<(connected: boolean) => void> = new Set();
  private isConnecting = false;
  private shouldReconnect = true;

  private log(message: string, level: "info" | "warn" | "error" = "info") {
    const prefix = level === "error" ? "❌" : level === "warn" ? "⚠️" : "📡";
    console.log(`${prefix} [SSE-Client] ${message}`);
  }

  connect() {
    // Don't create a new connection if one already exists or is connecting
    if (this.eventSource || this.isConnecting) {
      this.log(`Reusing existing connection`);
      return;
    }

    this.shouldReconnect = true;
    this.isConnecting = true;
    this.log("Connecting to SSE endpoint...");

    try {
      this.eventSource = new EventSource("/api/events");

      this.eventSource.onopen = () => {
        this.reconnectAttempts = 0;
        this.isConnecting = false;
        this.log("Connected to SSE endpoint");
        this.notifyConnectionListeners(true);
      };

      this.eventSource.onerror = () => {
        this.log(`SSE error`, "error");
        this.isConnecting = false;
        if (this.eventSource) {
          this.eventSource.close();
          this.eventSource = null;
        }
        this.notifyConnectionListeners(false);

        // Only reconnect if we should
        if (this.shouldReconnect) {
          // Exponential backoff reconnection
          const delay = Math.min(1000 * Math.pow(2, this.reconnectAttempts), 30000);
          this.reconnectAttempts++;
          this.log(`Reconnecting in ${delay}ms (attempt ${this.reconnectAttempts})`, "warn");

          if (this.reconnectTimeout) {
            clearTimeout(this.reconnectTimeout);
          }
          this.reconnectTimeout = setTimeout(() => {
            this.connect();
          }, delay);
        }
      };

      // Handle specific event types
      const eventTypes = [
        "server-update", "servers-update", 
        "url-update", "urls-update",
        "service-update", "services-update"
      ];
      eventTypes.forEach((eventType) => {
        this.eventSource?.addEventListener(eventType, (event) => {
          try {
            const data = JSON.parse((event as MessageEvent).data);
            this.log(`Received event: ${eventType}`);
            this.notifyListeners(eventType, data);
          } catch (e) {
            this.log(`Failed to parse ${eventType} event: ${e}`, "error");
          }
        });
      });

    } catch (error) {
      this.isConnecting = false;
      this.log(`Failed to create EventSource: ${error}`, "error");
    }
  }

  disconnect() {
    this.shouldReconnect = false;
    this.log(`Disconnect called - stopping reconnection`);
    
    if (this.reconnectTimeout) {
      clearTimeout(this.reconnectTimeout);
      this.reconnectTimeout = null;
    }
    if (this.eventSource) {
      this.eventSource.close();
      this.eventSource = null;
      this.log("Connection closed");
    }
    this.notifyConnectionListeners(false);
  }

  subscribe(event: string, callback: (data: unknown) => void) {
    if (!this.listeners.has(event)) {
      this.listeners.set(event, new Set());
    }
    this.listeners.get(event)?.add(callback);

    // Return unsubscribe function
    return () => {
      this.listeners.get(event)?.delete(callback);
    };
  }

  subscribeConnection(callback: (connected: boolean) => void) {
    this.connectionListeners.add(callback);
    // Immediately notify of current state
    callback(this.eventSource?.readyState === EventSource.OPEN);
    
    return () => {
      this.connectionListeners.delete(callback);
    };
  }

  private notifyListeners(event: string, data: unknown) {
    this.listeners.get(event)?.forEach((callback) => {
      try {
        callback(data);
      } catch (error) {
        console.error(`Error in listener for ${event}:`, error);
      }
    });
  }

  private notifyConnectionListeners(connected: boolean) {
    this.connectionListeners.forEach((callback) => {
      try {
        callback(connected);
      } catch (error) {
        console.error("Error in connection listener:", error);
      }
    });
  }

  isConnected() {
    return this.eventSource?.readyState === EventSource.OPEN;
  }
}

// Global singleton
const sseManager = new SSEManager();

export function SSEProvider({ children }: { children: React.ReactNode }) {
  const [isConnected, setIsConnected] = useState(false);
  const mountedRef = useRef(false);

  // Connect on mount, disconnect only when provider unmounts (app closes)
  useEffect(() => {
    if (typeof window === "undefined") return;

    mountedRef.current = true;
    
    // Subscribe to connection state
    const unsubscribe = sseManager.subscribeConnection((connected) => {
      setIsConnected(connected);
    });

    // Connect
    sseManager.connect();

    return () => {
      mountedRef.current = false;
      unsubscribe();
      // Only disconnect when the entire app unmounts
      // This keeps the connection alive across page navigations
    };
  }, []);

  const subscribe = useCallback((event: string, callback: (data: unknown) => void) => {
    return sseManager.subscribe(event, callback);
  }, []);

  return (
    <SSEContext.Provider value={{ isConnected, subscribe }}>
      {children}
    </SSEContext.Provider>
  );
}

export function useSSE() {
  const context = useContext(SSEContext);
  if (!context) {
    throw new Error("useSSE must be used within an SSEProvider");
  }
  return context;
}

// Hook for subscribing to specific events
export function useSSEEvent<T = unknown>(
  event: string, 
  callback: (data: T) => void,
  enabled: boolean = true
) {
  const { subscribe } = useSSE();

  useEffect(() => {
    if (!enabled) return;

    const unsubscribe = subscribe(event, (data) => {
      callback(data as T);
    });

    return unsubscribe;
  }, [event, callback, enabled, subscribe]);
}
