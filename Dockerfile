FROM node:22-bookworm-slim AS base
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1

FROM base AS construir
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
ARG SUBIDA_MAXIMA_MB=50
ENV SUBIDA_MAXIMA_MB=$SUBIDA_MAXIMA_MB
RUN npm run build

# Una sola imagen: la web, el worker, las migraciones y los comandos cambian solo en el comando de arranque.
FROM base AS final
ENV NODE_ENV=production PORT=3000 HOSTNAME=0.0.0.0 MIGRACIONES=/app/migraciones
COPY --from=construir --chown=node:node /app/.next/standalone ./
COPY --from=construir --chown=node:node /app/.next/static ./.next/static
COPY --from=construir --chown=node:node /app/dist ./dist
COPY --from=construir --chown=node:node /app/src/datos/migraciones ./migraciones
RUN mkdir -p /app/almacen && chown node:node /app/almacen
USER node
EXPOSE 3000
CMD ["node", "server.js"]
