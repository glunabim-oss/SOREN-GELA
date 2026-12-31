import { rioComercial } from "@/modulos/comercial";
import { listarPersonas, puede } from "@/modulos/nucleo";
import { listarPlantillas } from "@/modulos/operaciones";
import { cierresDelAno } from "@/modulos/panorama";
import { uno, type Params } from "@/ui/base";
import { Rio } from "@/ui/edificio/rio";
import { exigirSesion } from "@/web/sesion";
export const metadata = { title: "Comercial" };
export default async function Comercial({ searchParams }: { searchParams: Promise<Params> }) {
  const { actor } = await exigirSesion("comercial.leer"), p = await searchParams, edita = puede(actor, "comercial.editar"), adjudica = puede(actor, "comercial.adjudicar");
  const [datos, cierres, gente, plantillas] = await Promise.all([rioComercial(actor), cierresDelAno(actor), edita || adjudica ? listarPersonas(actor) : [], adjudica ? listarPlantillas(actor) : []]), personas = gente.map((x) => ({ id: x.id, nombre: x.nombre })), elegida = uno(p, "oportunidad");
  return <Rio key={elegida ?? ""} datos={datos} cierres={cierres} edita={edita} personas={personas} adjudica={adjudica ? { gente: personas, plantillas: plantillas.map((x) => ({ v: x.version_id, t: `${x.nombre} v${x.version}` })) } : null} elegida={elegida} filtro={uno(p, "filtro")} />;
}
