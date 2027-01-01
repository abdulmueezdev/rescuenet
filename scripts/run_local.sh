#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
STATE_DIR="$ROOT/.rescuenet-local"
PID_FILE="$STATE_DIR/server.pid"
LOG_FILE="$STATE_DIR/server.log"

PORT="${RESCUENET_PORT:-8080}"
DB_PORT="${RESCUENET_DB_PORT:-5439}"
DB_NAME="${RESCUENET_DB_NAME:-rescuenet_local}"
DB_CONTAINER="${RESCUENET_DB_CONTAINER:-rescuenet-local-db}"
DB_VOLUME="${RESCUENET_DB_VOLUME:-rescuenet-local-pgdata}"
BASE_URL="http://127.0.0.1:${PORT}"

if [[ ! "$DB_CONTAINER" =~ ^[a-zA-Z0-9][a-zA-Z0-9_.-]*$ ]]; then
  echo "Invalid local database container name." >&2
  exit 1
fi

ACTION="${1:-start}"
REBUILD="${2:-}"

require_cmd() {
  if ! command -v "$1" >/dev/null 2>&1; then
    echo "Error: required command '$1' was not found on PATH." >&2
    exit 1
  fi
}

is_running() {
  if [ -f "$PID_FILE" ]; then
    local pid
    pid="$(cat "$PID_FILE" 2>/dev/null || true)"
    if [ -n "$pid" ] && kill -0 "$pid" 2>/dev/null; then
      return 0
    fi
  fi
  return 1
}

stop_server() {
  if is_running; then
    local pid
    pid="$(cat "$PID_FILE")"
    kill "$pid" 2>/dev/null || true
    for _ in $(seq 1 20); do
      if ! kill -0 "$pid" 2>/dev/null; then
        break
      fi
      sleep 0.2
    done
    kill -9 "$pid" 2>/dev/null || true
    echo "Stopped RescueNet server (PID $pid)."
  else
    echo "RescueNet server is not running."
  fi
  rm -f "$PID_FILE"
  if command -v docker >/dev/null 2>&1; then
    if docker ps --format '{{.Names}}' | grep -Fxq -- "$DB_CONTAINER"; then
      docker stop "$DB_CONTAINER" >/dev/null
      echo "Stopped local PostgreSQL container '$DB_CONTAINER' (data preserved in volume '$DB_VOLUME')."
    fi
  fi
}

ensure_venv() {
  require_cmd python3
  if [ ! -x "$ROOT/.venv/bin/python" ]; then
    echo "Creating Python virtual environment at $ROOT/.venv ..."
    if ! python3 -m venv "$ROOT/.venv" 2>/dev/null; then
      python3 -m venv --without-pip "$ROOT/.venv"
    fi
  fi
  if ! "$ROOT/.venv/bin/python" -c "import flask, sqlalchemy, psycopg, alembic" >/dev/null 2>&1; then
    echo "Installing Python API and migration dependencies ..."
    if [ -x "$ROOT/.venv/bin/pip" ]; then
      "$ROOT/.venv/bin/pip" install --only-binary=:all: \
        -r "$ROOT/apps/api/requirements.txt" \
        -r "$ROOT/apps/api/requirements-migrate.txt"
    else
      python3 -m pip --python "$ROOT/.venv" install --only-binary=:all: \
        -r "$ROOT/apps/api/requirements.txt" \
        -r "$ROOT/apps/api/requirements-migrate.txt"
    fi
  fi
}

ensure_frontend() {
  require_cmd node
  require_cmd npm
  if [ ! -d "$ROOT/apps/web/node_modules" ]; then
    echo "Installing frontend npm dependencies ..."
    npm ci --prefix "$ROOT/apps/web" --ignore-scripts --no-fund
  fi
  if [ ! -f "$ROOT/apps/web/dist/index.html" ] || [ "$REBUILD" = "--rebuild" ]; then
    echo "Building production frontend assets ..."
    npm run build --prefix "$ROOT/apps/web"
  fi
}

