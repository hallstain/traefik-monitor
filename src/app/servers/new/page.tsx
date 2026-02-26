"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Header } from "@/components/layout/Header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ArrowLeft, Save } from "lucide-react";
import Link from "next/link";

export default function NewServerPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [formData, setFormData] = useState({
    name: "",
    host: "",
    apiPort: "8080",
    apiUsername: "",
    apiPassword: "",
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    try {
      const res = await fetch("/api/servers", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          name: formData.name,
          host: formData.host,
          apiPort: parseInt(formData.apiPort, 10),
          apiUsername: formData.apiUsername || null,
          apiPassword: formData.apiPassword || null,
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || "Failed to create server");
      }

      router.push("/servers");
    } catch (err) {
      setError(err instanceof Error ? err.message : "An error occurred");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex h-full flex-col">
      <Header
        title="Add Server"
        description="Configure a new Traefik instance"
        actions={
          <Button variant="outline" asChild>
            <Link href="/servers">
              <ArrowLeft className="mr-2 h-4 w-4" />
              Back
            </Link>
          </Button>
        }
      />

      <div className="flex-1 overflow-auto p-6">
        <Card className="max-w-2xl">
          <CardHeader>
            <CardTitle>Server Configuration</CardTitle>
            <CardDescription>
              Enter the connection details for your Traefik instance
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-6">
              {error && (
                <div className="rounded-md bg-destructive/10 p-3 text-sm text-destructive">
                  {error}
                </div>
              )}

              <div className="space-y-2">
                <Label htmlFor="name">Name</Label>
                <Input
                  id="name"
                  placeholder="Production Traefik"
                  value={formData.name}
                  onChange={(e) =>
                    setFormData({ ...formData, name: e.target.value })
                  }
                  required
                />
              </div>

              <div className="grid gap-4 md:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="host">Host</Label>
                  <Input
                    id="host"
                    placeholder="192.168.1.100"
                    value={formData.host}
                    onChange={(e) =>
                      setFormData({ ...formData, host: e.target.value })
                    }
                    required
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="apiPort">API Port</Label>
                  <Input
                    id="apiPort"
                    type="number"
                    placeholder="8080"
                    value={formData.apiPort}
                    onChange={(e) =>
                      setFormData({ ...formData, apiPort: e.target.value })
                    }
                    required
                  />
                </div>
              </div>

              <div className="grid gap-4 md:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="apiUsername">API Username (optional)</Label>
                  <Input
                    id="apiUsername"
                    placeholder="admin"
                    value={formData.apiUsername}
                    onChange={(e) =>
                      setFormData({ ...formData, apiUsername: e.target.value })
                    }
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="apiPassword">API Password (optional)</Label>
                  <Input
                    id="apiPassword"
                    type="password"
                    placeholder="••••••••"
                    value={formData.apiPassword}
                    onChange={(e) =>
                      setFormData({ ...formData, apiPassword: e.target.value })
                    }
                  />
                </div>
              </div>

              <div className="flex gap-2">
                <Button type="submit" disabled={loading}>
                  <Save className="mr-2 h-4 w-4" />
                  {loading ? "Saving..." : "Save Server"}
                </Button>
                <Button type="button" variant="outline" asChild>
                  <Link href="/servers">Cancel</Link>
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
