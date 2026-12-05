FROM node:22-alpine

# Le jeu est statique ; server.js le sert et relaie les parties en ligne (WebSocket), sans dépendance npm.
WORKDIR /app
COPY index.html styles.css manifest.webmanifest *.js ./
COPY assets/ ./assets/

ENV PORT=8080
EXPOSE 8080
USER node

HEALTHCHECK --interval=30s --timeout=3s --retries=3 \
  CMD wget -q -O /dev/null http://127.0.0.1:8080/healthz || exit 1

CMD ["node", "server.js"]
