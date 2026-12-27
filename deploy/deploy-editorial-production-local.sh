#!/usr/bin/env bash
set -euo pipefail

# Production deploy for the Design System + Prospector stack hosted on WSL2.
# Images are built locally or pulled by immutable release tag, then promoted
# after idempotent migrations. An enabled executor is supervised by systemd.

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
COMPOSE_FILE="${ROTA_EDITORIAL_COMPOSE_FILE:-$ROOT_DIR/docker/docker-compose.production.yml}"
COMPOSE_OVERRIDE_FILE="${ROTA_EDITORIAL_COMPOSE_OVERRIDE_FILE:-$ROOT_DIR/docker/docker-compose.editorial-shared.yml}"
ENV_FILE="${ROTA_EDITORIAL_ENV_FILE:-$ROOT_DIR/docker/.env.phase7.local}"
PROJECT_NAME="${ROTA_EDITORIAL_PROJECT_NAME:-rota-editorial-fase7}"
EXECUTOR_UNIT="rota-editorial-executor.service"
EXECUTOR_SYSTEMD_FILE="/etc/systemd/system/$EXECUTOR_UNIT"
EXECUTOR_ENV_FILE="/etc/rota-editorial/editorial-executor.env"
TAG="${1:-}"

fail() {
  printf 'FAIL: %s\n' "$*" >&2
  exit 1
}

[[ "$TAG" =~ ^[0-9a-fA-F]{7,40}$ ]] || fail "use the immutable Git SHA tag (7-40 hexadecimal characters)"
command -v docker >/dev/null 2>&1 || fail "docker is not installed"
command -v curl >/dev/null 2>&1 || fail "curl is not installed"
[[ -f "$COMPOSE_FILE" ]] || fail "compose file not found: $COMPOSE_FILE"
if [[ -n "$COMPOSE_OVERRIDE_FILE" ]]; then
  [[ -f "$COMPOSE_OVERRIDE_FILE" ]] || fail "compose override file not found: $COMPOSE_OVERRIDE_FILE"
fi
[[ -f "$ENV_FILE" ]] || fail "production env file not found: $ENV_FILE"

cd "$ROOT_DIR"
export IMAGE_TAG="$TAG"
export RELEASE_ID="${RELEASE_ID:-$TAG}"
COMPOSE=(docker compose --project-name "$PROJECT_NAME" --env-file "$ENV_FILE" -f "$COMPOSE_FILE")
if [[ -n "$COMPOSE_OVERRIDE_FILE" ]]; then
  COMPOSE+=(-f "$COMPOSE_OVERRIDE_FILE")
fi
EXECUTOR_REQUESTED="${EDITORIAL_EXECUTOR_ENABLED:-false}"
EXECUTOR_PREVIOUSLY_ENABLED=false
if sudo -n systemctl is-enabled --quiet "$EXECUTOR_UNIT" 2>/dev/null; then
  EXECUTOR_PREVIOUSLY_ENABLED=true
fi
EXECUTOR_MANAGED=false
if [[ "$EXECUTOR_REQUESTED" == "true" || "$EXECUTOR_PREVIOUSLY_ENABLED" == "true" ]]; then
  EXECUTOR_MANAGED=true
fi

echo "=== Editorial production deploy: $TAG ==="
echo "--- Validating Compose configuration and shared-database alignment ---"
"${COMPOSE[@]}" config --quiet
VALIDATE_COMPOSE=("${COMPOSE[@]}")
VALIDATE_FLAGS=()
if [ "${EXECUTOR_MANAGED}" = "true" ]; then
  VALIDATE_COMPOSE+=(--profile editorial-runtime)
  VALIDATE_FLAGS+=(--require-executor)
fi
"${VALIDATE_COMPOSE[@]}" config --format json | node "$ROOT_DIR/scripts/check-compose-runtime.mjs" --validate-rendered "${VALIDATE_FLAGS[@]}"

