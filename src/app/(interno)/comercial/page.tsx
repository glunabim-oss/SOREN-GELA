import { rioComercial } from "@/modulos/comercial";
import { listarPersonas, puede } from "@/modulos/nucleo";
import { listarPlantillas } from "@/modulos/operaciones";
import { uno, type Params } from "@/ui/base";
import { NuevaOportunidad } from "@/ui/comercial";
import { Rio } from "@/ui/edificio/rio";
import { exigirSesion } from "@/web/sesion";
export const metadata = { title: "Comercial" };
export default async function Comercial({ searchParams }: { searchParams: Promise<Params> }) {
  const { actor } = await exigirSesion("comercial.leer"), p = await searchParams, edita = puede(actor, "comercial.editar"), adjudica = puede(actor, "comercial.adjudicar");
  const [datos, gente, plantillas] = await Promise.all([rioComercial(actor), edita || adjudica ? listarPersonas(actor) : [], adjudica ? listarPlantillas(actor) : []]), personas = gente.map((x) => ({ id: x.id, nombre: x.nombre })), elegida = uno(p, "oportunidad");
  return <Rio key={elegida ?? ""} datos={datos} edita={edita} personas={personas} adjudica={adjudica ? { gente: personas, plantillas: plantillas.map((x) => ({ v: x.version_id, t: `${x.nombre} v${x.version}` })) } : null} nueva={edita && <NuevaOportunidad actor={actor} rio />} elegida={elegida} filtro={uno(p, "filtro")} />;
}
