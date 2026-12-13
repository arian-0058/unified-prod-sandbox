#!/bin/sh
set -eu

BACKUP_DIR="/backups"
RETENTION="${BACKUP_RETENTION_COUNT:-7}"
TIMESTAMP="$(date +%Y%m%d_%H%M%S)"
BACKUP_FILE="${BACKUP_DIR}/${MYSQL_DATABASE}_${TIMESTAMP}.sql.gz"

mkdir -p "${BACKUP_DIR}"

echo "[$(date -Iseconds)] Starting backup of database '${MYSQL_DATABASE}'..."

mariadb-dump \
  --skip-ssl \
  -h "${DB_HOST:-mariadb}" \
  -u "${MYSQL_USER}" \
  -p"${MYSQL_PASSWORD}" \
  --single-transaction \
  --quick \
  "${MYSQL_DATABASE}" | gzip > "${BACKUP_FILE}"

if [ ! -s "${BACKUP_FILE}" ]; then
  echo "[$(date -Iseconds)] ERROR: Backup file is empty!" >&2
  rm -f "${BACKUP_FILE}"
  exit 1
fi

echo "[$(date -Iseconds)] Backup completed: ${BACKUP_FILE} ($(du -h "${BACKUP_FILE}" | cut -f1))"

# Retention: keep only the latest N backups
ls -1t "${BACKUP_DIR}"/*.sql.gz 2>/dev/null | tail -n +$((RETENTION + 1)) | xargs -r rm -f
echo "[$(date -Iseconds)] Retention cleanup done (keeping last ${RETENTION} backups)."