if [[ "${ROTA_EDITORIAL_SKIP_IMAGE_PULL:-false}" == "true" ]]; then
  echo "--- Using locally built immutable images ---"
  for image in \
    "ghcr.io/leoalvespak-alt/prospector-platform-migrations:$TAG" \
    "ghcr.io/leoalvespak-alt/prospector-platform-web:$TAG" \
    "ghcr.io/leoalvespak-alt/rota-design-api:$TAG" \
    "ghcr.io/leoalvespak-alt/rota-design-motion:$TAG" \
    "ghcr.io/leoalvespak-alt/rota-design-web:$TAG"; do
    docker image inspect "$image" >/dev/null 2>&1 || fail "required local image is missing: $image"
  done
  if [[ "$EXECUTOR_MANAGED" == "true" ]]; then
    docker image inspect "ghcr.io/leoalvespak-alt/rota-editorial-executor:$TAG" >/dev/null 2>&1 || fail "required local executor image is missing: ghcr.io/leoalvespak-alt/rota-editorial-executor:$TAG"
  fi
else
  echo "--- Pulling immutable images from GHCR ---"
  "${COMPOSE[@]}" pull
  if [[ "$EXECUTOR_MANAGED" == "true" ]]; then
    docker pull "ghcr.io/leoalvespak-alt/rota-editorial-executor:$TAG"
  fi
fi

PREVIOUS_TAG=""
PREVIOUS_EXECUTOR_ACTIVE=false
PROMOTION_STARTED=false
EXECUTOR_ENV_CHANGED=false
BACKUP_ENV="$(mktemp)"
chmod 0600 "$BACKUP_ENV"
if sudo -n test -f "$EXECUTOR_ENV_FILE"; then
  sudo -n cat "$EXECUTOR_ENV_FILE" > "$BACKUP_ENV"
fi
if sudo -n systemctl is-active --quiet "$EXECUTOR_UNIT" 2>/dev/null; then
  PREVIOUS_EXECUTOR_ACTIVE=true
fi
previous_container="$("${COMPOSE[@]}" ps -q prospector-web | head -n 1)"
if [[ -n "$previous_container" ]]; then
  previous_image="$(docker inspect --format '{{.Config.Image}}' "$previous_container")"
  candidate="${previous_image##*:}"
  if [[ "$candidate" =~ ^[0-9a-fA-F]{7,40}$ ]]; then PREVIOUS_TAG="$candidate"; fi
fi

recover_on_failure() {
  local rc=$?
  trap - EXIT
  set +e
  if (( rc != 0 )); then
    echo "Deploy failed; attempting recovery of the previous release." >&2
    if [[ "$PROMOTION_STARTED" == "true" ]]; then
      if [[ -n "$PREVIOUS_TAG" ]]; then
        IMAGE_TAG="$PREVIOUS_TAG" RELEASE_ID="$PREVIOUS_TAG" "${COMPOSE[@]}" up -d --no-build --no-deps prospector-web design-api design-web editorial-caddy ||
          echo "Previous stack could not be restored; operator action required." >&2
        if docker image inspect "ghcr.io/leoalvespak-alt/rota-design-motion:$PREVIOUS_TAG" >/dev/null 2>&1; then
          IMAGE_TAG="$PREVIOUS_TAG" "${COMPOSE[@]}" up -d --no-build --no-deps design-motion-preview design-motion-worker ||
            echo "Previous Motion services could not be restored." >&2
        else
          "${COMPOSE[@]}" stop design-motion-preview design-motion-worker ||
            echo "Motion services could not be stopped." >&2
        fi
      else
        echo "Previous immutable tag unavailable; stack recovery requires operator action." >&2
      fi
    fi
    if [[ "$EXECUTOR_ENV_CHANGED" == "true" ]]; then
      if [[ -s "$BACKUP_ENV" ]]; then
        sudo -n install -m 0644 "$BACKUP_ENV" "$EXECUTOR_ENV_FILE" ||
          echo "Executor environment recovery failed." >&2
      else
        echo "Previous executor environment unavailable; inspect systemd configuration." >&2
      fi
    fi
    if [[ "$PREVIOUS_EXECUTOR_ACTIVE" == "true" ]]; then
      sudo -n systemctl restart "$EXECUTOR_UNIT" || echo "Previous executor could not be restarted." >&2
    fi
  fi
  rm -f -- "$BACKUP_ENV"
  exit "$rc"
}
trap recover_on_failure EXIT

if [[ "$EXECUTOR_MANAGED" == "true" && "$PREVIOUS_EXECUTOR_ACTIVE" == "true" ]]; then
  echo "--- Stopping the systemd executor before migrations ---"
  sudo -n systemctl stop "$EXECUTOR_UNIT"