ensure_database() {
  mkdir -p "$STATE_DIR"
  chmod 700 "$STATE_DIR"

  if [ -n "${DATABASE_URL:-}" ] && [ -n "${MIGRATION_DATABASE_URL:-}" ]; then
    echo "Using caller-supplied DATABASE_URL and MIGRATION_DATABASE_URL ..."
    RESCUENET_DB_MODE=external "$ROOT/.venv/bin/python" "$ROOT/scripts/init_local_db.py"
    return
  fi

  require_cmd docker
  local containers db_dir env_file temp key value
  containers="$(docker ps -a --format '{{.Names}}')"
  db_dir="${XDG_STATE_HOME:-$HOME/.local/state}/rescuenet-local/$DB_CONTAINER"
  env_file="$db_dir/db.env"
  umask 077
  mkdir -p "$db_dir"
  chmod 700 "$db_dir"
  if [ ! -f "$env_file" ]; then
    if [ ! -f "$STATE_DIR/db.env" ] && grep -Fxq -- "$DB_CONTAINER" <<<"$containers"; then
      echo "Credentials for existing container '$DB_CONTAINER' not found on this machine. See docs/USER_GUIDE.md — Launcher recovery." >&2
      exit 1
    fi
    temp="$(mktemp "$db_dir/.db.env.XXXXXX")"
    if [ -f "$STATE_DIR/db.env" ]; then
      cp "$STATE_DIR/db.env" "$temp"
    else
      python3 - <<'PY' >"$temp"
import secrets
for role in ("ADMIN", "MIGRATE", "RUNTIME"):
    print(f"RESCUENET_DB_{role}_PASSWORD={secrets.token_hex(24)}")
PY
    fi
    # Publish atomically without replacing another checkout's credentials.
    ln "$temp" "$env_file" || test -f "$env_file"
    rm -f "$temp"
  fi
  chmod 600 "$env_file"

  # Treat legacy assignments as data, never as shell commands.
  local RESCUENET_DB_ADMIN_PASSWORD="" RESCUENET_DB_MIGRATE_PASSWORD="" RESCUENET_DB_RUNTIME_PASSWORD=""
  while IFS='=' read -r key value || [ -n "$key" ]; do
    case "$key" in
      RESCUENET_DB_ADMIN_PASSWORD|RESCUENET_DB_MIGRATE_PASSWORD|RESCUENET_DB_RUNTIME_PASSWORD)
        printf -v "$key" '%s' "$value" ;;
    esac
  done < "$env_file"
  if [[ -z "$RESCUENET_DB_ADMIN_PASSWORD" || -z "$RESCUENET_DB_MIGRATE_PASSWORD" || -z "$RESCUENET_DB_RUNTIME_PASSWORD" ]]; then
    echo "Incomplete database credentials. See docs/USER_GUIDE.md — Launcher recovery." >&2
    exit 1
  fi

  local pg_image="postgres:16-alpine"
  if docker image inspect "postgres@sha256:f2f98726820d0342055351c6e9d36e705f5bfffb3dd53ff556325114b08afb6d" >/dev/null 2>&1; then
    pg_image="postgres@sha256:f2f98726820d0342055351c6e9d36e705f5bfffb3dd53ff556325114b08afb6d"
  fi

  if grep -Fxq -- "$DB_CONTAINER" <<<"$containers"; then
    if ! docker ps --format '{{.Names}}' | grep -Fxq -- "$DB_CONTAINER"; then
      echo "Starting existing PostgreSQL container '$DB_CONTAINER' ..."
      docker start "$DB_CONTAINER" >/dev/null
    fi
  else
    echo "Creating dedicated local PostgreSQL container '$DB_CONTAINER' on 127.0.0.1:${DB_PORT} ..."
    docker volume create "$DB_VOLUME" >/dev/null
    docker run -d \
      --name "$DB_CONTAINER" \
      -e POSTGRES_USER=postgres \
      -e "POSTGRES_PASSWORD=${RESCUENET_DB_ADMIN_PASSWORD}" \
      -e "POSTGRES_DB=${DB_NAME}" \
      -p "127.0.0.1:${DB_PORT}:5432" \
      -v "${DB_VOLUME}:/var/lib/postgresql/data" \
      "$pg_image" >/dev/null
  fi

  RESCUENET_DB_MODE=docker \
  RESCUENET_DB_HOST=127.0.0.1 \
  RESCUENET_DB_PORT="$DB_PORT" \
  RESCUENET_DB_NAME="$DB_NAME" \
  RESCUENET_DB_ADMIN_USER=postgres \
  RESCUENET_DB_ADMIN_PASSWORD="$RESCUENET_DB_ADMIN_PASSWORD" \
  RESCUENET_DB_MIGRATE_PASSWORD="$RESCUENET_DB_MIGRATE_PASSWORD" \
  RESCUENET_DB_RUNTIME_PASSWORD="$RESCUENET_DB_RUNTIME_PASSWORD" \
  "$ROOT/.venv/bin/python" "$ROOT/scripts/init_local_db.py"

  DATABASE_URL="$(PORT_ARG="$DB_PORT" PW_ARG="$RESCUENET_DB_RUNTIME_PASSWORD" DB_ARG="$DB_NAME" "$ROOT/.venv/bin/python" -c "from psycopg.conninfo import make_conninfo; import os; print(make_conninfo(host='127.0.0.1', port=int(os.environ['PORT_ARG']), user='rescuenet_runtime', password=os.environ['PW_ARG'], dbname=os.environ['DB_ARG'], connect_timeout=3))")"
  export DATABASE_URL
}

