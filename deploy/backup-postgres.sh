#!/bin/sh
set -eu
umask 077

ROOT_DIR="${1:-/opt/alist-web}"
BACKUP_DIR="$ROOT_DIR/backups"
STAMP="$(date -u +%Y%m%dT%H%M%SZ)"

mkdir -p "$BACKUP_DIR"
cd "$ROOT_DIR"
docker compose exec -T db \
  pg_dump -U software_harbor -d software_harbor -Fc \
  > "$BACKUP_DIR/software_harbor_$STAMP.dump"

find "$BACKUP_DIR" -type f -name 'software_harbor_*.dump' -mtime +14 -delete
echo "$BACKUP_DIR/software_harbor_$STAMP.dump"
