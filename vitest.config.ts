import { defineConfig } from "vitest/config";
import path from "node:path";

export default defineConfig({
  resolve: { alias: { "@": path.resolve(import.meta.dirname, "src") } },
  test: { include: ["pruebas/**/*.test.ts"], globalSetup: "./pruebas/preparar.ts", setupFiles: ["./pruebas/entorno.ts"], maxWorkers: 4, testTimeout: 20000 },
});
