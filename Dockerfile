FROM nginx:1.27-alpine

# Jeu 100 % statique : on sert simplement les fichiers via nginx.
COPY index.html styles.css manifest.webmanifest *.js /usr/share/nginx/html/
COPY assets/ /usr/share/nginx/html/assets/

# Type MIME du manifeste d'application (absent de la liste par défaut de nginx).
RUN sed -i '/^}/i \    application/manifest+json webmanifest;' /etc/nginx/mime.types

EXPOSE 80

HEALTHCHECK --interval=30s --timeout=3s --retries=3 \
  CMD wget -q -O /dev/null http://127.0.0.1/ || exit 1
