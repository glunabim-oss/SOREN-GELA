import { NextResponse, type NextRequest } from "next/server";

/**
 * Cabeceras de seguridad y separación de superficies.
 * La autorización NO se decide aquí: cada caso de uso la comprueba en el servidor.
 */
export function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const superficie = process.env.SUPERFICIE ?? "ambas";
  const esPortal = /^\/(api\/)?portal(\/|$)/.test(pathname);
  // Solo lo mínimo de salud es público en ambas direcciones; el detalle y las métricas existen únicamente en gestión y con credencial.
  if (superficie === "portal" && !esPortal && !/^\/api\/salud(\/(vivo|listo))?$/.test(pathname)) {
    return pathname === "/" ? NextResponse.redirect(new URL("/portal", process.env.URL_PORTAL ?? req.url)) : new NextResponse("No encontrado", { status: 404 });
  }
  if (superficie === "gestion" && esPortal) return new NextResponse("No encontrado", { status: 404 });

  const nonce = btoa(crypto.randomUUID());
  const dev = process.env.NODE_ENV === "development";
  const csp = [
    "default-src 'self'", `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${dev ? " 'unsafe-eval'" : ""}`, "style-src 'self' 'unsafe-inline'", "img-src 'self' data:", "font-src 'self'",
    `connect-src 'self'${dev ? " ws:" : ""}`, "object-src 'none'", "base-uri 'none'", "form-action 'self'", "frame-ancestors 'none'",
  ].join("; ");
  const cabeceras = new Headers(req.headers), correlacion = crypto.randomUUID();
  // Siempre se reemplaza: una correlación elegida desde fuera permitiría mezclar solicitudes ajenas.
  cabeceras.set("x-soren-correlacion", correlacion);
  cabeceras.set("x-nonce", nonce);
  cabeceras.set("content-security-policy", csp);
  const res = NextResponse.next({ request: { headers: cabeceras } });
  res.headers.set("Content-Security-Policy", csp);
  res.headers.set("X-Correlacion", correlacion);
  res.headers.set("X-Content-Type-Options", "nosniff");
  res.headers.set("Referrer-Policy", esPortal ? "no-referrer" : "same-origin");
  res.headers.set("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
  res.headers.set("X-Robots-Tag", "noindex, nofollow");
  if (!dev) res.headers.set("Strict-Transport-Security", "max-age=31536000");
  return res;
}
export const config = { matcher: ["/((?!_next/static|_next/image|favicon|icon).*)"] };
