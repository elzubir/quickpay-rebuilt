import { privatePageMetadata } from "@/lib/private-page-metadata";

export const metadata = privatePageMetadata;

export default function SuccessLayout({ children }: { children: React.ReactNode }) {
  return children;
}
