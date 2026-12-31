import gela from "./marca/gela.svg";
import soren from "./marca/nombre-soren.svg";

/* Importados, no en public/: así también se sirven cuando la instalación atiende solo el portal. */
export const LogoGela = ({ alto }: { alto: number }) => <img src={gela.src} alt="GELA Engineering Lab" height={alto} width={Math.round((alto * gela.width) / gela.height)} />;
export const NombreSoren = ({ alto }: { alto: number }) => <img src={soren.src} alt="SOREN" height={alto} width={Math.round((alto * soren.width) / soren.height)} />;

/** Dibujos de dos tonos de la navegación, en el estilo de los módulos de LIV: .s es el tono suave y .f el firme. */
const DIBUJOS = {
  "/": <><path className="s" d="M4 10.500 12 4l8 6.500V18a2.500 2.500 0 0 1-2.500 2.500h-11A2.500 2.500 0 0 1 4 18z" /><path className="f" d="M12 2.500 22 10.700l-1.300 1.600L12 5.200l-8.700 7.100L2 10.700zM9.500 14.500A1.500 1.500 0 0 1 11 13h2a1.500 1.500 0 0 1 1.500 1.500v6h-5z" /></>,
  "/comercial": <><rect className="s" x="2.5" y="7" width="19" height="13" rx="3" /><path className="f" d="M8 7V5.500A2.500 2.500 0 0 1 10.500 3h3A2.500 2.500 0 0 1 16 5.500V7h-2V5.500a.5.5 0 0 0-.5-.5h-3a.5.5 0 0 0-.5.5V7zM2.500 11.500c6 2.700 13 2.700 19 0v2c-2.500 1.100-5 1.700-7.500 1.900V17h-4v-1.600c-2.500-.2-5-.8-7.500-1.900z" /></>,
  "/finanzas": <><rect className="s" x="2.5" y="5" width="19" height="14.500" rx="3" /><path className="f" d="M2.500 8.500h19v3h-19zM14.500 14.500h4v2h-4z" /></>,
  "/operaciones": <><path className="s" d="M2.500 7A2.500 2.500 0 0 1 5 4.500h4.200l2.300 2.500H19A2.500 2.500 0 0 1 21.500 9.500V17a2.500 2.500 0 0 1-2.500 2.500H5A2.500 2.500 0 0 1 2.500 17z" /><path className="f" d="M2.500 11h19v6a2.500 2.500 0 0 1-2.500 2.500H5A2.500 2.500 0 0 1 2.500 17z" /></>,
  "/direccion": <><rect className="s" x="3" y="3.500" width="18" height="17" rx="3" /><path className="f" d="M6.500 12.500h2.800v5H6.500zM10.600 9.500h2.800v8h-2.800zM14.700 6.500h2.800v11h-2.800z" /></>,
  "/documentos": <><path className="s" d="M5 5a2.500 2.500 0 0 1 2.500-2.500H13l6 6V19a2.500 2.500 0 0 1-2.500 2.500h-9A2.500 2.500 0 0 1 5 19z" /><path className="f" d="M13 2.500l6 6h-4.500A1.500 1.500 0 0 1 13 7zM8 12.500h8v1.800H8zM8 16.300h5.500v1.800H8z" /></>,
  "/soporte": <><path className="s" d="M2 11h4.500l2.500-6 4 13 3-7H22v2.500h-4.300L13 23 8.700 9.500 8 11.500 7.800 13.500H2z" /><circle className="f" cx="18.500" cy="5" r="2.800" /></>,
  "/configuracion": <><path className="s" d="M3 6.500h18v2H3zM3 15.500h18v2H3z" /><circle className="f" cx="8.500" cy="7.500" r="3.300" /><circle className="f" cx="15.500" cy="16.500" r="3.300" /></>,
};
export function Dibujo({ de }: { de: string }) {
  const d = DIBUJOS[de as keyof typeof DIBUJOS];
  return d ? <svg className="dibujo" viewBox="0 0 24 24" aria-hidden="true">{d}</svg> : null;
}
