import Link from "next/link";
import { PISO, PLAZA } from "./index";
import { v } from "./estilo";

export type Area = keyof typeof PISO;
export interface Piso { area: Area; ruta: string; texto: string; aviso?: { n: number; t: string } }
/** El contorno del dibujo: solo él recibe el clic, porque en el edificio los pisos se superponen. */
const CONTORNO = "186,18 548,183 548,279 374,358 12,194 12,97";
/** De arriba hacia abajo. */
const ORDEN: Area[] = ["direccion", "finanzas", "operaciones", "comercial"];
/**
 * Los cuatro departamentos. En la entrada forman el edificio; dentro de un área son el ascensor.
 * Son siempre los mismos elementos: por eso, al entrar, los pisos se mueven hasta el menú.
 */
export function Pisos({ pisos, actual }: { pisos: Piso[]; actual?: string }) {
  const l = ORDEN.flatMap((a) => pisos.filter((p) => p.area === a)), n = l.length;
  return <nav className="pisos" aria-label="Departamentos" style={v({ "--pisos": n, "--razon-casa": (560 / (402 + (n - 1) * 172)).toFixed(4) })}>
    <img className="plaza" src={PLAZA} alt="" draggable={false} />
    {l.map((p, i) => <Link key={p.area} href={p.ruta} className="piso" data-area={p.area} data-k={p.area} aria-current={p.area === actual ? "true" : undefined} draggable={false} style={v({ "--i": i, "--desde-abajo": n - 1 - i })}>
      <img src={PISO[p.area]} alt="" draggable={false} /><svg viewBox="0 0 560 403" aria-hidden="true"><polygon points={CONTORNO} /></svg>
      <span className="piso-nombre">{p.texto}</span>{!!p.aviso?.n && <em title={`${p.aviso.n} ${p.aviso.t}`}>{p.aviso.n > 99 ? "99+" : p.aviso.n}<span className="oculto"> {p.aviso.t}</span></em>}
    </Link>)}
  </nav>;
}
