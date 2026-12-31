import { AsyncLocalStorage } from "node:async_hooks";
import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import pg from "pg";
import * as esquema from "./esquema";

export type Bd = NodePgDatabase<typeof esquema>;
const global_ = globalThis as unknown as { __soren?: { pool: pg.Pool; db: Bd; tx: AsyncLocalStorage<Bd> } };

function iniciar() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error("Falta la variable DATABASE_URL.");
  const pool = new pg.Pool({ connectionString, max: 10 });
  pool.on("error", (e) => console.error("[bd] conexión inactiva con error:", e.message));
  return { pool, db: drizzle(pool, { schema: esquema, casing: "snake_case" }), tx: new AsyncLocalStorage<Bd>() };
}
const estado = () => (global_.__soren ??= iniciar());

/** Conexión vigente: la transacción en curso, si la hay. */
export const bd = (): Bd => estado().tx.getStore() ?? estado().db;

/** Ejecuta en una transacción. Si ya hay una abierta, se suma a ella: los casos de uso se pueden componer. */
export async function enTransaccion<T>(fn: () => Promise<T>): Promise<T> {
  const e = estado();
  if (e.tx.getStore()) return fn();
  return e.db.transaction((tx) => e.tx.run(tx as unknown as Bd, fn));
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
