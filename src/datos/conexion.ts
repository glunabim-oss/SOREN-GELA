import { AsyncLocalStorage } from "node:async_hooks";
import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import pg from "pg";
import { describirError, registrar } from "@/observabilidad/registro";
import * as esquema from "./esquema";

export type Bd = NodePgDatabase<typeof esquema>;
interface Vigente { db: Bd; enTransaccion: boolean }
const global_ = globalThis as unknown as { __soren?: { pool: pg.Pool; db: Bd; vigente: AsyncLocalStorage<Vigente> } };

/** Con límites: una base que no responde debe producir un error claro en segundos, no peticiones colgadas. */
export function crearConexion(connectionString: string, maximo = 10) {
  const pool = new pg.Pool({ connectionString, max: maximo, connectionTimeoutMillis: 5000, statement_timeout: 20_000, idle_in_transaction_session_timeout: 30_000, application_name: `soren-${process.env.SUPERFICIE ?? "local"}` });
  pool.on("error", (e) => registrar("error", "base.conexion_perdida", { error: describirError(e) }));
  return { pool, db: drizzle(pool, { schema: esquema, casing: "snake_case" }) as Bd };
}
function iniciar() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error("Falta la variable DATABASE_URL.");
  return { ...crearConexion(connectionString, Number(process.env.CONEXIONES_BD ?? 10)), vigente: new AsyncLocalStorage<Vigente>() };
}
const estado = () => (global_.__soren ??= iniciar());

/** Conexión vigente: la transacción en curso, si la hay. */
export const bd = (): Bd => estado().vigente.getStore()?.db ?? estado().db;
/** Ejecuta con otra conexión. Lo usan los arneses para comprobar qué puede hacer cada usuario de base de datos. */
export const conBase = <T>(db: Bd, fn: () => Promise<T>) => estado().vigente.run({ db, enTransaccion: false }, fn);

/** Ejecuta en una transacción. Si ya hay una abierta, se suma a ella: los casos de uso se pueden componer. */
export async function enTransaccion<T>(fn: () => Promise<T>): Promise<T> {
  const e = estado(), v = e.vigente.getStore();
  if (v?.enTransaccion) return fn();
  return (v?.db ?? e.db).transaction((tx) => e.vigente.run({ db: tx as unknown as Bd, enTransaccion: true }, fn));
}
export const cerrarBd = async () => { await global_.__soren?.pool.end(); delete global_.__soren; };

/** Nombre de la restricción violada, si el error viene de PostgreSQL. */
export function restriccionViolada(e: unknown): string | undefined {
  let actual = e as { code?: string; constraint?: string; cause?: unknown } | undefined;
  while (actual) {
    if (actual.code === "23505" || actual.code === "23514" || actual.code === "23503") return actual.constraint;
    actual = actual.cause as typeof actual;
  }
  return undefined;
}
