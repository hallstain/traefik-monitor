"use client";

import { useEffect, useState, useCallback } from "react";
import { Header } from "@/components/layout/Header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Layers, Globe, ExternalLink, Server, Wifi, WifiOff } from "lucide-react";
import Link from "next/link";
import { useSSE, useSSEEvent } from "@/components/providers/SSEProvider";

interface ServiceUrl {
  id: string;
  name: string;
  url: string;
  lastStatus: string | null;
  lastResponseTime: number | null;
  isActive: boolean;
}

interface Service {
  id: string;
  name: string;
  displayName: string;
  normalizedName: string;
  type: string;
  status: string;
  provider: string;
  loadBalancer: unknown;
  server: {
    id: string;
    name: string;
    host: string;
  };
  urls: ServiceUrl[];
  urlCount: number;
}

interface ServiceUpdateData {
  id: string;
  name: string;
  displayName: string;
  normalizedName: string;
  type: string;
  status: string;
  provider: string;
  serverId: string;
  serverName: string;
  urls: ServiceUrl[];
  urlCount: number;
}

interface ServerInfo {
  id: string;
  name: string;
}

export default function ServicesPage() {
  const [services, setServices] = useState<Service[]>([]);
  const [servers, setServers] = useState<ServerInfo[]>([]);
  const [selectedServerId, setSelectedServerId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  // Get SSE connection state
  const { isConnected } = useSSE();

  // Handle SSE updates for services - full replace with data from server
  const handleServicesUpdate = useCallback((data: unknown) => {
    const updatedServices = data as ServiceUpdateData[];
    
    // Apply server filter if selected
    let filteredServices = selectedServerId
      ? updatedServices.filter((s) => s.serverId === selectedServerId)
      : updatedServices;
    
    // Sort by server name then service name for consistent ordering
    filteredServices.sort((a, b) => {
      const serverCompare = a.serverName.localeCompare(b.serverName);
      if (serverCompare !== 0) return serverCompare;
      return a.displayName.localeCompare(b.displayName);
    });
    
    // Convert to full Service objects
    const newServices: Service[] = filteredServices.map((updated) => ({
      id: updated.id,
      name: updated.name,
      displayName: updated.displayName,
      normalizedName: updated.normalizedName,
      type: updated.type,
      status: updated.status,
      provider: updated.provider,
      loadBalancer: null,
      server: {
        id: updated.serverId,
        name: updated.serverName,
        host: "",
      },
      urls: updated.urls || [],
      urlCount: updated.urlCount,
    }));
    
    setServices(newServices);
  }, [selectedServerId]);

  const handleServiceUpdate = useCallback((data: unknown) => {
    const updatedService = data as ServiceUpdateData;
    setServices((prev) => {
      const exists = prev.find((s) => s.id === updatedService.id);
      let newServices: Service[];
      if (exists) {
        newServices = prev.map((s) => {
          if (s.id === updatedService.id) {
            return {
              ...s,
              name: updatedService.name,
              displayName: updatedService.displayName,
              normalizedName: updatedService.normalizedName,
              type: updatedService.type,
              status: updatedService.status,
              provider: updatedService.provider,
              urls: updatedService.urls || s.urls,
              urlCount: updatedService.urlCount,
              server: {
                ...s.server,
                id: updatedService.serverId,
                name: updatedService.serverName,
              },
            };
          }
          return s;
        });
      } else {
        // Add new service
        const newService: Service = {
          ...updatedService,
          server: {
            id: updatedService.serverId,
            name: updatedService.serverName,
            host: "",
          },
          urls: updatedService.urls || [],
          loadBalancer: null,
        };
        newServices = [...prev, newService];
      }
      
      // Sort by server name then service name for consistent ordering
      newServices.sort((a, b) => {
        const serverCompare = a.server.name.localeCompare(b.server.name);
        if (serverCompare !== 0) return serverCompare;
        return a.displayName.localeCompare(b.displayName);
      });
      
      return newServices;
    });
  }, []);

  // Subscribe to SSE events
  useSSEEvent("services-update", handleServicesUpdate);
  useSSEEvent("service-update", handleServiceUpdate);

  // Fetch servers for filter buttons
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
      }
    }

    fetchServers();
  }, []);

  // Fetch services with optional server filter
  useEffect(() => {
    async function fetchServices() {
      setLoading(true);
      try {
        const url = selectedServerId
          ? `/api/services?serverId=${selectedServerId}`
          : "/api/services";
        const res = await fetch(url);
        if (res.ok) {
          const data = await res.json();
          setServices(data.data || []);
        }
      } catch (error) {
        console.error("Error fetching services:", error);
      } finally {
        setLoading(false);
      }
    }

    fetchServices();
  }, [selectedServerId]);

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "enabled":
        return <Badge variant="success">Enabled</Badge>;
      case "disabled":
        return <Badge variant="secondary">Disabled</Badge>;
      case "warning":
        return <Badge variant="warning">Warning</Badge>;
      case "error":
        return <Badge variant="destructive">Error</Badge>;
      default:
        return <Badge variant="secondary">{status}</Badge>;
    }
  };

  const getUrlStatusBadge = (status: string | null) => {
    if (!status) return <Badge variant="secondary">Unknown</Badge>;

    switch (status) {
      case "up":
        return <Badge variant="success">Up</Badge>;
      case "down":
        return <Badge variant="destructive">Down</Badge>;
      case "slow":
        return <Badge variant="warning">Slow</Badge>;
      default:
        return <Badge variant="secondary">{status}</Badge>;
    }
  };

  return (
    <div className="flex h-full flex-col">
      <Header
        title="Services"
        description="Traefik services with aggregated URLs"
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
        {/* Server filter buttons */}
        <div className="mb-6">
          <div className="flex items-center gap-2 mb-2">
            <Server className="h-4 w-4 text-muted-foreground" />
            <span className="text-sm font-medium">Filter by server:</span>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              variant={selectedServerId === null ? "default" : "outline"}
              size="sm"
              onClick={() => setSelectedServerId(null)}
            >
              All Servers
            </Button>
            {servers.map((server) => (
              <Button
                key={server.id}
                variant={selectedServerId === server.id ? "default" : "outline"}
                size="sm"
                onClick={() => setSelectedServerId(server.id)}
              >
                {server.name}
              </Button>
            ))}
          </div>
        </div>

        {loading ? (
          <div className="flex h-64 items-center justify-center">
            <div className="text-muted-foreground">Loading services...</div>
          </div>
        ) : services.length === 0 ? (
          <Card>
            <CardContent className="flex flex-col items-center justify-center py-12">
              <Layers className="h-12 w-12 text-muted-foreground mb-4" />
              <h3 className="text-lg font-semibold mb-2">No services found</h3>
              <p className="text-muted-foreground text-center mb-4">
                {selectedServerId
                  ? "No services found for the selected server"
                  : "Services will appear here when Traefik routers are configured"}
              </p>
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-4">
            {services.map((service) => (
              <Card key={service.id}>
                <CardHeader className="pb-2">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <Layers className="h-5 w-5 text-muted-foreground" />
                      <CardTitle className="text-lg">{service.displayName}</CardTitle>
                      {getStatusBadge(service.status)}
                    </div>
                    <div className="flex items-center gap-2 text-sm text-muted-foreground">
                      <Server className="h-4 w-4" />
                      <Link
                        href={`/servers/${service.server.id}`}
                        className="hover:text-foreground"
                      >
                        {service.server.name}
                      </Link>
                    </div>
                  </div>
                  <div className="flex items-center gap-4 text-sm text-muted-foreground mt-1">
                    <span>Type: {service.type}</span>
                    <span>Provider: {service.provider}</span>
                    <Badge variant="outline" className="text-xs">
                      {service.urlCount} URL{service.urlCount !== 1 ? "s" : ""}
                    </Badge>
                  </div>
                </CardHeader>
                <CardContent>
                  {service.urls.length > 0 ? (
                    <div className="space-y-2">
                      <div className="text-sm font-medium text-muted-foreground mb-2">
                        Monitored URLs:
                      </div>
                      <div className="grid gap-2">
                        {service.urls.map((url) => (
                          <div
                            key={url.id}
                            className="flex items-center justify-between p-2 rounded-lg bg-muted/50"
                          >
                            <div className="flex items-center gap-3">
                              <Globe className="h-4 w-4 text-muted-foreground" />
                              <div>
                                <div className="flex items-center gap-2">
                                  <span className="font-medium text-sm">
                                    {url.name}
                                  </span>
                                  {getUrlStatusBadge(url.lastStatus)}
                                  {!url.isActive && (
                                    <Badge variant="outline" className="text-xs">
                                      Inactive
                                    </Badge>
                                  )}
                                </div>
                                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                                  <span>{url.url}</span>
                                  <a
                                    href={url.url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="hover:text-foreground"
                                  >
                                    <ExternalLink className="h-3 w-3" />
                                  </a>
                                </div>
                              </div>
                            </div>
                            <div className="text-right text-xs text-muted-foreground">
                              {url.lastResponseTime !== null && (
                                <div>{url.lastResponseTime}ms</div>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <div className="text-sm text-muted-foreground">
                      No monitored URLs associated with this service
                    </div>
                  )}
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
