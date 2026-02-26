// Traefik API response types

export interface TraefikRouter {
  name: string;
  rule: string;
  service: string;
  entryPoints: string[];
  tls?: {
    certResolver?: string;
    domains?: { main: string; sans?: string[] }[];
  };
  status: string;
  provider: string;
  using?: string[];
  middlewares?: string[];
  priority?: number;
}

export interface TraefikService {
  name: string;
  type?: string;
  loadBalancer?: {
    servers?: { url: string }[];
    passHostHeader?: boolean;
    healthCheck?: {
      path?: string;
      interval?: string;
      timeout?: string;
    };
  };
  weighted?: {
    services?: { name: string; weight?: number }[];
  };
  mirroring?: {
    service?: string;
    mirrors?: { name: string; percent?: number }[];
  };
  status: string;
  provider: string;
  usedBy?: string[];
  serverStatus?: Record<string, string>;
}

export interface TraefikOverview {
  http: {
    routers: {
      total: number;
      warnings: number;
      errors: number;
    };
    services: {
      total: number;
      warnings: number;
      errors: number;
    };
    middlewares: {
      total: number;
      warnings: number;
      errors: number;
    };
  };
  tcp: {
    routers: {
      total: number;
      warnings: number;
      errors: number;
    };
    services: {
      total: number;
      warnings: number;
      errors: number;
    };
  };
  udp: {
    routers: {
      total: number;
      warnings: number;
      errors: number;
    };
    services: {
      total: number;
      warnings: number;
      errors: number;
    };
  };
}

export interface TraefikEntryPoint {
  name: string;
  address: string;
  usedBy?: string[];
}

export interface TraefikHealth {
  status: "healthy" | "unhealthy";
}
