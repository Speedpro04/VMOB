# Atalho para o EasyPanel, que procura o Dockerfile na raiz. O original fica em deploy/Dockerfile.
# Publica a versão web de um app da VMob (EasyPanel).
# Um serviço por app, com o mesmo Dockerfile e o argumento APP:
#   passageiro  APP=vmob         -> vmob.online
#   motorista   APP=vmob-driver  -> motorista.vmob.online
#   painel      APP=vmob-painel  -> painel-operacional.vmob.online (pede PAINEL_USUARIO e PAINEL_SENHA em Environment)
# As variáveis EXPO_PUBLIC_* entram no build (são públicas e vão para o navegador).
# A chave secreta do Supabase (sb_secret_) nunca entra aqui.

FROM node:22-alpine AS build
WORKDIR /app

ARG APP=vmob
ARG EXPO_PUBLIC_SUPABASE_URL
ARG EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY
ARG EXPO_PUBLIC_MAPBOX_TOKEN
ENV EXPO_PUBLIC_SUPABASE_URL=$EXPO_PUBLIC_SUPABASE_URL \
    EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY=$EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY \
    EXPO_PUBLIC_MAPBOX_TOKEN=$EXPO_PUBLIC_MAPBOX_TOKEN \
    CI=1

# Dependências do monorepo (npm workspaces).
COPY package.json package-lock.json ./
COPY apps ./apps
COPY packages ./packages
RUN npm ci --no-audit --no-fund

# Build estático do app escolhido.
RUN cd apps/$APP && npx expo export --platform web --output-dir /app/saida

# Servidor leve: entrega os arquivos e manda toda rota para o index.html.
FROM caddy:2-alpine
ARG APP=vmob
ENV VMOB_APP=$APP
COPY deploy/Caddyfile deploy/Caddyfile.painel deploy/iniciar.sh /etc/caddy/
# O painel interno usa o Caddyfile com a senha extra.
RUN if [ "$APP" = "vmob-painel" ]; then cp /etc/caddy/Caddyfile.painel /etc/caddy/Caddyfile; fi \
 && tr -d '\r' < /etc/caddy/iniciar.sh > /tmp/iniciar.sh \
 && mv /tmp/iniciar.sh /etc/caddy/iniciar.sh && chmod +x /etc/caddy/iniciar.sh
COPY --from=build /app/saida /srv
EXPOSE 80
CMD ["/etc/caddy/iniciar.sh"]
