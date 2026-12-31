# Respaldo y recuperación

| Qué | Cómo se protege | Estado |
|---|---|---|
| Base de datos | `respaldar.sh`, diario, con el usuario `soren_respaldo`, que solo lee | Implementado y verificado en contenedores |
| Copia fuera del VPS | `RESPALDO_REMOTO` con `rclone`; se descarga y compara antes de darla por buena | Implementado. Sin destino configurado ni probado |
| Documentos | Versionado del bucket y copia en otra región | Pendiente: depende del proveedor |
| Configuración (`.env`) | Copia en un gestor de contraseñas, fuera del VPS y aparte de los respaldos. Sin su `CLAVE_SEGUNDO_FACTOR`, al restaurar en otro servidor cada persona debe activar otra vez su segundo factor | Pendiente: lo hace una persona |
| Código e imágenes | Git; cada imagen lleva su commit | Implementado |

Un respaldo cuenta como correcto si el archivo se puede leer. Cuenta como **útil** solo cuando `verificar-restauracion.sh` lo restaura, comprueba que conserva las protecciones y revisa que los datos cuadren. Todos los resultados, también los fallidos, quedan en Soporte técnico y alimentan las alertas.

## Programar

```
17 3 * * * cd /opt/soren/despliegue && RESPALDO_REMOTO=copias:soren ./respaldar.sh 2>&1 | logger -t soren-respaldo
43 4 1 * * cd /opt/soren/despliegue && ./verificar-restauracion.sh 2>&1 | logger -t soren-respaldo
```

El archivo contiene toda la información de la empresa. Usa un destino cifrado (`rclone crypt`) y una credencial que pueda agregar pero no borrar, para que quien comprometa el VPS no elimine también las copias.

Para recuperar datos, sigue [Restauración](procedimientos/restauracion.md). Los objetivos de tiempo y pérdida están en [observabilidad.md](observabilidad.md) y son propuestas por validar.
