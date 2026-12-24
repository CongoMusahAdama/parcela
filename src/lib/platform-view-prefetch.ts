const PLATFORM_VIEW_LOADERS: Record<string, () => Promise<unknown>> = {
  "/platform/dashboard": () => import("@/components/platform/PlatformOverviewView"),
  "/platform/delivery-overview": () => import("@/components/platform/PlatformDeliveryOverviewView"),
  "/platform/deliveries": () => import("@/components/platform/PlatformDeliveriesView"),
  "/platform/businesses": () => import("@/components/platform/PlatformBusinessesView"),
  "/platform/riders": () => import("@/components/platform/PlatformRidersView"),
  "/platform/team": () => import("@/components/platform/PlatformTeamView"),
  "/platform/revenue": () => import("@/components/platform/PlatformRevenueView"),
  "/platform/prices": () => import("@/components/platform/PlatformPricesView"),
  "/platform/zones": () => import("@/components/platform/PlatformAccraZonesView"),
  "/platform/operators": () => import("@/components/platform/PlatformOperatorsView"),
  "/platform/hq-admins": () => import("@/components/platform/PlatformHqAdminsView"),
  "/platform/users": () => import("@/components/platform/PlatformUsersView"),
  "/platform/notifications": () => import("@/components/platform/PlatformNotificationsView"),
  "/platform/audit": () => import("@/components/platform/PlatformAuditView"),
};

export function prefetchPlatformView(href: string) {
  const load = PLATFORM_VIEW_LOADERS[href];
  if (load) void load();
}

export function prefetchAllPlatformViews() {
  return Promise.all(Object.values(PLATFORM_VIEW_LOADERS).map((load) => load())).catch(
    () => undefined,
  );
}
