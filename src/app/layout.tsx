import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = { title: { default: "SOREN", template: "%s · SOREN" }, description: "Intelligent Workspace" };
export const viewport: Viewport = { themeColor: "#f3f9fe" };
export const dynamic = "force-dynamic";
export default function Raiz({ children }: { children: ReactNode }) {
  return <html lang="es-CL"><body>{children}</body></html>;
}
