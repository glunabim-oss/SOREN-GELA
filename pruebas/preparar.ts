import pg from "pg";
import { migrar } from "../src/datos/migrar";

try { process.loadEnvFile(); } catch { /* variables ya definidas */ }

export default async function () {
  const url = process.env.DATABASE_URL_PRUEBAS;
  if (!url) throw new Error("Define DATABASE_URL_PRUEBAS.");
  if (!/test|prueba/i.test(new URL(url).pathname)) throw new Error("Las pruebas vacían la base: su nombre debe contener 'test' o 'prueba'.");
  const c = new pg.Client({ connectionString: url });
  await c.connect();
  await c.query("drop schema if exists public cascade; drop schema if exists drizzle cascade; create schema public");
  await c.end();
  await migrar(url);
}
