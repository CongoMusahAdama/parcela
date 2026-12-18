import type { MetadataRoute } from "next";

const SITE = "https://www.useparcela.com";

export default function sitemap(): MetadataRoute.Sitemap {
  const now = new Date();
  return [
    { url: `${SITE}/`, lastModified: now, changeFrequency: "weekly", priority: 1 },
    { url: `${SITE}/book`, lastModified: now, changeFrequency: "monthly", priority: 0.8 },
    { url: `${SITE}/track`, lastModified: now, changeFrequency: "monthly", priority: 0.6 },
  ];
}
