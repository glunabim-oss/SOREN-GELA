import { redirect } from "next/navigation";
/** El detalle se abre en el panel de su tablero. Se conserva esta dirección para los enlaces existentes. */
export default async function Detalle({ params }: { params: Promise<{ id: string }> }) { redirect(`/comercial/oportunidades?elemento=${encodeURIComponent((await params).id)}`); }
