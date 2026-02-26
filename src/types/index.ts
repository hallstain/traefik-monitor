// Server types
export interface Server {
  id: string;
  name: string;
  host: string;
  apiPort: number;
  apiUsername?: string | null;
  apiPassword?: string | null;
  isActive: boolean;
  lastSeen?: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface ServerWithStats extends Server {
  routerCount: number;
  serviceCount: number;
  status: "online" | "offline" | "unknown";
}

// Router types
export interface Router {
  id: string;
  serverId: string;
  name: string;
  rule: string;
  service: string;
  entryPoints: string[];
  tls: boolean;
  status: string;
  provider: string;
  updatedAt: Date;
}

// Service types
export interface Service {
  id: string;
  serverId: string;
  name: string;
  type: string;
  loadBalancer?: Record<string, unknown> | null;
  status: string;
  provider: string;
  updatedAt: Date;
}

// Monitored URL types
export interface MonitoredUrl {
  id: string;
  serverId: string;
  routerId?: string | null;
  name: string;
  url: string;
  scheme: string;
  host: string;
  path?: string | null;
  checkInterval: number;
  timeout: number;
  expectedStatus: number;
  isActive: boolean;
  isAutoDiscovered: boolean;
  lastCheck?: Date | null;
  lastStatus?: string | null;
  lastResponseTime?: number | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface HealthCheckHistory {
  id: string;
  monitoredUrlId: string;
  status: "up" | "down" | "slow";
  responseTime: number;
  statusCode?: number | null;
  error?: string | null;
  checkedAt: Date;
}

// API Response types
export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: string;
}

// Traefik API types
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
  type: string;
  loadBalancer?: {
    servers?: { url: string }[];
    passHostHeader?: boolean;
    healthCheck?: {
      path?: string;
      interval?: string;
      timeout?: string;
    };
  };
  status: string;
  provider: string;
  usedBy?: string[];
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

// Form types
export interface ServerFormData {
  name: string;
  host: string;
  apiPort: number;
  apiUsername?: string;
  apiPassword?: string;
  isActive: boolean;
}

export interface MonitoredUrlFormData {
  name: string;
  url: string;
  scheme: "http" | "https";
  host: string;
  path?: string;
  checkInterval: number;
  timeout: number;
  expectedStatus: number;
  isActive: boolean;
  serverId: string;
}