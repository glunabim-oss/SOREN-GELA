import type { NextConfig } from "next";

// Se fija al compilar: si cambia SUBIDA_MAXIMA_MB hay que reconstruir la imagen con el mismo valor.
const cuerpoMaximo = `${Number(process.env.SUBIDA_MAXIMA_MB ?? 50) + 2}mb` as const;
const config: NextConfig = {
  output: "standalone",
  poweredByHeader: false,
  // Los archivos se suben por acciones de servidor, que sin esto aceptan solo 1 MB.
  experimental: { proxyClientMaxBodySize: cuerpoMaximo, serverActions: { bodySizeLimit: cuerpoMaximo } },
};
export default config;
