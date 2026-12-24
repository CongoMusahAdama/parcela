import type { LucideIcon } from "lucide-react";
import {
  Bell,
  Bike,
  Building2,
  IdCard,
  LayoutDashboard,
  MapPinned,
  ScrollText,
  Store,
  Tag,
  UserRoundCog,
  Users,
  UserCog,
  Wallet,
} from "lucide-react";

export type PlatformNavItem = {
  label: string;
  href: string;
  icon: LucideIcon;
  description: string;
};

export type PlatformNavSection = {
  title: string;
  items: PlatformNavItem[];
};

export const PLATFORM_NAV_SECTIONS: PlatformNavSection[] = [
  {
    title: "Delivery",
    items: [
      {
        label: "Overview",
        href: "/platform/delivery-overview",
        icon: LayoutDashboard,
        description: "Deliveries, riders, money and SMS at a glance.",
      },
      {
        label: "Deliveries",
        href: "/platform/deliveries",
        icon: Bike,
        description: "Delivery orders in every city.",
      },
      {
        label: "Businesses",
        href: "/platform/businesses",
        icon: Store,
        description: "Onboard businesses and track their setup.",
      },
      {
        label: "Riders",
        href: "/platform/riders",
        icon: IdCard,
        description: "Rider profiles and printable Parcela ID cards.",
      },
      {
        label: "Prices",
        href: "/platform/prices",
        icon: Tag,
        description: "Delivery fees customers see when they book.",
      },
      {
        label: "Zone prices",
        href: "/platform/zones",
        icon: MapPinned,
        description: "Prices by zone and place, per city. Team only.",
      },
      {
        label: "Revenue",
        href: "/platform/revenue",
        icon: Wallet,
        description: "Payments, Parcela share and rider payouts.",
      },
    ],
  },
  {
    title: "Control",
    items: [
      {
        label: "Overview",
        href: "/platform/dashboard",
        icon: LayoutDashboard,
        description: "Live operators, HQ access, and setup status.",
      },
      {
        label: "Operators",
        href: "/platform/operators",
        icon: Building2,
        description: "Onboard and configure any transport service.",
      },
      {
        label: "HQ admins",
        href: "/platform/hq-admins",
        icon: UserCog,
        description: "Issue HQ logins after a transport is configured.",
      },
      {
        label: "Users",
        href: "/platform/users",
        icon: Users,
        description: "All logins across transports — reset when someone is locked out.",
      },
      {
        label: "Notifications",
        href: "/platform/notifications",
        icon: Bell,
        description: "SMS staff or all portal users about platform updates.",
      },
    ],
  },
  {
    title: "Record",
    items: [
      {
        label: "Team & account",
        href: "/platform/team",
        icon: UserRoundCog,
        description: "Your login, and logins for the Parcela team.",
      },
      {
        label: "Audit",
        href: "/platform/audit",
        icon: ScrollText,
        description: "Who was onboarded, reset, or suspended.",
      },
    ],
  },
];

export const PLATFORM_NAV_ITEMS = PLATFORM_NAV_SECTIONS.flatMap((s) => s.items);

export function getPlatformNavItem(pathname: string): PlatformNavItem | undefined {
  return PLATFORM_NAV_ITEMS.find(
    (item) => pathname === item.href || pathname.startsWith(`${item.href}/`),
  );
}
