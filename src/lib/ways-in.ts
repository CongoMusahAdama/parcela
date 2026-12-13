import { Globe, MessageSquareText, type LucideIcon } from "lucide-react";
import type { BrandName } from "@/components/home/BrandMark";

/**
 * Every way a business can send orders to Parcela (from the delivery brief).
 * Drives the "Works with how you sell" row and the /works-with/[slug] pages.
 */
export type WayIn = {
  slug: string;
  /** Short name on the homepage card (left out when the logos already say it) */
  label?: string;
  /** Full name on its page */
  title: string;
  marks: BrandName[];
  icon?: LucideIcon;
  goodFor: string;
  intro: string;
  steps: [string, string][];
  setup: string;
  onOurSide: "Automatic" | "Our team enters it";
};

export const WAYS_IN: WayIn[] = [
  {
    slug: "your-website",
    label: "Your website",
    title: "A website built by BigM",
    marks: [],
    icon: Globe,
    goodFor: "Stores whose website BigM built, like Harv Dreams.",
    intro: "Parcela is built into your checkout. Customers see our delivery price when they pay, and the order comes straight to us.",
    steps: [
      ["Customer picks Parcela", "At checkout they choose Parcela and see the delivery price."],
      ["The order reaches us", "It is sent to Parcela automatically. Nothing to forward."],
      ["We pick up and deliver", "A rider collects from your shop and your customer gets a tracking code."],
    ],
    setup: "None. We build it in.",
    onOurSide: "Automatic",
  },
  {
    slug: "shopify-woocommerce",
    title: "Shopify and WooCommerce",
    marks: ["Shopify", "WooCommerce"],
    goodFor: "Stores running on Shopify or WooCommerce.",
    intro: "Paste one private Parcela link into your store settings. Every order is sent to us, and we keep only the ones where the customer chose Parcela.",
    steps: [
      ["Get your private link", "We send you a Parcela link made for your store."],
      ["Paste it once", "Add it in your store's settings. It takes about 2 minutes."],
      ["Orders come to us", "We keep the orders that chose Parcela and arrange the pickup."],
    ],
    setup: "About 2 minutes, once.",
    onOurSide: "Automatic",
  },
  {
    slug: "instagram",
    label: "Instagram",
    title: "Instagram and WhatsApp sellers",
    marks: ["Instagram"],
    goodFor: "Sellers on Instagram or WhatsApp with no website.",
    intro: "Share a “Deliver with Parcela” link in your bio or chats. Your customer enters their address, sees the price, and the order comes to us.",
    steps: [
      ["Get your link", "We give you your own “Deliver with Parcela” link."],
      ["Share it", "Put it in your bio or send it in chats when someone buys."],
      ["Customer fills it in", "They enter their address and see the price. We handle the rest."],
    ],
    setup: "Share the link.",
    onOurSide: "Automatic",
  },
  {
    slug: "whatsapp",
    label: "WhatsApp",
    title: "WhatsApp the order",
    marks: ["WhatsApp"],
    goodFor: "Any business, any size. No setup needed.",
    intro: "Send the order details, or just a screenshot, to Parcela's WhatsApp. Our team enters it and arranges the pickup.",
    steps: [
      ["Send the order", "Message the details or a screenshot to our WhatsApp."],
      ["We enter it", "Our team adds it and confirms the price with you."],
      ["We pick up and deliver", "A rider collects it and your customer gets a tracking code."],
    ],
    setup: "None.",
    onOurSide: "Our team enters it",
  },
  {
    slug: "sms-alerts",
    label: "SMS alerts",
    title: "SMS order alerts",
    marks: [],
    icon: MessageSquareText,
    goodFor: "Online stores that can't add the Parcela link.",
    intro: "Turn on your store's SMS order alerts to our number. For each order that chose Parcela, our team enters it and arranges the pickup.",
    steps: [
      ["Turn on SMS alerts", "In your store, send order alerts to Parcela's number."],
      ["An alert reaches us", "We get the order number for each order that chose Parcela."],
      ["We enter it and deliver", "Our team adds it, a rider picks up, your customer tracks it."],
    ],
    setup: "Turn on SMS alerts to our number.",
    onOurSide: "Our team enters it",
  },
];

export const wayInHref = (slug: string) => `/works-with/${slug}`;
