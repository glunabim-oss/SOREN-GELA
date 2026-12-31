import pg from "pg";
import { migrar } from "../src/datos/migrar";
import { ROLES_BD } from "../src/datos/roles";
import { NOMBRE_PLANTILLA, PREFIJO_ROLES } from "./comun";

try { process.loadEnvFile(); } catch { /* variables ya definidas */ }

/** Prepara una base plantilla ya migrada. Cada arnés trabaja sobre su propia copia (entorno.ts) y pueden correr a la vez. */
export default async function () {
  const url = process.env.DATABASE_URL_PRUEBAS;
  if (!url) throw new Error("Define DATABASE_URL_PRUEBAS.");
  if (!/test|prueba/i.test(new URL(url).pathname)) throw new Error("Las pruebas vacían la base: su nombre debe contener 'test' o 'prueba'.");
  const mantenimiento = new URL(url), base = mantenimiento.pathname.slice(1), plantilla = NOMBRE_PLANTILLA(base);
  mantenimiento.pathname = "/postgres";
  const m = new pg.Client({ connectionString: mantenimiento.href });
  await m.connect();
  // Usuarios propios de las pruebas: los del sistema real no se tocan aunque compartan servidor.
  for (const r of ROLES_BD) if (!(await m.query("select 1 from pg_roles where rolname = $1", [`${PREFIJO_ROLES}_${r}`])).rowCount) await m.query(`create role ${PREFIJO_ROLES}_${r} login password 'prueba'`);
  await m.query(`drop database if exists ${pg.escapeIdentifier(plantilla)} with (force)`);
  await m.query(`create database ${pg.escapeIdentifier(plantilla)}`);
  await m.end();
  process.env.ROLES_BD_PREFIJO = PREFIJO_ROLES;
  await migrar(Object.assign(new URL(url), { pathname: `/${plantilla}` }).href);
}
