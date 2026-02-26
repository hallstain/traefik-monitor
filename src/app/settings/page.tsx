"use client";

import { Header } from "@/components/layout/Header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Settings, Database, RefreshCw } from "lucide-react";

export default function SettingsPage() {
  return (
    <div className="flex h-full flex-col">
      <Header
        title="Settings"
        description="Application configuration"
      />

      <div className="flex-1 overflow-auto p-6">
        <div className="grid gap-6 max-w-2xl">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Database className="h-5 w-5" />
                Database
              </CardTitle>
              <CardDescription>
                Database connection and management
              </CardDescription>
            </CardHeader>
            <CardContent>
              <p className="text-sm text-muted-foreground mb-4">
                Connected to PostgreSQL database
              </p>
              <Button variant="outline">
                <RefreshCw className="mr-2 h-4 w-4" />
                Sync Database
              </Button>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Settings className="h-5 w-5" />
                General
              </CardTitle>
              <CardDescription>
                General application settings
              </CardDescription>
            </CardHeader>
            <CardContent>
              <p className="text-sm text-muted-foreground">
                No settings available yet. This page will be expanded with more options.
              </p>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
