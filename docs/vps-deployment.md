# Guía de Despliegue en Servidor VPS (Producción)
## PC TRONIC · Tienda Online integrada con SVA CRM

Esta guía detalla el despliegue optimizado de la tienda en un servidor VPS Linux (Ubuntu / Debian / AlmaLinux) bajo **Nginx**, **PM2** y **MariaDB**.

---

## 1. Requisitos del Servidor VPS

- **Sistema Operativo:** Ubuntu 22.04 / 24.04 LTS o Debian 12.
- **Node.js:** v20.x o v22.x LTS.
- **MariaDB:** 10.6+ o MySQL 8.0+.
- **Servidor Web:** Nginx (Recomendado como Reverse Proxy) o Apache 2.4+.
- **Gestor de Procesos:** PM2 (`npm install -g pm2`).

---

## 2. Pasos de Instalación y Construcción

### Paso 2.1: Migraciones de Base de Datos
Desde el directorio del proyecto, aplica las migraciones idempontentes sobre la base de datos de producción:
```bash
# Opción directa en PHP (aplica 002 preguntas y 003 índices de rendimiento):
php database/migrate_questions.php

# O vía mariadb CLI:
mariadb -u root -p sva_online < database/migrations/001_sva_tienda_support.sql
mariadb -u root -p sva_online < database/migrations/002_product_questions.sql
mariadb -u root -p sva_online < database/migrations/003_performance_indexes.sql
```

### Paso 2.2: Compilar Backend Node.js
```bash
cd backend
cp .env.example .env
# Configura variables de producción:
# NODE_ENV=production
# CORS_TIENDA_ORIGIN=https://pctronic.app,https://www.pctronic.app
# DB_PASSWORD=tu_password_seguro
# JWT_ACCESS_SECRET=clave_aleatoria_larga_de_32_caracteres
# COOKIE_SECURE=true

npm install --production=false
npm run build
```

Iniciar el backend bajo PM2 con auto-reinicio tras reinicios del VPS:
```bash
pm2 start dist/main.js --name "pctronic-backend" -i max
pm2 save
pm2 startup
```

### Paso 2.3: Compilar Frontend React (Vite)
```bash
cd ../tienda
cp .env.example .env
# VITE_API_BASE_URL=/api/v1 (usa ruta relativa para Nginx)

npm install
npm run build
# Generará la carpeta tienda/dist lista para servir como SPA ultrarrápida
```

---

## 3. Configuración de Nginx (Reverse Proxy + SPA + SSE Stream)

Crea el archivo de configuración en `/etc/nginx/sites-available/pctronic`:

```nginx
server {
    listen 80;
    server_name pctronic.app www.pctronic.app;

    # Directorio de la tienda SPA compilada
    root /srv/http/pctronic_tienda/tienda/dist;
    index index.html;

    # Compresión Gzip para máxima velocidad
    gzip on;
    gzip_types text/plain text/css application/json application/javascript text/xml application/xml text/javascript image/svg+xml;

    # Cabeceras de Seguridad Perimetral
    add_header X-Content-Type-Options "nosniff" always;
    add_header X-Frame-Options "SAMEORIGIN" always;
    add_header Referrer-Policy "strict-origin-when-cross-origin" always;

    # 1. Rutas de la SPA (React Router)
    location / {
        try_files $uri $uri/ /index.html;
    }

    # 2. Proxy hacia la API REST Node.js (:3100)
    location /api/v1/ {
        proxy_pass http://127.0.0.1:3100;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_cache_bypass $http_upgrade;
    }

    # 3. Soporte Especial para Server-Sent Events (SSE en Tiempo Real sin buffering)
    location ~* /questions/stream$ {
        proxy_pass http://127.0.0.1:3100;
        proxy_http_version 1.1;
        proxy_set_header Connection '';
        proxy_buffering off;
        proxy_cache off;
        chunked_transfer_encoding off;
        proxy_read_timeout 86400s;
        proxy_send_timeout 86400s;
    }

    # 4. Exposición segura de imágenes de SVA CRM
    location /sva-media/ {
        proxy_pass http://127.0.0.1:3100/sva-media/;
        expires 30d;
        add_header Cache-Control "public, no-transform";
    }

    # 5. Bloquear acceso a archivos sensibles
    location ~ /\.(env|git|htaccess) {
        deny all;
    }
}
```

Habilitar el sitio y verificar configuración:
```bash
sudo ln -s /etc/nginx/sites-available/pctronic /etc/nginx/sites-enabled/
sudo nginx -t
sudo systemctl reload nginx
```

---

## 4. Certificado SSL con Let's Encrypt

```bash
sudo certbot --nginx -d pctronic.app -d www.pctronic.app
```
