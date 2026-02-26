"use client";

import { useEffect, useState, useCallback } from "react";
import { Header } from "@/components/layout/Header";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Plus, Globe, RefreshCw, ExternalLink, Wifi, WifiOff } from "lucide-react";
import Link from "next/link";
import { useSSE, useSSEEvent, UrlUpdateData } from "@/components/providers/SSEProvider";

interface MonitoredUrl {
  id: string;
  name: string;
  url: string;
  scheme: string;
  host: string;
  path: string | null;
  isActive: boolean;
  isAutoDiscovered: boolean;
  lastCheck: string | null;
  lastStatus: string | null;
  lastResponseTime: number | null;
  server: {
    name: string;
    host: string;
  };
}

export default function MonitoredUrlsPage() {
  const [urls, setUrls] = useState<MonitoredUrl[]>([]);
  const [loading, setLoading] = useState(true);
  const [checking, setChecking] = useState<string | null>(null);

  // Get SSE connection state
  const { isConnected } = useSSE();

  // Handle SSE updates
  const handleUrlUpdate = useCallback((data: unknown) => {
    const updatedUrl = data as UrlUpdateData;
    setUrls((prev) =>
      prev.map((url) =>
        url.id === updatedUrl.id
          ? {
              ...url,
              lastCheck: updatedUrl.lastCheck,
              lastStatus: updatedUrl.lastStatus,
              lastResponseTime: updatedUrl.lastResponseTime,
            }
          : url
      )
    );
  }, []);

  const handleUrlsUpdate = useCallback((data: unknown) => {
    const updatedUrls = data as UrlUpdateData[];
    setUrls((prev) => {
      return prev.map((url) => {
        const updated = updatedUrls.find((u) => u.id === url.id);
        if (updated) {
          return {
            ...url,
            lastCheck: updated.lastCheck,
            lastStatus: updated.lastStatus,
            lastResponseTime: updated.lastResponseTime,
          };
        }
        return url;
      });
    });
  }, []);

  // Subscribe to SSE events
  useSSEEvent("url-update", handleUrlUpdate);
  useSSEEvent("urls-update", handleUrlsUpdate);

  // Initial data fetch
  useEffect(() => {
    async function fetchUrls() {
      try {
        const res = await fetch("/api/monitored-urls");
        if (res.ok) {
          const data = await res.json();
          setUrls(data.data || []);
        }
      } catch (error) {
        console.error("Error fetching monitored URLs:", error);
      } finally {
        setLoading(false);
      }
    }

    fetchUrls();
  }, []);

  const handleCheck = async (id: string) => {
    setChecking(id);
    try {
      const res = await fetch(`/api/monitored-urls/${id}/check`, {
        method: "POST",
      });

      if (res.ok) {
        const data = await res.json();
        setUrls(
          urls.map((url) =>
            url.id === id
              ? {
                  ...url,
                  lastCheck: data.data.lastCheck,
                  lastStatus: data.data.lastStatus,
                  lastResponseTime: data.data.lastResponseTime,
                }
              : url
          )
        );
      }
    } catch (error) {
      console.error("Error checking URL:", error);
    } finally {
      setChecking(null);
    }
  };

  const getStatusBadge = (status: string | null) => {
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
        title="Monitored URLs"
        description="Health checks for your services"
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
              <Link href="/monitored-urls/new">
                <Plus className="mr-2 h-4 w-4" />
                Add URL
              </Link>
            </Button>
          </div>
        }
      />

      <div className="flex-1 overflow-auto p-6">
        {urls.length === 0 ? (
          <Card>
            <CardContent className="flex flex-col items-center justify-center py-12">
              <Globe className="h-12 w-12 text-muted-foreground mb-4" />
              <h3 className="text-lg font-semibold mb-2">No URLs monitored</h3>
              <p className="text-muted-foreground text-center mb-4">
                URLs will be automatically discovered from Traefik routers,
                or you can add them manually
              </p>
              <Button asChild>
                <Link href="/monitored-urls/new">
                  <Plus className="mr-2 h-4 w-4" />
                  Add URL
                </Link>
              </Button>
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-4">
            {urls.map((url) => (
              <Card key={url.id}>
                <CardContent className="flex items-center justify-between p-4">
                  <div className="flex items-center gap-4">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-medium">{url.name}</span>
                        {url.isAutoDiscovered && (
                          <Badge variant="outline" className="text-xs">
                            Auto
                          </Badge>
                        )}
                        {getStatusBadge(url.lastStatus)}
                      </div>
                      <div className="flex items-center gap-2 text-sm text-muted-foreground">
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
                      <div className="text-xs text-muted-foreground">
                        Server: {url.server.name}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-4">
                    <div className="text-right text-sm">
                      {url.lastResponseTime !== null && (
                        <div>{url.lastResponseTime}ms</div>
                      )}
                      {url.lastCheck && (
                        <div className="text-muted-foreground">
                          {new Date(url.lastCheck).toLocaleTimeString()}
                        </div>
                      )}
                    </div>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => handleCheck(url.id)}
                      disabled={checking === url.id}
                    >
                      <RefreshCw
                        className={`h-4 w-4 ${
                          checking === url.id ? "animate-spin" : ""
                        }`}
                      />
                    </Button>
                    <Button variant="outline" size="sm" asChild>
                      <Link href={`/monitored-urls/${url.id}`}>Details</Link>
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
