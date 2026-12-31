import { adjudicacion } from "./adjudicacion";
import { comercial } from "./comercial";
import { documentos } from "./documentos";
import { finanzas } from "./finanzas";
import { operaciones } from "./operaciones";
import * as plataforma from "./plataforma";
import { portal } from "./portal";
import type { Contrato } from "./tipos";

/** Todos los módulos de src/modulos, con su ficha y sus operaciones. */
export const MODULOS = { comercial, adjudicacion, finanzas, operaciones, documentos, portal, ...plataforma };
type PorModulo = (typeof MODULOS)[keyof typeof MODULOS]["operaciones"];
type Claves<T> = T extends unknown ? keyof T : never;
export type NombreOperacion = Extract<Claves<PorModulo>, string>;
export const CONTRATOS = Object.assign({}, ...Object.values(MODULOS).map((m) => m.operaciones)) as Record<NombreOperacion, Contrato>;
