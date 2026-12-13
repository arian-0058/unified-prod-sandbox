FROM alpine:3.20

RUN apk add --no-cache mariadb-client tzdata

COPY backup.sh /usr/local/bin/backup.sh
RUN sed -i 's/\r$//' /usr/local/bin/backup.sh && \
    chmod +x /usr/local/bin/backup.sh && \
    mkdir -p /backups

CMD ["/bin/sh", "-c", "echo \"${BACKUP_CRON_SCHEDULE:-0 2 * * *} /usr/local/bin/backup.sh >> /proc/1/fd/1 2>&1\" > /etc/crontabs/root && exec crond -f -l 2"]