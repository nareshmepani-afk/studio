"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { APP_VERSION } from "@/config/version";
import {
  resolveMetricForPathname,
  sanitizeAnalyticsPath,
  sanitizeStringValue,
  type AnalyticsMetricKey,
} from "@/lib/telemetry/privacySafeAnalytics";

function dispatchPrivacySafeMetric(
  message: string,
  metricKey: AnalyticsMetricKey,
  route: string,
  severity: "INFO" | "ERROR" = "INFO",
  extra: Record<string, string | number | boolean> = {}
) {
  if (typeof window === "undefined" || typeof fetch !== "function") return;
  try {
    void fetch("/api/telemetry", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      keepalive: true,
      body: JSON.stringify({
        message,
        severity,
        userContext: { userId: null, sessionId: null },
        structPayload: {
          metricKey,
          route: sanitizeAnalyticsPath(route),
          version: APP_VERSION,
          ...extra,
        },
      }),
    }).catch(() => {});
  } catch {
    // Non-blocking telemetry safeguard
  }
}

const PUBLIC_ORIGIN_PATHS = new Set([
  "/",
  "/how-it-works",
  "/pricing",
  "/gift",
  "/cinema",
  "/contact",
  "/login",
  "/register",
]);

const BuildIdLogger = () => {
  const pathname = usePathname();
  const lastTrackedPathRef = useRef<string | null>(null);
  const runtimeErrorCountRef = useRef<number>(0);

  // Passive route-level funnel & studio milestone counter (Rule 8: zero DOM wrappers, zero PII)
  useEffect(() => {
    if (!pathname || pathname.startsWith("/admin")) return;
    const cleanRoute = sanitizeAnalyticsPath(pathname);
    if (lastTrackedPathRef.current === cleanRoute) return;
    lastTrackedPathRef.current = cleanRoute;

    const metricKey = resolveMetricForPathname(cleanRoute);
    if (metricKey) {
      dispatchPrivacySafeMetric(`ROUTE_PULSE_${metricKey.toUpperCase()}`, metricKey, cleanRoute);
    }
  }, [pathname]);

  useEffect(() => {
    if (process.env.NEXT_PUBLIC_BUILD_ID) {
      console.log(`Build ID: ${process.env.NEXT_PUBLIC_BUILD_ID}`);
    }

    // Recover from stale build chunk mismatches automatically across deployments
    // and record privacy-safe uncaught runtime error counts (throttled max 3 per session)
    const handleChunkError = (event: ErrorEvent | PromiseRejectionEvent) => {
      const error = "reason" in event ? event.reason : event.error;
      const message = error?.message || error?.toString() || "";

      if (
        message.includes("Loading chunk") ||
        message.includes("ChunkLoadError") ||
        message.includes("Failed to fetch dynamically imported module") ||
        message.includes("Script error")
      ) {
        console.warn(
          "[BuildGuard] Detected stale build chunk mismatch across deployments. Auto-syncing latest application bundles..."
        );
        if (typeof window !== "undefined") {
          window.location.reload();
        }
        return;
      }

      if (runtimeErrorCountRef.current < 3 && message.trim().length > 0) {
        runtimeErrorCountRef.current += 1;
        const currentPath =
          typeof window !== "undefined" ? window.location.pathname : "/";
        if (!currentPath.startsWith("/admin")) {
          dispatchPrivacySafeMetric(
            "CLIENT_RUNTIME_ERROR",
            "client_runtime_error",
            currentPath,
            "ERROR",
            { errorSummary: sanitizeStringValue(message, 96) }
          );
        }
      }
    };

    // Global capturing click listener for public CTA funnel links (Rule 8: no JSX wrappers)
    const handlePublicCtaCapture = (event: MouseEvent) => {
      if (typeof window === "undefined") return;
      const currentPath = sanitizeAnalyticsPath(window.location.pathname);
      if (!PUBLIC_ORIGIN_PATHS.has(currentPath)) return;

      const target = event.target as HTMLElement | null;
      if (!target || typeof target.closest !== "function") return;
      const anchor = target.closest("a[href]") as HTMLAnchorElement | null;
      if (!anchor) return;

      const rawHref = anchor.getAttribute("href") || "";
      if (rawHref.startsWith("/register")) {
        dispatchPrivacySafeMetric(
          "PUBLIC_CTA_REGISTER_CLICK",
          "public_cta_register_click",
          currentPath
        );
      } else if (rawHref.startsWith("/gift")) {
        dispatchPrivacySafeMetric(
          "PUBLIC_CTA_GIFT_CLICK",
          "public_cta_gift_click",
          currentPath
        );
      } else if (rawHref.startsWith("/pricing") && currentPath !== "/pricing") {
        dispatchPrivacySafeMetric(
          "PUBLIC_CTA_PRICING_CLICK",
          "public_cta_pricing_click",
          currentPath
        );
      }
    };

    window.addEventListener("error", handleChunkError);
    window.addEventListener("unhandledrejection", handleChunkError);
    window.addEventListener("click", handlePublicCtaCapture, { capture: true });

    return () => {
      window.removeEventListener("error", handleChunkError);
      window.removeEventListener("unhandledrejection", handleChunkError);
      window.removeEventListener("click", handlePublicCtaCapture, { capture: true });
    };
  }, []);

  return null;
};

export default BuildIdLogger;
