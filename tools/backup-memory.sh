#!/usr/bin/env bash
set -euo pipefail

BACKUP_DIR="${OSIRIS_BACKUP_DIR:-./backups}"
PASS="${OSIRIS_BACKUP_PASSPHRASE:?Set OSIRIS_BACKUP_PASSPHRASE}"
mkdir -p "$BACKUP_DIR"

STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
OUT_FILE="$BACKUP_DIR/osiris_memory_${STAMP}.sql.gz.enc"

pg_dump "${DATABASE_URL:?Set DATABASE_URL}" | gzip | openssl enc -aes-256-cbc -salt -pbkdf2 -pass pass:"$PASS" -out "$OUT_FILE"
find "$BACKUP_DIR" -name 'osiris_memory_*.sql.gz.enc' -mtime +14 -delete
echo "Backup saved: $OUT_FILE"
