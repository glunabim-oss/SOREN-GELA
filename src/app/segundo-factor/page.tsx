import Link from "next/link";
import { redirect } from "next/navigation";
import { encode } from "uqr";
import { situacion } from "@/modulos/segundofactor";
import { Acceso, Momento } from "@/ui/base";
import { Avisos, Campo, Dialogo, Formulario } from "@/ui/cliente";
import { activarFactor, desactivarFactor, prepararFactor, renovarCodigos } from "@/web/acciones/cuenta";
import { sesionActual } from "@/web/sesion";

export const metadata = { title: "Segundo factor" };
/** Se dibuja en el servidor: el secreto no pasa por ningún servicio externo. */
function Qr({ texto }: { texto: string }) {
  const { data, size } = encode(texto, { ecc: "M", border: 2 });
  return <svg className="qr" viewBox={`0 0 ${size} ${size}`} role="img" aria-label="Código QR para tu aplicación de códigos" shapeRendering="crispEdges"><path d={data.flatMap((f, y) => f.map((v, x) => (v ? `M${x} ${y}h1v1h-1z` : ""))).join("")} /></svg>;
}
const Codigo = ({ ayuda }: { ayuda?: string }) => <Campo nombre="codigo" etiqueta="Código" autocompletar="one-time-code" ayuda={ayuda} />;
const VIGENTE = "Los 6 números de tu celular o un código de respaldo.";
export default async function SegundoFactor() {
  const s = await sesionActual();
  if (!s) redirect("/ingresar");
  if (s.pendiente === "clave") redirect("/clave");
  const { exigido, activadoEn, respaldos, nuevo } = await situacion(s.actor, s.correo);
  const volver = s.pendiente ? null : <Link href="/">Volver a SOREN</Link>;
  if (nuevo) return <Acceso><h1>Asocia tu celular</h1>
    <ol className="pasos"><li>Instala en tu celular una aplicación de códigos, como Google Authenticator o Microsoft Authenticator.</li><li>En la aplicación, elige agregar una cuenta y escanea este código.</li><li>Escribe los 6 números que aparecen.</li></ol>
    <Qr texto={nuevo.direccion} />
    <details><summary>No puedo escanearlo</summary><p className="menor">Escribe esta clave en la aplicación, de tipo «basada en tiempo»:</p><div className="secreto"><code>{nuevo.secreto}</code></div></details>
    <Avisos><Formulario accion={activarFactor} enviar="Activar"><Codigo /></Formulario></Avisos>
    {activadoEn && <p className="menor tenue">Hasta que lo confirmes sigue vigente tu celular anterior.</p>}{volver}</Acceso>;
  if (!activadoEn) return <Acceso><h1>Protege tu ingreso</h1>
    <p>{s.pendiente ? "Tu organización pide un segundo factor. " : ""}Además de tu clave, SOREN te pedirá un código que cambia cada 30 segundos en tu celular. Así, aunque alguien conozca tu clave, no podrá entrar.</p><p className="tenue">Solo se hace una vez y toma un par de minutos.</p>
    <Avisos><Formulario accion={prepararFactor} enviar="Empezar" /></Avisos>{volver}</Acceso>;
  return <Acceso><h1>Segundo factor activo</h1><p>Desde el <Momento v={activadoEn} />. Te quedan <b>{respaldos}</b> códigos de respaldo.</p>
    <Avisos><Dialogo boton="Cambiar de celular"><Formulario accion={prepararFactor} enviar="Continuar"><Codigo ayuda={VIGENTE} /></Formulario></Dialogo>
      <Dialogo boton="Generar códigos de respaldo nuevos"><Formulario accion={renovarCodigos} enviar="Generar"><p>Los anteriores dejarán de servir.</p><Codigo ayuda={VIGENTE} /></Formulario></Dialogo>
      {exigido ? <p className="menor tenue">Tu organización lo exige, por eso no se puede desactivar.</p> : <Dialogo boton="Desactivar"><Formulario accion={desactivarFactor} enviar="Desactivar" riesgo><p>Volverás a entrar solo con tu clave.</p><Codigo ayuda={VIGENTE} /></Formulario></Dialogo>}</Avisos>{volver}</Acceso>;
}
