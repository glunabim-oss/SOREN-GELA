"use client";
/** Red final: atrapa lo que impide dibujar incluso el menú, como una base caída. No usa datos ni sesión. Reintentar recarga: `reset` solo redibuja el mismo fallo del servidor. */
export default function Caida({ error }: { error: Error & { digest?: string } }) {
  return <main className="caida" role="alert"><h1>SOREN no está disponible en este momento</h1><p className="tenue">Lo que ya estaba guardado no se modificó. Vuelve a intentarlo en unos minutos{error.digest ? `; si persiste, informa el código ${error.digest}` : ""}.</p><button className="boton principal" onClick={() => location.reload()}>Reintentar</button></main>;
}
