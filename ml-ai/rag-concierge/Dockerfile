# ==========================================
# Stage 1: Install dependencies into a virtualenv
# ==========================================
FROM python:3.12-slim AS builder

WORKDIR /app

ENV PIP_NO_CACHE_DIR=1

RUN python -m venv /venv

# CPU-only torch keeps the image several GB smaller than the default CUDA build.
RUN /venv/bin/pip install torch --index-url https://download.pytorch.org/whl/cpu

COPY pyproject.toml README.md ./
COPY src ./src
RUN /venv/bin/pip install .

# ==========================================
# Stage 2: Non-root runtime
# ==========================================
FROM python:3.12-slim AS runner

WORKDIR /app

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PATH=/venv/bin:$PATH

RUN groupadd -g 1001 nexusgroup && \
    useradd -u 1001 -g nexusgroup -m nexususer

COPY --from=builder /venv /venv
COPY src ./src

USER nexususer

EXPOSE 8001

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
    CMD ["python", "-c", "import urllib.request; urllib.request.urlopen('http://localhost:8001/health', timeout=4)"]

CMD ["uvicorn", "src.main:app", "--host", "0.0.0.0", "--port", "8001"]
