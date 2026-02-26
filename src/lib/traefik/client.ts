import type { TraefikRouter, TraefikService, TraefikOverview, TraefikEntryPoint } from "./types";

export interface TraefikClientConfig {
  host: string;
  apiPort: number;
  apiUsername?: string | null;
  apiPassword?: string | null;
  timeout?: number;
}

export class TraefikClient {
  private baseUrl: string;
  private authHeader: string | undefined;
  private timeout: number;

  constructor(config: TraefikClientConfig) {
    this.baseUrl = `http://${config.host}:${config.apiPort}/api`;
    this.timeout = config.timeout || 5000;

    if (config.apiUsername && config.apiPassword) {
      const credentials = Buffer.from(`${config.apiUsername}:${config.apiPassword}`).toString("base64");
      this.authHeader = `Basic ${credentials}`;
    }
  }

  private async fetch<T>(endpoint: string): Promise<T> {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), this.timeout);

    try {
      const headers: Record<string, string> = {
        "Accept": "application/json",
      };

      if (this.authHeader) {
        headers["Authorization"] = this.authHeader;
      }

      const response = await fetch(`${this.baseUrl}${endpoint}`, {
        method: "GET",
        headers,
        signal: controller.signal,
      });

      if (!response.ok) {
        throw new Error(`Traefik API error: ${response.status} ${response.statusText}`);
      }

      return await response.json();
    } finally {
      clearTimeout(timeoutId);
    }
  }

  async healthCheck(): Promise<boolean> {
    try {
      await this.fetch<TraefikOverview>("/overview");
      return true;
    } catch {
      return false;
    }
  }

  async getOverview(): Promise<TraefikOverview> {
    return this.fetch<TraefikOverview>("/overview");
  }

  async getRouters(): Promise<TraefikRouter[]> {
    const routers = await this.fetch<TraefikRouter[]>("/http/routers");
    // Traefik returns an array with name property in each item
    return routers;
  }

  async getRouter(name: string): Promise<TraefikRouter | null> {
    try {
      return await this.fetch<TraefikRouter>(`/http/routers/${encodeURIComponent(name)}`);
    } catch {
      return null;
    }
  }

  async getServices(): Promise<TraefikService[]> {
    const services = await this.fetch<TraefikService[]>("/http/services");
    // Traefik returns an array with name property in each item
    return services;
  }

  async getService(name: string): Promise<TraefikService | null> {
    try {
      return await this.fetch<TraefikService>(`/http/services/${encodeURIComponent(name)}`);
    } catch {
      return null;
    }
  }

  async getEntryPoints(): Promise<TraefikEntryPoint[]> {
    const entryPoints = await this.fetch<Record<string, TraefikEntryPoint>>("/entrypoints");
    return Object.entries(entryPoints).map(([name, ep]) => ({
      ...ep,
      name,
    }));
  }
}

// Factory function to create client from server config
export function createTraefikClient(config: TraefikClientConfig): TraefikClient {
  return new TraefikClient(config);
}
