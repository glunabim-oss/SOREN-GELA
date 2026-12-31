"use client";
import "./globals.css";
import Caida from "./error";
export default function CaidaGlobal(p: { error: Error & { digest?: string } }) { return <html lang="es-CL"><body><Caida {...p} /></body></html>; }
