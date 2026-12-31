import { ErrorDependencia } from "@/dominio/errores";
/**
 * Canal de avisos técnicos. Un webhook que acepte `{ "text": "…" }`, como los de Slack, Teams o Google Chat.
 * Sin AVISOS_WEBHOOK no se envía nada: las alertas quedan visibles en Soporte.
 */
export const hayCanal = () => Boolean(process.env.AVISOS_WEBHOOK);
export async function avisar(texto: string) {
  if (!hayCanal()) return false;
  try {
    const r = await fetch(process.env.AVISOS_WEBHOOK!, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text: texto }), signal: AbortSignal.timeout(10_000), redirect: "error" });
    if (!r.ok) throw new Error(`El canal respondió ${r.status}.`);
    return true;
  } catch (e) { throw new ErrorDependencia("avisos", "interno", "No se pudo enviar el aviso.", new Error(e instanceof Error ? e.message : "Error de red")); }
}
