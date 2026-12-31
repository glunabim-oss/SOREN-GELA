import "./entorno";
import { migrar } from "../datos/migrar";

await migrar(process.env.DATABASE_URL!);
console.log("Migraciones aplicadas.");
