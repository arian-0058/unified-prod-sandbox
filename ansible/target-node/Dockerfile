FROM geerlingguy/docker-ubuntu2204-ansible:latest

# پایدارسازی apt در برابر اختلال پروکسی و Pipelining
RUN printf 'Acquire::Retries "10";\nAcquire::http::Pipeline-Depth "0";\n' > /etc/apt/apt.conf.d/99fix-proxy && \
    apt-get update && \
    apt-get install -y --no-install-recommends openssh-server sudo curl ca-certificates && \
    apt-get clean && \
    rm -rf /var/lib/apt/lists/*

RUN mkdir -p /var/run/sshd /root/.ssh && \
    chmod 700 /root/.ssh

COPY id_ed25519.pub /root/.ssh/authorized_keys
RUN chmod 600 /root/.ssh/authorized_keys && \
    systemctl enable ssh

EXPOSE 22 9100