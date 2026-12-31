# Arneses de verificación

Cada archivo de `pruebas/arneses/` protege un riesgo. Usan PostgreSQL real con datos sintéticos, una base por proceso de prueba que se crea y se descarta. Ninguno se conecta a Monday, a producción ni a cuentas de clientes.

| Riesgo | Arnés | Qué protege |
|---|---|---|
| Dominio | `dominio` | Dinero, porcentajes, redondeo, códigos y transiciones |
| Contratos | `contratos`, `contratos-api` | Que lo declarado sea lo que ocurre; que la API responda según su OpenAPI |
| Persistencia | `persistencia`, `tableros` | Restricciones, transacciones y edición por celda |
| Columnas propias | `columnas` | Tipos, permisos por área, historial, archivo y cambios simultáneos |
| Vistas guardadas | `vistas` | Personales y del equipo, permisos, cambios simultáneos y que un filtro no revele registros ajenos |
| Permisos | `permisos`, `infraestructura` | Roles, organizaciones, proyectos y usuarios de base por proceso |
| Segundo factor | `segundofactor` | Norma RFC 6238, un solo uso, límite de intentos, sesiones sin factor, cambio y recuperación |
| Portal | `portal` | Publicaciones, accesos y documentos |
| Concurrencia | `concurrencia`, `hallazgos-9a4dd15` | Operaciones simultáneas |
| Idempotencia | `idempotencia` | Repeticiones y reintentos |
| Integraciones | `integraciones` | API con credenciales reales, por HTTP |
| Migración | `migracion` | Correspondencias y conciliación |
| Recuperación | `recuperacion` | Fallos a mitad de camino, respaldo y restauración |
| Trazabilidad y soporte | `trazabilidad` | Correlación, registro sin secretos, incidentes y alertas |
| Entregas | `entregas` | Versión única, declaración de cada cambio, manifiesto y registro de despliegues |
| Despliegue | `pruebas/despliegue/instalar.sh` | Instalación completa en contenedores |
| Actualización | `pruebas/despliegue/entregas.sh` | Instalar, volver, negarse y recuperarse, con un registro y entregas locales |

## Fallos provocados

| Escenario | Dónde |
|---|---|
| Almacenamiento no disponible | `recuperacion` y despliegue |
| Base no disponible y recuperación sin reiniciar | `infraestructura` y despliegue |
| Transacción rechazada; operación a medias | `recuperacion` |
| Trabajo interrumpido y reanudado una sola vez | `recuperacion` |
| Petición repetida, también tras reiniciar | `idempotencia`, `integraciones`, `recuperacion` |
| Sesión o acceso revocado | `recuperacion`, `portal`, `integraciones` |
| Proyecto no autorizado | `permisos`, `integraciones` |
| Canal de avisos caído | `trazabilidad` |
| Versión que no arranca; migración que falla; despliegue interrumpido o repetido; artefacto alterado | actualización |

## Ejecutar

```bash
npm test
```

```bash
npm test -- recuperacion
```

Los de contenedores necesitan Docker y la imagen `soren:local`. Cada uno tarda alrededor de un minuto y pueden correr a la vez:

```bash
./pruebas/despliegue/instalar.sh
```

```bash
./pruebas/despliegue/entregas.sh actualizar
```

Los otros dos son `fallas` e `incompatibles`.

## Reproducir un incidente

Se reproduce **con datos sintéticos** o sobre una copia restaurada, nunca repitiendo la operación en producción. SOREN no ofrece «volver a ejecutar» un cobro, un pago ni una liquidación. Un error nuevo se agrega primero como prueba que falla y después se corrige.

## Controles de código

```bash
npm run auditar
```

Revisa a la vez tipos, análisis estático con ESLint, documentos y OpenAPI al día, migraciones, vulnerabilidades y licencias, secretos, límites entre capas y módulos, dueños de tablas, cálculos financieros en la interfaz, formularios que podrían exponer lo escrito y colores fuera de los tokens. Deja `auditoria/informe.md` con el commit exacto. En GitHub, además lista los archivos sensibles que cambiaron (permisos, finanzas, portal, migraciones y despliegue) y corre CodeQL.

No da una nota. Cada hallazgo trae evidencia, impacto, prioridad y cuándo se cierra. Son un complemento: no detectan una regla de negocio mal entendida ni sustituyen la revisión de una persona o una prueba de intrusión.
