import { defineConfig } from "drizzle-kit";

export default defineConfig({ dialect: "postgresql", casing: "snake_case", schema: "./src/datos/esquema.ts", out: "./src/datos/migraciones" });
