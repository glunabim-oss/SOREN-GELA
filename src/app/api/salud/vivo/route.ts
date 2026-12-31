export const dynamic = "force-dynamic";
/** El proceso responde. No consulta dependencias: reiniciarlo no arreglaría una base caída. */
export const GET = () => Response.json({ estado: "vivo" }, { headers: { "Cache-Control": "no-store" } });
