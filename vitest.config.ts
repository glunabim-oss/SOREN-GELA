import { defineConfig } from "vitest/config";
import path from "node:path";

export default defineConfig({
  resolve: { alias: { "@": path.resolve(import.meta.dirname, "src") } },
  test: { include: ["pruebas/**/*.test.ts"], globalSetup: "./pruebas/preparar.ts", setupFiles: ["./pruebas/entorno.ts"], fileParallelism: false, testTimeout: 20000 },
});
