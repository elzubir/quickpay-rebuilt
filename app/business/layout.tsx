import { privatePageMetadata } from "@/lib/private-page-metadata";

export const metadata = privatePageMetadata;

export default function BusinessLayout({ children }: { children: React.ReactNode }) {
  return children;
}
