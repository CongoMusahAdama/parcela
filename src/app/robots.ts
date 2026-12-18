import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: ["/platform", "/admin", "/staff", "/portal", "/ride", "/api", "/d/", "/r/"],
      },
    ],
    sitemap: "https://www.useparcela.com/sitemap.xml",
  };
}
