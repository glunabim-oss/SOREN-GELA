import comercial from "./piso-comercial.webp";
import direccion from "./piso-direccion.webp";
import finanzas from "./piso-finanzas.webp";
import operaciones from "./piso-operaciones.webp";
import plaza from "./plaza.webp";
import b0 from "./nivel-b0.webp";
import b1 from "./nivel-b1.webp";
import b2 from "./nivel-b2.webp";
import n0 from "./nivel-n0.webp";
import n1 from "./nivel-n1.webp";
import n2 from "./nivel-n2.webp";
import actual from "./nivel-nc.webp";
import falta from "./nivel-np.webp";
import grua from "./nivel-gr.webp";
import terreno from "./nivel-nt.webp";
import torre from "./modelo-torre.webp";
import hotel from "./modelo-hotel.webp";
import bodega from "./modelo-bodega.webp";
import casa from "./modelo-casa.webp";
import clinica from "./modelo-clinica.webp";
import gimnasio from "./modelo-gimnasio.webp";
import piscina from "./modelo-piscina.webp";
import monedas from "./modelo-monedas.webp";
import obra from "./modelo-obra.webp";

/* Ilustraciones propias, hechas para SOREN. Origen y uso: docs/identidad-visual.md. */
export const PISO = { comercial: comercial.src, operaciones: operaciones.src, finanzas: finanzas.src, direccion: direccion.src };
export const PLAZA = plaza.src;
export const NIVEL = { base: [b0.src, b1.src, b2.src], hecho: [n0.src, n1.src, n2.src], actual: actual.src, falta: falta.src, grua: grua.src, terreno: terreno.src };
export const FIGURA = { monedas: monedas.src, obra: obra.src, torre: torre.src };
const MODELOS = [torre.src, hotel.src, bodega.src, casa.src, clinica.src, gimnasio.src, piscina.src];
const cuenta = (s: string) => [...s].reduce((n, x) => (n * 31 + x.charCodeAt(0)) >>> 0, 7);
/** Edificio de fantasía de una oportunidad y estilo de fachada de un proyecto: siempre los mismos para el mismo registro. */
export const modeloDe = (id: string) => MODELOS[cuenta(id) % MODELOS.length]!;
export const fachadaDe = (id: string) => cuenta(id) % 3;
