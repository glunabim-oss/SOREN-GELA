import path from "node:path";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import pg from "pg";
import { aplicarRoles, ROLES_BD } from "./roles";

export async function migrar(url: string, carpeta = process.env.MIGRACIONES ?? path.resolve("src/datos/migraciones")) {
  const cliente = new pg.Client({ connectionString: url, application_name: "soren-migraciones" });
  await cliente.connect();
  try {
    // Un solo proceso migra a la vez, aunque arranquen varios contenedores.
    await cliente.query("select pg_advisory_lock(727366)");
    // Las personas pueden seguir trabajando mientras se migra: si una tabla está ocupada, se desiste sin cambiar nada en vez de detener a todos.
    await cliente.query("set lock_timeout = '10s'");
    await migrate(drizzle(cliente), { migrationsFolder: carpeta });
    const roles = await aplicarRoles(cliente);
    // Con separación obligatoria, un rol que falta detiene el despliegue en vez de dejarlo a medio proteger.
    if (process.env.ROLES_BD_OBLIGATORIOS === "si" && roles.length !== ROLES_BD.length) throw new Error(`Faltan usuarios de base de datos: ${ROLES_BD.filter((r) => !roles.includes(r)).join(", ")}.`);
    return { roles };
  } finally {
    await cliente.end();
  }
}
