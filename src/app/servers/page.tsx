"use client";

import { useEffect, useState, useCallback } from "react";
import { Header } from "@/components/layout/Header";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Plus, Server, Trash2, Wifi, WifiOff } from "lucide-react";
import Link from "next/link";
import { useSSE, useSSEEvent, ServerUpdateData } from "@/components/providers/SSEProvider";

interface Server {
  id: string;
  name: string;
  host: string;
  apiPort: number;
  lastSeen: string | null;
  routerCount: number;
  serviceCount: number;
  monitoredUrlCount: number;
  createdAt: string;
}

// Check if server is online based on lastSeen (within last 2 minutes)
function isServerOnline(lastSeen: string | null): boolean {
  if (!lastSeen) return false;
  const lastSeenDate = new Date(lastSeen);
  const twoMinutesAgo = new Date(Date.now() - 2 * 60 * 1000);
  return lastSeenDate > twoMinutesAgo;
}

export default function ServersPage() {
  const [servers, setServers] = useState<Server[]>([]);
  const [loading, setLoading] = useState(true);

  // Get SSE connection state
  const { isConnected } = useSSE();

  // Handle SSE updates
  const handleServersUpdate = useCallback((data: unknown) => {
    const updatedServers = data as ServerUpdateData[];
    setServers((prev) => {
      // Merge with existing data to preserve apiPort and createdAt
      return updatedServers.map((updated) => {
        const existing = prev.find((s) => s.id === updated.id);
        return existing
          ? { ...existing, ...updated }
          : { ...updated, apiPort: 8080, createdAt: new Date().toISOString() };
      });
    });
  }, []);

  const handleServerUpdate = useCallback((data: unknown) => {
    const updatedServer = data as ServerUpdateData;
    setServers((prev) => {
      const exists = prev.find((s) => s.id === updatedServer.id);
      if (exists) {
        return prev.map((s) =>
          s.id === updatedServer.id ? { ...s, ...updatedServer } : s
        );
      }
      // Add new server
      return [
        ...prev,
        {
          ...updatedServer,
          apiPort: 8080,
          createdAt: new Date().toISOString(),
        },
      ];
    });
  }, []);

  // Subscribe to SSE events
  useSSEEvent("servers-update", handleServersUpdate);
  useSSEEvent("server-update", handleServerUpdate);

  // Initial data fetch
  useEffect(() => {
    async function fetchServers() {
      try {
        const res = await fetch("/api/servers");
        if (res.ok) {
          const data = await res.json();
          setServers(data.data || []);
        }
      } catch (error) {
        console.error("Error fetching servers:", error);
      } finally {
        setLoading(false);
      }
    }

    fetchServers();
  }, []);

  const handleDelete = async (id: string) => {
    if (!confirm("Are you sure you want to delete this server?")) {
      return;
    }

    try {
      const res = await fetch(`/api/servers/${id}`, {
        method: "DELETE",
      });

      if (res.ok) {
        setServers(servers.filter((s) => s.id !== id));
      }
    } catch (error) {
      console.error("Error deleting server:", error);
    }
  };

  if (loading) {
    return (
      <div className="flex h-full items-center justify-center">
        <div className="text-muted-foreground">Loading...</div>
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col">
      <Header
        title="Servers"
        description="Manage your Traefik instances"
        actions={
          <div className="flex items-center gap-2">
            {isConnected ? (
              <Badge variant="success" className="flex items-center gap-1">
                <Wifi className="h-3 w-3" />
                Live
              </Badge>
            ) : (
              <Badge variant="secondary" className="flex items-center gap-1">
                <WifiOff className="h-3 w-3" />
                Offline
              </Badge>
            )}
            <Button asChild>
              <Link href="/servers/new">
                <Plus className="mr-2 h-4 w-4" />
                Add Server
              </Link>
            </Button>
          </div>
        }
      />

      <div className="flex-1 overflow-auto p-6">
        {servers.length === 0 ? (
          <Card>
            <CardContent className="flex flex-col items-center justify-center py-12">
              <Server className="h-12 w-12 text-muted-foreground mb-4" />
              <h3 className="text-lg font-semibold mb-2">No servers configured</h3>
              <p className="text-muted-foreground text-center mb-4">
                Add your first Traefik instance to start monitoring
              </p>
              <Button asChild>
                <Link href="/servers/new">
                  <Plus className="mr-2 h-4 w-4" />
                  Add Server
                </Link>
              </Button>
            </CardContent>
          </Card>
        ) : (
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {servers.map((server) => (
              <Card key={server.id} className="relative">
                <CardContent className="pt-6">
                  <div className="flex items-start justify-between mb-2">
                    <div>
                      <div className="font-semibold text-lg flex items-center gap-2">
                        {server.name}
                        <Badge variant={isServerOnline(server.lastSeen) ? "success" : "secondary"}>
                          {isServerOnline(server.lastSeen) ? "Online" : "Offline"}
                        </Badge>
                      </div>
                      <div className="text-sm text-muted-foreground">
                        {server.host}:{server.apiPort}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center justify-between text-sm text-muted-foreground mb-4">
                    <span>{server.routerCount} routers</span>
                    <span>{server.serviceCount} services</span>
                    <span>{server.monitoredUrlCount} URLs</span>
                  </div>
                  <div className="flex gap-2">
                    <Button variant="outline" size="sm" asChild className="flex-1">
                      <Link href={`/servers/${server.id}`}>View Details</Link>
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => handleDelete(server.id)}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
