#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
compose=docker/docker-compose.production.yml
# Valores descartáveis permitem conferir a sintaxe sem ler credenciais de produção.
while IFS= read -r name; do
  [[ -n "$name" ]] || continue
  printf -v "$name" '%s' 'validation-only'
  export "$name"
done < <(grep -oE '\$\{[A-Z_][A-Z0-9_]*:\?' "$compose" | sed -E 's/^\$\{//; s/:\?$//' | sort -u)
docker compose --env-file /dev/null -f "$compose" config --quiet
echo 'Compose validado com valores de teste. Nenhum serviço foi iniciado.'
