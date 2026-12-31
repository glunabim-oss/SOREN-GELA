import { api } from "@/web/api";
export const GET = api(async ({ actor }) => ({ tipo: actor.tipo, id: actor.id, nombre: actor.nombre, permisos: [...actor.permisos] }));
