import pg from "pg";
import { migrar } from "../src/datos/migrar";

try { process.loadEnvFile(); } catch { /* variables ya definidas */ }

export default async function () {
  const url = process.env.DATABASE_URL_PRUEBAS;
  if (!url) throw new Error("Define DATABASE_URL_PRUEBAS.");
  if (!/test|prueba/i.test(new URL(url).pathname)) throw new Error("Las pruebas vacían la base: su nombre debe contener 'test' o 'prueba'.");
  // Crea la base de pruebas la primera vez.
  const mantenimiento = new URL(url), nombre = mantenimiento.pathname.slice(1);
  mantenimiento.pathname = "/postgres";
  const m = new pg.Client({ connectionString: mantenimiento.href });
  await m.connect();
  if (!(await m.query("select 1 from pg_database where datname = $1", [nombre])).rowCount) await m.query(`create database ${pg.escapeIdentifier(nombre)}`);
  await m.end();
  const c = new pg.Client({ connectionString: url });
  await c.connect();
  await c.query("drop schema if exists public cascade; drop schema if exists drizzle cascade; create schema public");
  await c.end();
  await migrar(url);
}
