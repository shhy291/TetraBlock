# ── TetraBlock PDF Editor  ─  Docker Image ──────────────────
FROM nginx:1.27-alpine

LABEL org.opencontainers.image.title="TetraBlock PDF Editor"
LABEL org.opencontainers.image.description="Browser-based PDF editor with annotation and conversion"
LABEL org.opencontainers.image.source="https://github.com/shhy291/TetraBlock"

# 앱 파일 복사
COPY index.html  /usr/share/nginx/html/index.html
COPY style.css   /usr/share/nginx/html/style.css
COPY app.js      /usr/share/nginx/html/app.js

# nginx 설정 복사
COPY nginx.conf  /etc/nginx/conf.d/default.conf

# nginx 기본 설정에서 server 블록 제거 (conf.d 우선)
RUN sed -i '/include \/etc\/nginx\/conf\.d\/\*\.conf;/!d' /etc/nginx/nginx.conf || true

EXPOSE 80

HEALTHCHECK --interval=30s --timeout=5s --start-period=5s --retries=3 \
  CMD wget -q --spider http://localhost/ || exit 1

CMD ["nginx", "-g", "daemon off;"]
