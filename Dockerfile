# Imagem para Cloud Run (southamerica-east1). Credencial: conta de serviço só de leitura anexada ao serviço (sem chave no container).
# Debian slim (glibc): os binários nativos do TypeScript 7, Tailwind e lightningcss não têm todos variante musl.
FROM node:22-slim AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

FROM node:22-slim AS build
WORKDIR /app
# FONTE_DADOS=gcp: a imagem é a de produção (sem ela, o build e o servidor entram no modo demonstração).
ENV NEXT_STANDALONE=1 NEXT_TELEMETRY_DISABLED=1 FONTE_DADOS=gcp
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npm run build

FROM node:22-slim
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=8080 HOSTNAME=0.0.0.0 FONTE_DADOS=gcp
COPY --from=build /app/.next/standalone ./
COPY --from=build /app/.next/static ./.next/static
COPY --from=build /app/public ./public
# Pasta de cache do Next (otimização de imagens) gravável pelo usuário node.
RUN mkdir -p .next/cache && chown -R node:node .next/cache
USER node
EXPOSE 8080
CMD ["node", "server.js"]
