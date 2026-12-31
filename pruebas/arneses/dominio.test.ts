import { describe, expect, it } from "vitest";
import { extraerCodigo, formarCodigo, normalizarCodigo } from "@/dominio/codigos";
import { leerCsv } from "@/dominio/csv";
import { calcularPresupuesto, estadoCuota, planificarCuotas } from "@/dominio/cuotas";
import { aTexto, aUnidades, clpAUf, formatear, importe, leerNumeroLocal, repartir, ufAClp } from "@/dominio/dinero";

const u = aUnidades;
describe("dinero", () => {
  it("resuelve el ejemplo del informe: neto 100.000, IVA 19 %, cuota 50 %", () => {
    const p = calcularPresupuesto("100000", "19", "CLP");
    expect(p).toEqual({ neto: "100000", impuesto: "19000", total: "119000" });
    expect(planificarCuotas({ ...p, moneda: "CLP" }, [{ numero: 1, descripcion: "a", porcentaje: "50" }, { numero: 2, descripcion: "b", porcentaje: "50" }]).map((c) => c.total)).toEqual(["59500", "59500"]);
  });
  it("reparte sin perder ni crear pesos", () => {
    for (const total of ["100", "1", "999999999999", "10000001"]) {
      const partes = repartir(u(total), ["33.3333", "33.3333", "33.3334"], "CLP");
      expect(partes.reduce((a, b) => a + b, 0n)).toBe(u(total));
      expect(partes.every((p) => p % 10_000n === 0n)).toBe(true);
    }
    expect(repartir(u("100"), ["50", "25", "25"], "CLP").map(aTexto)).toEqual(["50", "25", "25"]);
  });
  it("rechaza porcentajes que no suman 100 y centavos en CLP", () => {
    expect(() => repartir(u("100"), ["50", "49.9999"], "CLP")).toThrow(/100/);
    expect(() => importe("100.5", "CLP")).toThrow();
    expect(importe("100.5", "UF")).toBe(1_005_000n);
  });
  it("no arrastra errores de coma flotante", () => expect(aTexto(u("0.1") + u("0.2"))).toBe("0.3"));
  it("lee importes escritos en formato chileno", () => {
    expect(leerNumeroLocal("$ 1.250.000")).toBe("1250000");
    expect(leerNumeroLocal("38.500,25")).toBe("38500.25");
    expect(leerNumeroLocal("33,3333")).toBe("33.3333");
    expect(leerNumeroLocal("120.5")).toBe("120.5");
    expect(() => leerNumeroLocal("doce")).toThrow();
  });
  it("convierte UF y da formato", () => {
    expect(aTexto(ufAClp(u("10.5"), "38000.55"))).toBe("399006");
    expect(aTexto(clpAUf(u("380005"), "38000.5"))).toBe("10");
    expect(formatear("1250000", "CLP")).toBe("$ 1.250.000");
    expect(formatear("120.5", "UF")).toBe("UF 120,50");
  });
});
describe("cuotas", () => {
  const base = { total: 100n, vence: "2026-05-01", anulada: false };
  it("deriva el estado solo de lo cobrado y la fecha", () => {
    expect(estadoCuota({ ...base, cobrado: 0n }, "2026-04-30")).toBe("prevista");
    expect(estadoCuota({ ...base, cobrado: 40n }, "2026-04-30")).toBe("parcial");
    expect(estadoCuota({ ...base, cobrado: 40n }, "2026-05-02")).toBe("vencida");
    expect(estadoCuota({ ...base, cobrado: 100n }, "2026-05-02")).toBe("cobrada");
  });
});
describe("códigos", () => {
  it("trata ID-165 e ID-0165 como el mismo código, y distingue las series E y M", () => {
    expect(normalizarCodigo("id-165")).toBe(normalizarCodigo("ID-0165"));
    expect(normalizarCodigo("ID-002E")).not.toBe(normalizarCodigo("ID-0002"));
    expect(formarCodigo("proyecto", 168)).toBe("ID-0168");
    expect(formarCodigo("ejecucion", 3)).toBe("ID-003E");
    expect(extraerCodigo("ID-0150 CLINICA  SAN CLEMENTE")).toEqual({ codigo: "ID-0150", nombre: "CLINICA SAN CLEMENTE" });
    expect(extraerCodigo("Template").codigo).toBeNull();
  });
});
it("lee CSV con saltos de línea dentro de un campo", () => expect(leerCsv('\uFEFFa,b\n"x\ny","dice ""hola"""\n')).toEqual([{ a: "x\ny", b: 'dice "hola"' }]));
