"use client";

import { useEffect, useState, useCallback } from "react";
import { Header } from "@/components/layout/Header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Server, Globe, Activity, AlertTriangle, Wifi, WifiOff } from "lucide-react";
import Link from "next/link";
import { useSSE, useSSEEvent, ServerUpdateData } from "@/components/providers/SSEProvider";

interface ServerStats {
  id: string;
  name: string;
  host: string;
  lastSeen: string | null;
  routerCount: number;
  serviceCount: number;
  monitoredUrlCount: number;
}

// Check if server is online based on lastSeen (within last 2 minutes)
function isServerOnline(lastSeen: string | null): boolean {
  if (!lastSeen) return false;
  const lastSeenDate = new Date(lastSeen);
  const twoMinutesAgo = new Date(Date.now() - 2 * 60 * 1000);
  return lastSeenDate > twoMinutesAgo;
}

interface DashboardStats {
  totalServers: number;
  onlineServers: number;
  totalRouters: number;
  totalServices: number;
  totalUrls: number;
  upUrls: number;
  downUrls: number;
}

export default function DashboardPage() {
  const [servers, setServers] = useState<ServerStats[]>([]);
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [loading, setLoading] = useState(true);

  // Get SSE connection state
  const { isConnected } = useSSE();

  // Calculate stats from servers
  const calculateStats = useCallback((serverList: ServerStats[]) => {
    return {
      totalServers: serverList.length,
      onlineServers: serverList.filter((s) => isServerOnline(s.lastSeen)).length,
      totalRouters: serverList.reduce((acc: number, s: ServerStats) => acc + s.routerCount, 0),
      totalServices: serverList.reduce((acc: number, s: ServerStats) => acc + s.serviceCount, 0),
      totalUrls: serverList.reduce((acc: number, s: ServerStats) => acc + s.monitoredUrlCount, 0),
      upUrls: 0,
      downUrls: 0,
    };
  }, []);

  // Handle SSE updates
  const handleServersUpdate = useCallback((data: unknown) => {
    const updatedServers = data as ServerUpdateData[];
    setServers(updatedServers);
    setStats(calculateStats(updatedServers));
  }, [calculateStats]);

  const handleServerUpdate = useCallback((data: unknown) => {
    const updatedServer = data as ServerUpdateData;
    setServers((prev) => {
      const updated = prev.map((s) =>
        s.id === updatedServer.id ? updatedServer : s
      );
      // If server not found, add it
      if (!prev.find((s) => s.id === updatedServer.id)) {
        updated.push(updatedServer);
      }
      setStats(calculateStats(updated));
      return updated;
    });
  }, [calculateStats]);

  // Subscribe to SSE events
  useSSEEvent("servers-update", handleServersUpdate);
  useSSEEvent("server-update", handleServerUpdate);

  // Initial data fetch
  useEffect(() => {
    async function fetchData() {
      try {
        const serversRes = await fetch("/api/servers");

        if (serversRes.ok) {
          const serversData = await serversRes.json();
          setServers(serversData.data || []);
          setStats(calculateStats(serversData.data || []));
        }
      } catch (error) {
        console.error("Error fetching dashboard data:", error);
      } finally {
        setLoading(false);
      }
    }

    fetchData();
  }, [calculateStats]);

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
        title="Dashboard"
        description="Overview of your Traefik infrastructure"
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
          </div>
        }
      />

      <div className="flex-1 overflow-auto p-6">
        {/* Stats Grid */}
        <div className="mb-8 grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Total Servers</CardTitle>
              <Server className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{stats?.totalServers || 0}</div>
              <p className="text-xs text-muted-foreground">
                {stats?.onlineServers || 0} online
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Total Routers</CardTitle>
              <Activity className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{stats?.totalRouters || 0}</div>
              <p className="text-xs text-muted-foreground">
                Across all servers
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Total Services</CardTitle>
              <Globe className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{stats?.totalServices || 0}</div>
              <p className="text-xs text-muted-foreground">
                Backend services
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Monitored URLs</CardTitle>
              <AlertTriangle className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{stats?.totalUrls || 0}</div>
              <p className="text-xs text-muted-foreground">
                Health checks enabled
              </p>
            </CardContent>
          </Card>
        </div>

        {/* Servers List */}
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <div>
                <CardTitle>Servers</CardTitle>
                <CardDescription>
                  Your configured Traefik instances
                </CardDescription>
              </div>
              <Button asChild>
                <Link href="/servers/new">Add Server</Link>
              </Button>
            </div>
          </CardHeader>
          <CardContent>
            {servers.length === 0 ? (
              <div className="text-center py-8 text-muted-foreground">
                No servers configured. Add your first Traefik instance to get started.
              </div>
            ) : (
              <div className="space-y-4">
                {servers.map((server) => (
                  <div
                    key={server.id}
                    className="flex items-center justify-between rounded-lg border p-4"
                  >
                    <div className="flex items-center gap-4">
                      <div>
                        <div className="font-medium">{server.name}</div>
                        <div className="text-sm text-muted-foreground">
                          {server.host}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-4">
                      <div className="text-sm text-muted-foreground">
                        {server.routerCount} routers, {server.serviceCount} services
                      </div>
                      <Badge variant={isServerOnline(server.lastSeen) ? "success" : "secondary"}>
                        {isServerOnline(server.lastSeen) ? "Online" : "Offline"}
                      </Badge>
                      <Button variant="outline" size="sm" asChild>
                        <Link href={`/servers/${server.id}`}>View</Link>
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
