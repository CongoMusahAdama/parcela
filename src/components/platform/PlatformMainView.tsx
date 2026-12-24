"use client";

import { useEffect, type ComponentType } from "react";
import dynamic from "next/dynamic";
import { AlertCircle, RefreshCw } from "lucide-react";
import { usePlatformDataStatus } from "@/components/platform/PlatformDataContext";
import { usePlatformNav } from "@/components/platform/PlatformNavContext";
import { PlatformViewLoader } from "@/components/platform/PlatformViewLoader";
import { PLATFORM_NAV_ITEMS } from "@/lib/platform-nav";

const PlatformOverviewView = dynamic(
  () =>
    import("@/components/platform/PlatformOverviewView").then((mod) => ({
      default: mod.PlatformOverviewView,
    })),
  { loading: () => <PlatformViewLoader message="Loading overview" /> },
);

const PlatformDeliveriesView = dynamic(
  () =>
    import("@/components/platform/PlatformDeliveriesView").then((mod) => ({
      default: mod.PlatformDeliveriesView,
    })),
  { loading: () => <PlatformViewLoader message="Loading deliveries" /> },
);

const PlatformBusinessesView = dynamic(
  () =>
    import("@/components/platform/PlatformBusinessesView").then((mod) => ({
      default: mod.PlatformBusinessesView,
    })),
  { loading: () => <PlatformViewLoader message="Loading businesses" /> },
);

const PlatformTeamView = dynamic(
  () =>
    import("@/components/platform/PlatformTeamView").then((mod) => ({
      default: mod.PlatformTeamView,
    })),
  { loading: () => <PlatformViewLoader message="Loading team" /> },
);

const PlatformRidersView = dynamic(
  () =>
    import("@/components/platform/PlatformRidersView").then((mod) => ({
      default: mod.PlatformRidersView,
    })),
  { loading: () => <PlatformViewLoader message="Loading riders" /> },
);
const PlatformAccraZonesView = dynamic(
  () =>
    import("@/components/platform/PlatformAccraZonesView").then((mod) => ({
      default: mod.PlatformAccraZonesView,
    })),
  { loading: () => <PlatformViewLoader message="Loading zone prices" /> },
);
const PlatformPricesView = dynamic(
  () =>
    import("@/components/platform/PlatformPricesView").then((mod) => ({
      default: mod.PlatformPricesView,
    })),
  { loading: () => <PlatformViewLoader message="Loading prices" /> },
);
const PlatformRevenueView = dynamic(
  () =>
    import("@/components/platform/PlatformRevenueView").then((mod) => ({
      default: mod.PlatformRevenueView,
    })),
  { loading: () => <PlatformViewLoader message="Loading revenue" /> },
);

const PlatformOperatorsView = dynamic(
  () =>
    import("@/components/platform/PlatformOperatorsView").then((mod) => ({
      default: mod.PlatformOperatorsView,
    })),
  { loading: () => <PlatformViewLoader message="Loading operators" /> },
);

const PlatformHqAdminsView = dynamic(
  () =>
    import("@/components/platform/PlatformHqAdminsView").then((mod) => ({
      default: mod.PlatformHqAdminsView,
    })),
  { loading: () => <PlatformViewLoader message="Loading HQ admins" /> },
);

const PlatformUsersView = dynamic(
  () =>
    import("@/components/platform/PlatformUsersView").then((mod) => ({
      default: mod.PlatformUsersView,
    })),
  { loading: () => <PlatformViewLoader message="Loading users" /> },
);

const PlatformAuditView = dynamic(
  () =>
    import("@/components/platform/PlatformAuditView").then((mod) => ({
      default: mod.PlatformAuditView,
    })),
  { loading: () => <PlatformViewLoader message="Loading audit log" /> },
);

const PlatformNotificationsView = dynamic(
  () =>
    import("@/components/platform/PlatformNotificationsView").then((mod) => ({
      default: mod.PlatformNotificationsView,
    })),
  { loading: () => <PlatformViewLoader message="Loading notifications" /> },
);

const PlatformDeliveryOverviewView = dynamic(
  () =>
    import("@/components/platform/PlatformDeliveryOverviewView").then((mod) => ({
      default: mod.PlatformDeliveryOverviewView,
    })),
  { loading: () => <PlatformViewLoader message="Loading delivery overview" /> },
);

const PLATFORM_VIEWS: Record<string, ComponentType> = {
  "/platform/delivery-overview": PlatformDeliveryOverviewView,
  "/platform/dashboard": PlatformOverviewView,
  "/platform/deliveries": PlatformDeliveriesView,
  "/platform/businesses": PlatformBusinessesView,
  "/platform/riders": PlatformRidersView,
  "/platform/team": PlatformTeamView,
  "/platform/revenue": PlatformRevenueView,
  "/platform/prices": PlatformPricesView,
  "/platform/zones": PlatformAccraZonesView,
  "/platform/operators": PlatformOperatorsView,
  "/platform/hq-admins": PlatformHqAdminsView,
  "/platform/users": PlatformUsersView,
  "/platform/notifications": PlatformNotificationsView,
  "/platform/audit": PlatformAuditView,
};

/** Pages built on the shared operators/users/audit data; the others load their own and open at once. */
const WORKSPACE_PATHS = new Set([
  "/platform/dashboard",
  "/platform/operators",
  "/platform/hq-admins",
  "/platform/users",
  "/platform/audit",
]);

export function PlatformMainView() {
  const { activePath } = usePlatformNav();
  const { loading, error, refresh, requestLoad } = usePlatformDataStatus();
  const View = PLATFORM_VIEWS[activePath];
  const needsWorkspace = !View || WORKSPACE_PATHS.has(activePath);

  useEffect(() => {
    if (needsWorkspace) requestLoad();
  }, [needsWorkspace, requestLoad]);

  if (needsWorkspace && loading && !error) {
    return <PlatformViewLoader message="Syncing platform workspace" />;
  }

  if (needsWorkspace && error) {
    return (
      <div className="flex min-h-full flex-col items-center justify-center gap-4 px-6 py-16 text-center">
        <div className="flex size-12 items-center justify-center rounded-2xl bg-rose-50 text-rose-600">
          <AlertCircle className="size-6" />
        </div>
        <div className="max-w-md space-y-2">
          <p className="font-display text-lg font-bold text-stone-900">Could not load platform data</p>
          <p className="font-body text-sm text-stone-600">{error}</p>
        </div>
        <button
          type="button"
          onClick={() => void refresh()}
          className="inline-flex items-center gap-2 rounded-xl bg-stone-900 px-4 py-2.5 text-sm font-semibold text-white"
        >
          <RefreshCw className="size-4" />
          Try again
        </button>
      </div>
    );
  }

  if (!View) {
    const fallback = PLATFORM_NAV_ITEMS[0]?.href ?? "/platform/dashboard";
    return <PlatformOverviewView key={fallback} />;
  }

  return <View key={activePath} />;
}
