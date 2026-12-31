import "./entorno";
import { migrar } from "../datos/migrar";

/** Usa la credencial de migraciones: es la única que puede cambiar la estructura. */
const { roles } = await migrar(process.env.DATABASE_URL_MIGRACIONES || process.env.DATABASE_URL!);
console.log(`Migraciones aplicadas. Privilegios aplicados a: ${roles.join(", ") || "ninguno (base de desarrollo con un solo usuario)"}.`);
