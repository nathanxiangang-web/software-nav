#!/bin/sh
set -eu

ROOT_DIR="${1:-/opt/alist-web}"

if [ "$ROOT_DIR" != "/opt/alist-web" ]; then
  echo "默认只准备 /opt/alist-web；如需使用其他目录，请先审查脚本。" >&2
  exit 1
fi

install -d -m 0750 "$ROOT_DIR/backups"
# postgres:18.4-alpine runs as UID/GID 70 and needs to traverse the bind mount root.
install -d -m 0700 -o 70 -g 70 "$ROOT_DIR/postgres-data"
chown -R 70:70 "$ROOT_DIR/postgres-data"
chmod 0700 "$ROOT_DIR/postgres-data"
