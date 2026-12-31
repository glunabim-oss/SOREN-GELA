/**
 * Lo escrito en un formulario se guarda en la pestaña (sessionStorage) mientras se escribe. Solo se recupera si la página
 * se recargó con otra versión de SOREN: en el uso normal, cerrar un formulario sigue descartando lo escrito.
 * Nunca se guardan claves ni archivos.
 */
export interface Borrador { revision: string; valores: Record<string, string[]> }
const PREFIJO = "soren:borrador:";
type Campo = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;
const EXCLUIDOS = new Set(["password", "file", "submit", "button", "reset"]);
const conNombre = (f: HTMLFormElement) => ([...f.elements] as Campo[]).filter((e) => e.name && !e.name.startsWith("$") && "value" in e && !EXCLUIDOS.has(e.type));
const marcable = (e: Campo): e is HTMLInputElement => e.type === "checkbox" || e.type === "radio";
export function leerCampos(f: HTMLFormElement) {
  const v: Record<string, string[]> = {};
  for (const e of conNombre(f)) (v[e.name] ??= []).push(marcable(e) ? String(e.checked) : e.value);
  return v;
}
/** Distingue formularios de la misma página por lo que traían al abrirse: así no se mezclan registros. */
export const claveDe = (usuario: string, enviar: string, iniciales: Record<string, string[]>) => `${PREFIJO}${usuario}:${location.pathname}${location.search}:${enviar}:${JSON.stringify(iniciales)}`;

const intentar = <T,>(fn: () => T): T | undefined => { try { return fn(); } catch { return undefined; } };
const claves = () => intentar(() => Object.keys(sessionStorage).filter((k) => k.startsWith(PREFIJO))) ?? [];
const obtener = (k: string) => intentar(() => JSON.parse(sessionStorage.getItem(k) ?? "null") as Borrador | null) ?? null;
export const guardar = (k: string, b: Borrador) => void intentar(() => sessionStorage.setItem(k, JSON.stringify(b)));
export const olvidar = (k: string) => void intentar(() => sessionStorage.removeItem(k));
export const olvidarTodo = () => claves().forEach(olvidar);
/** Solo el que quedó de otra versión. */
export const pendiente = (k: string, revision: string) => { const b = obtener(k); return b && b.revision !== revision ? b : null; };
export const contarPendientes = (usuario: string, revision: string) => claves().filter((k) => k.startsWith(`${PREFIJO}${usuario}:`) && pendiente(k, revision)).length;

/** Escribe como lo haría una persona, para que React se entere. Devuelve si quedó algún campo que aún no aparece. */
export function reponer(f: HTMLFormElement, valores: Record<string, string[]>) {
  const vistos: Record<string, number> = {};
  for (const e of conNombre(f)) {
    const v = valores[e.name]?.[(vistos[e.name] = (vistos[e.name] ?? -1) + 1)];
    if (v === undefined || e.type === "hidden") continue;
    if (marcable(e)) { if (String(e.checked) !== v) e.click(); continue; }
    if (e.value === v) continue;
    const base = e instanceof HTMLSelectElement ? HTMLSelectElement : e instanceof HTMLTextAreaElement ? HTMLTextAreaElement : HTMLInputElement;
    Object.getOwnPropertyDescriptor(base.prototype, "value")!.set!.call(e, v);
    e.dispatchEvent(new Event(e instanceof HTMLSelectElement ? "change" : "input", { bubbles: true }));
  }
  return Object.keys(valores).some((k) => !(k in vistos));
}
