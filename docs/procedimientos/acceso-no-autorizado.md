# Acceso no autorizado

**Señales:** una persona vio algo que no debía, hay ingresos desconocidos, se filtró una clave o un enlace, o aparece `permiso_de_base` sin que hubiera una actualización.

## 1. Contener

| Qué se comprometió | Acción |
|---|---|
| Cuenta de una persona | Desactívala en Configuración: sus sesiones se cierran de inmediato |
| Enlace del portal | «Revocar» en el proyecto: corta también las sesiones abiertas |
| Credencial de LIV u otro servicio | «Revocar» en Configuración |
| Clave de la base | Vacíala en `.env`, ejecuta `./preparar-env.sh` y luego `docker compose up -d` |
| Clave del bucket | Revócala en el proveedor, reemplázala en `.env` y ejecuta `docker compose up -d` |
| Celular de una persona, perdido o robado | Configuración → «Restablecer segundo factor». Confirma antes, en persona o por teléfono, que es quien lo pide |
| `CLAVE_SEGUNDO_FACTOR` | Vacíala, ejecuta `./preparar-env.sh` y `docker compose up -d gestion`. Después restablece el segundo factor de cada persona: ver abajo |
| `SOPORTE_TOKEN` | Vacíalo, ejecuta `./preparar-env.sh`, `docker compose up -d gestion` y actualiza el monitor |
| El servidor | Desconéctalo de Internet desde el panel del proveedor. No lo apagues ni lo reinstales |

### Nadie puede entrar por el segundo factor

Pasa si la única persona que administra perdió su celular y sus códigos, o si cambió `CLAVE_SEGUNDO_FACTOR`. Desde el servidor, por cada cuenta:

```bash
docker compose exec gestion node dist/restablecer-factor.mjs correo@empresa.cl
```

Cierra sus sesiones y le pide activar uno nuevo al ingresar. Queda en la actividad como «Administración del servidor».

## 2. Conservar evidencia

```bash
docker compose logs --no-log-prefix > ~/evidencia-$(date +%Y%m%dT%H%M).log
```

Haz también un respaldo de la base. **No borres nada:** la auditoría no se puede editar y es la mejor evidencia.

## 3. Entender el alcance

«Escribió un código de ingreso que no era válido» significa que alguien **ya conoce la clave** de esa persona: si no fue ella, cámbiala.

En Dirección → Actividad, busca por persona, tipo de actor o tipo de registro. Con un código de correlación, Soporte técnico une la solicitud con lo que hizo. La auditoría registra cambios e ingresos al portal; **no registra cada lectura ni descarga**. El registro técnico guarda las descargas de archivos con su identificador, mientras no rote.

## 4. Avisar

Escala **siempre**, aunque parezca menor. Si hay datos personales o de clientes, Dirección decide con asesoría legal a quién y en qué plazo avisar.
