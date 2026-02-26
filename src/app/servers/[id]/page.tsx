"use client";

import { useEffect, useState, useCallback } from "react";
import { useParams, useRouter } from "next/navigation";
import { Header } from "@/components/layout/Header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ArrowLeft, Server, RefreshCw, Trash2, Activity, Globe, AlertTriangle, ExternalLink, Wifi, WifiOff } from "lucide-react";
import Link from "next/link";
import { useSSE, useSSEEvent, ServerUpdateData } from "@/components/providers/SSEProvider";

interface ServerDetail {
  id: string;
  name: string;
  host: string;
  apiPort: number;
  apiUsername: string | null;
  lastSeen: string | null;
  routerCount: number;
  serviceCount: number;
  monitoredUrlCount: number;
  createdAt: string;
  updatedAt: string;
}

// Check if server is online based on lastSeen (within last 2 minutes)
function isServerOnline(lastSeen: string | null): boolean {
  if (!lastSeen) return false;
  const lastSeenDate = new Date(lastSeen);
  const twoMinutesAgo = new Date(Date.now() - 2 * 60 * 1000);
  return lastSeenDate > twoMinutesAgo;
}

export default function ServerDetailPage() {
  const params = useParams();
  const router = useRouter();
  const serverId = params.id as string;

  const [server, setServer] = useState<ServerDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);

  // Get SSE connection state
  const { isConnected } = useSSE();

  // Handle SSE updates for this specific server
  const handleServerUpdate = useCallback((data: unknown) => {
    const updatedServer = data as ServerUpdateData;
    if (updatedServer.id === serverId) {
      setServer((prev) =>
        prev
          ? {
              ...prev,
              name: updatedServer.name,
              host: updatedServer.host,
              lastSeen: updatedServer.lastSeen,
              routerCount: updatedServer.routerCount,
              serviceCount: updatedServer.serviceCount,
              monitoredUrlCount: updatedServer.monitoredUrlCount,
              updatedAt: new Date().toISOString(),
            }
          : null
      );
    }
  }, [serverId]);

  // Handle SSE updates for all servers
  const handleServersUpdate = useCallback((data: unknown) => {
    const servers = data as ServerUpdateData[];
    const updatedServer = servers.find(s => s.id === serverId);
    if (updatedServer) {
      setServer((prev) =>
        prev
          ? {
              ...prev,
              name: updatedServer.name,
              host: updatedServer.host,
              lastSeen: updatedServer.lastSeen,
              routerCount: updatedServer.routerCount,
              serviceCount: updatedServer.serviceCount,
              monitoredUrlCount: updatedServer.monitoredUrlCount,
              updatedAt: new Date().toISOString(),
            }
          : null
      );
    }
  }, [serverId]);

  // Subscribe to SSE events
  useSSEEvent("server-update", handleServerUpdate);
  useSSEEvent("servers-update", handleServersUpdate);

  // Initial data fetch
  useEffect(() => {
    async function fetchData() {
      try {
        const res = await fetch(`/api/servers/${serverId}`);
        if (res.ok) {
          const data = await res.json();
          setServer(data.data);
        } else {
          console.error("Server not found");
          router.push("/servers");
        }
      } catch (error) {
        console.error("Error fetching server:", error);
      } finally {
        setLoading(false);
      }
    }

    fetchData();
  }, [serverId, router]);

  const handleSync = async () => {
    setSyncing(true);
    try {
      // Sync routers and services from Traefik
      await Promise.all([
        fetch(`/api/traefik/${serverId}/routers`),
        fetch(`/api/traefik/${serverId}/services`),
      ]);
      
      // Refresh server data after sync
      const res = await fetch(`/api/servers/${serverId}`);
      if (res.ok) {
        const data = await res.json();
        setServer(data.data);
      }
    } catch (error) {
      console.error("Error syncing:", error);
    } finally {
      setSyncing(false);
    }
  };

  const handleDelete = async () => {
    if (!confirm("Are you sure you want to delete this server?")) {
      return;
    }

    try {
      const res = await fetch(`/api/servers/${serverId}`, {
        method: "DELETE",
      });

      if (res.ok) {
        router.push("/servers");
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

  if (!server) {
    return (
      <div className="flex h-full items-center justify-center">
        <div className="text-muted-foreground">Server not found</div>
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col">
      <Header
        title={server.name}
        description={`${server.host}:${server.apiPort}`}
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
            <Button variant="outline" asChild>
              <Link href="/servers">
                <ArrowLeft className="mr-2 h-4 w-4" />
                Back
              </Link>
            </Button>
            <Button variant="outline" onClick={handleSync} disabled={syncing}>
              <RefreshCw className={`mr-2 h-4 w-4 ${syncing ? "animate-spin" : ""}`} />
              Sync
            </Button>
            <Button variant="destructive" onClick={handleDelete}>
              <Trash2 className="mr-2 h-4 w-4" />
              Delete
            </Button>
          </div>
        }
      />

      <div className="flex-1 overflow-auto p-6">
        {/* Server Info */}
        <div className="mb-6 grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Status</CardTitle>
              <Server className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <Badge variant={isServerOnline(server.lastSeen) ? "success" : "secondary"}>
                {isServerOnline(server.lastSeen) ? "Online" : "Offline"}
              </Badge>
              {server.lastSeen && (
                <p className="text-xs text-muted-foreground mt-2">
                  Last seen: {new Date(server.lastSeen).toLocaleString()}
                </p>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Routers</CardTitle>
              <Activity className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{server.routerCount}</div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Services</CardTitle>
              <Globe className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{server.serviceCount}</div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Monitored URLs</CardTitle>
              <AlertTriangle className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{server.monitoredUrlCount}</div>
            </CardContent>
          </Card>
        </div>

        {/* Connection Details */}
        <Card className="mb-6">
          <CardHeader>
            <CardTitle>Connection Details</CardTitle>
            <CardDescription>Information for connecting to this Traefik instance</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid gap-4 md:grid-cols-2">
              <div>
                <div className="text-sm font-medium text-muted-foreground">Host</div>
                <div className="text-lg">{server.host}</div>
              </div>
              <div>
                <div className="text-sm font-medium text-muted-foreground">API Port</div>
                <div className="text-lg">{server.apiPort}</div>
              </div>
              <div>
                <div className="text-sm font-medium text-muted-foreground">API URL</div>
                <div className="text-lg flex items-center gap-2">
                  <a
                    href={`http://${server.host}:${server.apiPort}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-blue-500 hover:underline flex items-center gap-1"
                  >
                    {`http://${server.host}:${server.apiPort}`}
                    <ExternalLink className="h-4 w-4" />
                  </a>
                </div>
              </div>
              <div>
                <div className="text-sm font-medium text-muted-foreground">Authentication</div>
                <div className="text-lg">
                  {server.apiUsername ? "Enabled" : "Disabled"}
                </div>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Quick Actions */}
        <div className="grid gap-4 md:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>Routers</CardTitle>
              <CardDescription>Manage routers for this server</CardDescription>
            </CardHeader>
            <CardContent>
              <Button variant="outline" asChild className="w-full">
                <Link href={`/monitored-urls?server=${serverId}`}>
                  View Monitored URLs
                </Link>
              </Button>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Health Checks</CardTitle>
              <CardDescription>Monitor the health of your services</CardDescription>
            </CardHeader>
            <CardContent>
              <Button variant="outline" asChild className="w-full">
                <Link href={`/api/traefik/${serverId}/health`} target="_blank">
                  Check Health
                </Link>
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
