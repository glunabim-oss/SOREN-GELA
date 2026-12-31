import { build } from "esbuild";
// Procesos de servidor en un solo archivo, para que la imagen final no necesite node_modules de desarrollo.
await build({
  entryPoints: { worker: "src/trabajos/worker.ts", migrar: "src/comandos/migrar.ts", "crear-admin": "src/comandos/crear-admin.ts", "restablecer-factor": "src/comandos/restablecer-factor.ts", importar: "src/comandos/importar.ts", verificar: "src/comandos/verificar.ts" },
  outdir: "dist", outExtension: { ".js": ".mjs" }, bundle: true, platform: "node", target: "node22", format: "esm", alias: { "@": "./src" }, external: ["pg-native"],
  banner: { js: 'import { createRequire as __r } from "node:module"; const require = __r(import.meta.url);' }, logLevel: "warning",
});
