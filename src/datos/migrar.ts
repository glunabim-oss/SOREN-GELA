import path from "node:path";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import pg from "pg";

export async function migrar(url: string, carpeta = process.env.MIGRACIONES ?? path.resolve("src/datos/migraciones")) {
  const cliente = new pg.Client({ connectionString: url });
  await cliente.connect();
  try {
    // Un solo proceso migra a la vez, aunque arranquen varios contenedores.
    await cliente.query("select pg_advisory_lock(727366)");
    await migrate(drizzle(cliente), { migrationsFolder: carpeta });
  } finally {
    await cliente.end();
  }
}
