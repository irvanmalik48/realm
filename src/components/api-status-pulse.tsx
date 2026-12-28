"use client";

import { useQuery } from "@tanstack/react-query";
import type { HealthData } from "@/actions/health";
import { fetchClientHealthStatus } from "@/lib/client-health";
import { Activity, ChevronDown, Database, RefreshCw, Server } from "lucide-react";
import { cn } from "@/lib/utils";
import { useEffect, useState } from "react";
import { toast } from "@/hooks/use-toast";

interface HeartbeatPoint {
  id: number;
  status: "healthy" | "degraded" | "unhealthy";
  latency_ms: number;
  timestamp: string;
}

const TOTAL_BARS = 60; // Uptime Kuma dense bar count (60 intervals = 20 minutes)

function formatUptime(seconds: number): string {
  if (seconds < 60) return `${seconds}s`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ${seconds % 60}s`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ${minutes % 60}m`;
  const days = Math.floor(hours / 24);
  return `${days}d ${hours % 24}h`;
}

export function APIStatusPulse() {
  const [isExpanded, setIsExpanded] = useState(false);
  const [history, setHistory] = useState<HeartbeatPoint[]>([]);

  const { data, isFetching, refetch } = useQuery({
    queryKey: ["api-health"],
    queryFn: () => fetchClientHealthStatus(),
    refetchInterval: 20000, // Poll every 20 seconds
    refetchIntervalInBackground: false,
    staleTime: 10000,
  });

  useEffect(() => {
    if (!data?.data) return;
    const timer = setTimeout(() => {
      const point: HeartbeatPoint = {
        id: Date.now(),
        status: data.data.status,
        latency_ms: data.data.latency_ms,
        timestamp: new Date().toISOString(),
      };

      setHistory((prev) => [...prev, point].slice(-TOTAL_BARS));
    }, 0);
    return () => clearTimeout(timer);
  }, [data]);

  const health: HealthData = data?.data || {
    status: "healthy",
    service: "realm-api",
    version: "1.0.0",
    uptime_seconds: 0,
    timestamp: "2026-01-01T00:00:00.000Z",
    database: "connected",
    latency_ms: 0,
  };

  // Only what this visit has measured; bars before that stay empty
  const emptyBars = TOTAL_BARS - history.length;
  const availability = history.length
    ? (history.filter((point) => point.status !== "unhealthy").length /
        history.length) *
      100
    : null;

  const isChecking = !data;
  const isHealthy = data?.ok && health.status === "healthy";
  const isDegraded = data?.ok && health.status === "degraded";
  const isUnhealthy = !isChecking && (!data.ok || health.status === "unhealthy");

  return (
    <div className="w-full bg-background rounded-lg border border-border overflow-hidden transition-colors duration-300">
      {/* Top Header */}
      <div className="w-full px-3.5 py-2.5 sm:px-5 sm:py-3 flex items-center justify-between hover:bg-muted/10 transition-colors gap-2">
        <button
          type="button"
          aria-expanded={isExpanded}
          onClick={() => setIsExpanded(!isExpanded)}
          className="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1 text-left cursor-pointer select-none bg-transparent border-0 p-0 focus:outline-none"
        >
          {/* Radar Pulse Indicator */}
          <div className="relative flex items-center justify-center size-3 shrink-0">
            {isChecking && (
              <span className="relative inline-flex size-2.5 rounded-full bg-muted-foreground/40" />
            )}
            {isHealthy && (
              <>
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                <span className="relative inline-flex size-2.5 rounded-full bg-emerald-500 shadow-glow-emerald" />
              </>
            )}
            {isDegraded && (
              <>
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-amber-400 opacity-75" />
                <span className="relative inline-flex size-2.5 rounded-full bg-amber-500 shadow-glow-amber" />
              </>
            )}
            {isUnhealthy && (
              <>
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-rose-400 opacity-75" />
                <span className="relative inline-flex size-2.5 rounded-full bg-rose-500 shadow-glow-rose" />
              </>
            )}
          </div>

          <div className="flex items-center gap-2 truncate">
            <span className="text-xs sm:text-sm font-semibold tracking-tight whitespace-nowrap">
              {isChecking
                ? "Checking API"
                : isHealthy
                  ? "API Operational"
                  : isDegraded
                    ? "API Degraded"
                    : "API Offline"}
            </span>
            {health.uptime_seconds > 0 && (
              <span className="text-2xs text-muted-foreground font-mono hidden xs:inline">
                up {formatUptime(health.uptime_seconds)}
              </span>
            )}
          </div>
        </button>

        <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
          {health.latency_ms > 0 && (
            <span className="text-2xs font-mono px-2 py-0.5 rounded bg-muted/40 text-muted-foreground border border-border">
              {health.latency_ms}ms
            </span>
          )}
          <button
            type="button"
            aria-label="Check status now"
            onClick={async (e) => {
              e.stopPropagation();
              const result = await refetch();
              if (result?.data?.ok) {
                toast({
                  variant: "success",
                  title: "Status Refreshed",
                  description: "Real-time backend health check successful.",
                });
              } else {
                toast({
                  variant: "destructive",
                  title: "API Check Failed",
                  description: "Could not connect to backend API.",
                });
              }
            }}
            title="Check status now"
            className="text-muted-foreground hover:text-foreground transition-colors p-1 rounded hover:bg-muted/30 flex items-center justify-center cursor-pointer"
          >
            <RefreshCw className={cn("size-3.5", isFetching && "animate-spin text-primary")} />
          </button>
          <button
            type="button"
            aria-label={isExpanded ? "Collapse status details" : "Expand status details"}
            aria-expanded={isExpanded}
            onClick={() => setIsExpanded(!isExpanded)}
            className="text-muted-foreground hover:text-foreground transition-colors p-1 rounded hover:bg-muted/30 flex items-center justify-center cursor-pointer"
          >
            <ChevronDown
              className={cn(
                "size-4 text-muted-foreground transition-transform duration-300",
                isExpanded && "rotate-180",
              )}
            />
          </button>
        </div>
      </div>

      {/* Expandable Section: Dense Uptime Kuma Bar Chart + System Details */}
      {isExpanded && (
        <div className="px-3.5 pb-4 sm:px-5 sm:pb-5 pt-3 border-t border-border/60 bg-muted/5 flex flex-col gap-4 animate-in fade-in slide-in-from-top-1 duration-200">
          {/* Uptime Kuma Dense Bar Chart */}
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between text-2xs font-mono text-muted-foreground px-0.5">
              <span>Heartbeats (20s intervals)</span>
              <span>
                {availability === null
                  ? "No data yet"
                  : `${availability.toFixed(1)}% since you opened this page`}
              </span>
            </div>

            <div className="w-full flex items-center gap-px sm:gap-0.5 h-7 sm:h-8 p-1 rounded-md bg-background/80 border border-border/60">
              {Array.from({ length: emptyBars }, (_, i) => (
                <div key={`empty-${i}`} className="flex-1 h-full rounded-xs bg-muted/60" />
              ))}
              {history.map((item, i) => {
                const idx = emptyBars + i;
                const isPointHealthy = item.status === "healthy";
                const isPointDegraded = item.status === "degraded";
                const isPointUnhealthy = item.status === "unhealthy";

                return (
                  <div
                    key={item.timestamp || item.id}
                    className="flex-1 h-full group relative flex items-center justify-center"
                  >
                    <div
                      className={cn(
                        "w-full h-full rounded-xs transition-all duration-150 group-hover:scale-y-110 group-hover:brightness-125",
                        isPointHealthy && "bg-emerald-500 hover:bg-emerald-400",
                        isPointDegraded && "bg-amber-500 hover:bg-amber-400",
                        isPointUnhealthy && "bg-rose-500 hover:bg-rose-400",
                      )}
                    />
                    {/* Floating Tooltip */}
                    <div
                      className={cn(
                        "absolute bottom-full mb-1.5 hidden group-hover:flex flex-col pointer-events-none z-30",
                        idx < 12
                          ? "left-0 items-start"
                          : idx >= TOTAL_BARS - 12
                            ? "right-0 items-end"
                            : "left-1/2 -translate-x-1/2 items-center",
                      )}
                    >
                      <div className="bg-popover text-popover-foreground border border-border text-3xs font-mono px-2 py-1 rounded shadow-lg whitespace-nowrap">
                        {item.latency_ms}ms · {new Date(item.timestamp).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" })}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="w-full flex items-center justify-between text-3xs font-mono text-muted-foreground/70 px-0.5">
              <span>20m ago</span>
              <span>Now</span>
            </div>
          </div>

          {/* System Metrics Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 sm:gap-3 text-xs">
            <div className="flex flex-col gap-1 p-2 sm:p-2.5 rounded border border-border/50 bg-background/50">
              <div className="flex items-center gap-1.5 text-muted-foreground">
                <Server className="size-3.5 shrink-0" />
                <span>Service</span>
              </div>
              <span className="font-mono font-medium truncate">{health.service} v{health.version}</span>
            </div>

            <div className="flex flex-col gap-1 p-2 sm:p-2.5 rounded border border-border/50 bg-background/50">
              <div className="flex items-center gap-1.5 text-muted-foreground">
                <Database className="size-3.5 shrink-0" />
                <span>Database</span>
              </div>
              <span
                className={cn(
                  "font-mono font-medium capitalize",
                  health.database === "connected"
                    ? "text-emerald-500"
                    : health.database === "not_configured"
                      ? "text-amber-500"
                      : "text-rose-500",
                )}
              >
                {health.database.replace(/_/g, " ")}
              </span>
            </div>

            <div className="flex flex-col gap-1 p-2 sm:p-2.5 rounded border border-border/50 bg-background/50">
              <div className="flex items-center gap-1.5 text-muted-foreground">
                <Activity className="size-3.5 shrink-0" />
                <span>Uptime</span>
              </div>
              <span className="font-mono font-medium">
                {health.uptime_seconds > 0 ? formatUptime(health.uptime_seconds) : "N/A"}
              </span>
            </div>

            <div className="flex flex-col gap-1 p-2 sm:p-2.5 rounded border border-border/50 bg-background/50">
              <div className="flex items-center gap-1.5 text-muted-foreground">
                <RefreshCw className="size-3.5 shrink-0" />
                <span>Last Checked</span>
              </div>
              <span className="font-mono font-medium">
                {new Date(health.timestamp).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" })}
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
