import { modulo } from "./tipos";
export const adjudicacion = modulo({
  responsabilidad: "El nacimiento de un proyecto. Es el único lugar donde un presupuesto aprobado se convierte en proyecto, plan y cuotas previstas, y donde se ingresa uno que ya estaba en marcha.",
  tablas: ["correlativos"],
  escribeFuera: { proyectos: "Crea el proyecto y registra la plantilla aplicada.", proyecto_fases: "Crea las fases de la plantilla.", proyecto_miembros: "Agrega al responsable al equipo.", tareas: "Crea las tareas de la plantilla.", entregables: "Crea los entregables de la plantilla.", cuotas: "Crea lo pactado, con neto e impuesto del presupuesto.", oportunidades: "La marca como ganada, mediante Comercial.", trabajos: "Pide evaluar alertas, mediante Trabajos." },
  usa: ["nucleo", "comercial", "trabajos"],
  reglas: ["Una oportunidad genera como máximo un proyecto.", "El código es único en la organización, comparado sin ceros ni mayúsculas.", "La suma de las cuotas es exactamente el presupuesto aprobado.", "Una plantilla solo se aplica a un proyecto sin fases."],
  transacciones: "Proyecto, plan, equipo, cuotas, oportunidad, auditoría y trabajo se confirman juntos o no queda nada.",
}, {
  "adjudicacion.adjudicar": {
    resumen: "Convierte un presupuesto aprobado en proyecto, plan de trabajo y cuotas previstas.", permisos: ["comercial.adjudicar", "comercial.leer"],
    entrada: "Nombre y tipo; opcionales código, plantilla, responsable, inicio y alcance.",
    precondiciones: ["CREA cuando la oportunidad no tiene proyecto, su estado es Pre-cierre y el presupuesto está Aprobado.", "DEVUELVE EL EXISTENTE cuando la oportunidad ya tiene proyecto. No compara los datos recibidos ni modifica nada.", "RECHAZA cuando el presupuesto no está aprobado, la oportunidad no está en Pre-cierre, el código ya está en uso, o el responsable o la plantilla no pertenecen a la organización."],
    resultado: "Proyecto, código y `yaExistia`, que distingue la creación de la repetición.", errores: ["sin_permiso", "validacion", "no_encontrado", "regla_negocio", "conflicto"],
    efectos: ["Reserva el correlativo si no se indicó un código.", "La oportunidad pasa a Ganada.", "Encola la evaluación de alertas."],
    repeticion: "Segura. Devuelve el mismo proyecto con `yaExistia: true`, sin efectos ni auditoría nueva.", concurrencia: "Bloquea la oportunidad. Entre varias simultáneas, una crea y las demás reciben el mismo proyecto. La unicidad en la base lo respalda.", auditoria: ["proyecto.adjudicar", "oportunidad.estado"],
  },
  "adjudicacion.crearProyecto": {
    resumen: "Ingresa un proyecto que no viene de un presupuesto de SOREN.", permisos: ["proyectos.editar"],
    entrada: "Cliente, nombre y tipo; opcionales código, plantilla, responsable, inicio, término y alcance.",
    precondiciones: ["El cliente, el responsable y la plantilla son de la organización.", "El código está libre."],
    resultado: "Proyecto y código.", errores: ["sin_permiso", "validacion", "no_encontrado", "conflicto"],
    efectos: ["Reserva el correlativo si no se indicó un código.", "No crea cuotas ni toca Comercial.", "Encola la evaluación de alertas."],
    repeticion: "Con código, la segunda vez da conflicto. Sin código, crea otro proyecto con el siguiente correlativo.", concurrencia: "El correlativo se reserva con bloqueo y la base garantiza que el código es único.", auditoria: ["proyecto.crear"],
  },
  "adjudicacion.planificarProyecto": { resumen: "Da un plan desde una plantilla a un proyecto que nació sin él.", permisos: ["proyectos.editar"], entrada: "Versión de plantilla e inicio.", precondiciones: ["El proyecto está en desarrollo o congelado.", "No tiene fases."], resultado: "Sin contenido.", errores: ["sin_permiso", "validacion", "no_encontrado", "regla_negocio"], efectos: ["Conserva el término previsto si ya estaba acordado."], repeticion: "La segunda vez se rechaza porque ya hay fases.", concurrencia: "Bloquea el proyecto.", auditoria: ["proyecto.plantilla"] },
});
