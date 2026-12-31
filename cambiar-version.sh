#!/usr/bin/env bash
# Cambia qué versión de Puchi se sirve en la raíz (puchi.wanderingcode.dev).
#
#   ./cambiar-version.sh anterior   -> la de antes del aspecto nuevo (2026-12-31,
#                                      tag produccion-antes-aspecto-nuevo)
#   ./cambiar-version.sh nueva      -> la de ahora, la del repo (frontend-next/dist)
#
# Solo cambia la web: el backend y la base de datos son los mismos para las
# dos (la anterior funciona igual con el servidor nuevo). /kokito no se toca.
#
# La anterior está ya compilada en /home/wander/apps/puchi-antes-aspecto, así que
# el cambio es instantáneo: no compila nada. Por si hiciera falta también:
#   - Servidor de antes (el código va montado y se recarga solo):
#     git checkout produccion-antes-aspecto-nuevo -- backend/main.py backend/novedades.py
#   - Datos de antes: /mnt/backups/puchi/puchi_antes_aspecto_nuevo_20261231.dump y
#     puchi_uploads_antes_aspecto_nuevo_20261231.tar.gz (para restaurarlos, ver la
#     cabecera de backup.sh).
set -euo pipefail

CONF=/etc/nginx/sites-enabled/puchi
NUEVA=/home/wander/apps/puchi/frontend-next/dist
ANTERIOR=/home/wander/apps/puchi-antes-aspecto/dist

case "${1:-}" in
  anterior) DESTINO=$ANTERIOR ;;
  nueva)    DESTINO=$NUEVA ;;
  *) echo "Uso: $0 anterior|nueva"; grep -m1 '^    root ' "$CONF"; exit 1 ;;
esac

[ -f "$DESTINO/index.html" ] || { echo "No existe $DESTINO/index.html"; exit 1; }

sudo cp "$CONF" "/home/wander/apps/puchi/nginx-puchi.antes-de-cambiar.conf"
# Solo la primera línea "root" (la de la raíz): /v1 y /kokito van con alias.
sudo sed -i --follow-symlinks "0,/^    root .*;/s##    root $DESTINO;#" "$CONF"
sudo nginx -t
sudo systemctl reload nginx
echo "Raíz de Puchi ahora:"
grep -m1 '^    root ' "$CONF"
