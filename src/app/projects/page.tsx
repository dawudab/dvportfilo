import type { Metadata } from "next";
import { Redirect } from "@/ui/Redirect";

export const metadata: Metadata = { robots: { index: false }, alternates: { canonical: "/" } };

export default function RetiredPage() {
  return <Redirect />;
}
