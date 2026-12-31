import { redirect } from "next/navigation";
/** Dirección anterior, conservada para los enlaces existentes. */
export default async function Anterior({ params }: { params: Promise<{ id: string }> }) { redirect(`/proyectos/${encodeURIComponent((await params).id)}/ficha`); }
