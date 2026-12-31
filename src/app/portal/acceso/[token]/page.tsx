import { Formulario } from "@/ui/cliente";
import { abrirPortal } from "@/web/acciones/cuenta";
/** Abrir la página no consume ni valida el enlace: los antivirus de correo suelen visitarla antes que la persona. */
export default async function Acceso({ params }: { params: Promise<{ token: string }> }) {
  return <section className="pila" style={{ maxWidth: 460 }}><h1>Seguimiento de tu proyecto</h1><p className="tenue">Este enlace es personal. La sesión dura hasta 8 horas; después puedes volver a abrirlo mientras siga vigente.</p><Formulario accion={abrirPortal.bind(null, (await params).token)} enviar="Entrar al portal" /></section>;
}
