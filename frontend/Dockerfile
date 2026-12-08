# Stage 1: Build minified production Tailwind CSS (no CDN reliance)
FROM node:20-alpine AS css-builder

WORKDIR /build
COPY package.json tailwind.config.js postcss.config.js ./
RUN npm install --no-audit --no-fund

COPY src ./src
COPY public ./public
RUN npm run build:css

# Stage 2: Serve static frontend via lightweight Nginx
FROM nginx:1.27-alpine

RUN rm -rf /usr/share/nginx/html/*
COPY --from=css-builder /build/public /usr/share/nginx/html

RUN printf 'server {\n\
  listen 80;\n\
  server_name _;\n\
  root /usr/share/nginx/html;\n\
  index index.html;\n\
  gzip on;\n\
  gzip_types text/plain text/css application/javascript application/json image/svg+xml;\n\
  location /assets/ {\n\
    expires 7d;\n\
    add_header Cache-Control "public, max-age=604800";\n\
  }\n\
  location / {\n\
    try_files $uri $uri/ $uri.html /index.html;\n\
  }\n\
}\n' > /etc/nginx/conf.d/default.conf

EXPOSE 80

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget -q -O /dev/null http://127.0.0.1/ || exit 1
