import type { MetadataRoute } from "next";

const siteUrl = "https://quickpay-rebuilt.vercel.app";

export default function sitemap(): MetadataRoute.Sitemap {
  return [
    { url: siteUrl, changeFrequency: "weekly", priority: 1 },
    { url: `${siteUrl}/help`, changeFrequency: "monthly", priority: 0.5 },
  ];
}