fi

echo "--- Running Prospector migrations ---"
"${COMPOSE[@]}" run --rm --no-deps prospector-migrate

echo "--- Running Design System migrations ---"
"${COMPOSE[@]}" run --rm --no-deps design-migrate

echo "--- Promoting the production stack ---"
PROMOTION_STARTED=true
"${COMPOSE[@]}" up -d --no-build --no-deps prospector-web design-api design-web design-motion-preview design-motion-worker editorial-caddy

# O Compose não recarrega automaticamente um Caddyfile montado por bind.
expected_caddy_hash="$(sha256sum "$ROOT_DIR/docker/Caddyfile.phase7" | cut -d' ' -f1)"
mounted_caddy_hash="$("${COMPOSE[@]}" exec -T editorial-caddy sha256sum /etc/caddy/Caddyfile | cut -d' ' -f1)"
if [[ "$expected_caddy_hash" != "$mounted_caddy_hash" ]]; then
  "${COMPOSE[@]}" up -d --no-build --no-deps --force-recreate editorial-caddy
fi
"${COMPOSE[@]}" exec -T editorial-caddy caddy reload --config /etc/caddy/Caddyfile --adapter caddyfile

wait_for_health() {
  local url="$1"
  local code
  for ((i = 1; i <= 30; i += 1)); do
    code="$(curl --silent --output /dev/null --write-out '%{http_code}' --max-time 5 "$url" || true)"
    if [[ "$code" == "200" ]]; then
      echo "Health OK: $url"
      return 0
    fi
    sleep 3
  done
  echo "Health failed: $url (last HTTP ${code:-000})" >&2
  return 1
}

wait_for_health "http://127.0.0.1:8080/prospector/api/health/live"
wait_for_health "http://127.0.0.1:8080/api/health"

# Disponibilidade não basta: o deploy só é aceito com prontidão verde nos dois
# produtos (database, role, schemas, migration esperada e tabelas canônicas).
wait_for_health "http://127.0.0.1:8080/prospector/api/health/ready"
wait_for_health "http://127.0.0.1:8080/api/ready"

if [[ "$EXECUTOR_MANAGED" == "true" ]]; then
  echo "--- Installing and starting the systemd editorial executor ---"
  sudo -n install -d -m 0755 /etc/rota-editorial
  for setting in "$ROOT_DIR" "$ENV_FILE" "$COMPOSE_FILE" "$COMPOSE_OVERRIDE_FILE" "$PROJECT_NAME"; do
    [[ "$setting" != *$'\n'* && "$setting" != *$'\r'* && "$setting" != *'"'* && "$setting" != *'\\'* ]] || fail "unsupported character in executor path or project name"
  done
  printf 'IMAGE_TAG=%s\nROTA_EDITORIAL_ROOT="%s"\nROTA_EDITORIAL_ENV_FILE="%s"\nROTA_EDITORIAL_COMPOSE_FILE="%s"\nROTA_EDITORIAL_COMPOSE_OVERRIDE_FILE="%s"\nROTA_EDITORIAL_PROJECT_NAME="%s"\n' \
    "$TAG" "$ROOT_DIR" "$ENV_FILE" "$COMPOSE_FILE" "$COMPOSE_OVERRIDE_FILE" "$PROJECT_NAME" | sudo -n tee "$EXECUTOR_ENV_FILE.tmp" >/dev/null
  sudo -n chmod 0644 "$EXECUTOR_ENV_FILE.tmp"
  sudo -n mv "$EXECUTOR_ENV_FILE.tmp" "$EXECUTOR_ENV_FILE"
  EXECUTOR_ENV_CHANGED=true
  sudo -n install -m 0644 "$ROOT_DIR/deploy/systemd/rota-editorial-executor.service" "$EXECUTOR_SYSTEMD_FILE"
  sudo -n systemctl daemon-reload
  sudo -n systemctl enable --now "$EXECUTOR_UNIT"
  sudo -n systemctl is-active --quiet "$EXECUTOR_UNIT" || fail "systemd editorial executor is not active"
fi

echo "--- Running containers ---"
"${COMPOSE[@]}" ps
echo "=== Editorial production deploy complete: $TAG ==="
