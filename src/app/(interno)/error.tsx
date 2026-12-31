"use client";
export default function Fallo({ reset, error }: { reset: () => void; error: Error & { digest?: string } }) {
  return <div className="vacio" role="alert"><b>No pudimos cargar esta vista</b><p>Tus datos no se modificaron. Vuelve a intentarlo{error.digest ? `; si persiste, informa el código ${error.digest}` : ""}.</p><button className="boton principal" onClick={reset}>Reintentar</button></div>;
}
