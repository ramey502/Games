FROM --platform=$BUILDPLATFORM node:24.22.3-bookworm-slim@sha256:873f586f3794f52281bd039bf02c048a0be08fde619338f9941bad1eb6b34530 AS dependencies
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev

FROM caddy:2.10.2-alpine@sha256:4c6e91c6ed0e2fa03efd5b44747b625fec79bc9cd06ac5235a779726618e530d
ARG REVISION
LABEL org.opencontainers.image.revision=$REVISION
ENV XDG_CONFIG_HOME=/tmp XDG_DATA_HOME=/tmp
WORKDIR /srv/site
COPY deploy/Caddyfile /etc/caddy/Caddyfile
COPY index.html style.css icon.svg ./
COPY src/ ./src/
COPY minigame/draw.mjs ./minigame/draw.mjs
COPY assets/*.webp assets/rotate-arrow.svg ./assets/
COPY assets/brand/icon-overload-512.png ./assets/brand/icon-overload-512.png
COPY --from=dependencies /app/node_modules/matter-js/build/matter.min.js ./node_modules/matter-js/build/matter.min.js
RUN setcap -r /usr/bin/caddy && printf '%s\n' "$REVISION" > revision.txt
USER 10001:10001
EXPOSE 8080