start_server() {
  if is_running; then
    echo "RescueNet is already running at $BASE_URL (PID $(cat "$PID_FILE"))."
    return
  fi

  ensure_venv
  ensure_frontend
  ensure_database

  mkdir -p "$STATE_DIR"
  echo "Starting RescueNet combined server on $BASE_URL ..."
  NO_PROXY=127.0.0.1,localhost \
  no_proxy=127.0.0.1,localhost \
  RESCUENET_HOST=127.0.0.1 \
  RESCUENET_PORT="$PORT" \
  DATABASE_URL="$DATABASE_URL" \
  ALLOWED_ORIGINS="$BASE_URL" \
  COOKIE_SECURE=false \
  FLASK_DEBUG=0 \
  FLASK_SKIP_DOTENV=1 \
  nohup "$ROOT/.venv/bin/python" "$ROOT/scripts/serve_local.py" >"$LOG_FILE" 2>&1 &
  local pid=$!
  echo "$pid" >"$PID_FILE"

  for _ in $(seq 1 40); do
    if ! kill -0 "$pid" 2>/dev/null; then
      echo "Error: RescueNet server exited unexpectedly. Recent log:" >&2
      tail -n 30 "$LOG_FILE" >&2 || true
      rm -f "$PID_FILE"
      exit 1
    fi
    if NO_PROXY=127.0.0.1,localhost no_proxy=127.0.0.1,localhost "$ROOT/.venv/bin/python" -c "
import sys, urllib.request
for path in ('/api/v1/health', '/api/v1/ready'):
    with urllib.request.urlopen('${BASE_URL}' + path, timeout=2) as r:
        if r.status != 200:
            sys.exit(1)
" >/dev/null 2>&1; then
      echo ""
      echo "RescueNet is running and database-ready."
      echo "  Website:   $BASE_URL"
      echo "  Health:    $BASE_URL/api/v1/health"
      echo "  Readiness: $BASE_URL/api/v1/ready"
      echo "  Stop:      ./scripts/run_local.sh stop"
      echo "  Restart:   ./scripts/run_local.sh restart"
      return
    fi
    sleep 0.5
  done

  echo "Error: RescueNet did not pass health/readiness within 20s. Recent log:" >&2
  tail -n 30 "$LOG_FILE" >&2 || true
  exit 1
}

case "$ACTION" in
  start)
    start_server
    ;;
  stop)
    stop_server
    ;;
  restart)
    stop_server
    start_server
    ;;
  status)
    if is_running; then
      echo "Running (PID $(cat "$PID_FILE")) at $BASE_URL"
      NO_PROXY=127.0.0.1,localhost no_proxy=127.0.0.1,localhost python3 -c "
import urllib.request
for path in ('/api/v1/health', '/api/v1/ready'):
    with urllib.request.urlopen('${BASE_URL}' + path, timeout=3) as r:
        print(path, r.status, r.read().decode().strip())
"
    else
      echo "Stopped"
      exit 1
    fi
    ;;
  *)
    echo "Usage: $0 {start|stop|restart|status} [--rebuild]" >&2
    exit 2
    ;;
esac
