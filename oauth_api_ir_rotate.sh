#!/usr/bin/env bash
set -Eeuo pipefail

dry_run="${DRY_RUN:-true}"
log() {
  printf '[%s] %s\n' "$(date -u +%FT%TZ)" "$*"
}

require() {
  local name="$1"
  if [[ -z "${!name:-}" ]]; then
    echo "Missing required environment variable: $name" >&2
    exit 2
  fi
}

case "$dry_run" in
  true|TRUE|True|1)
    log "Dry-run mode; no credential changes will be made."
    if [[ -n "${OAUTH_CLIENT_ID:-}" ]]; then
      log "OAuth credential rotation planned for the configured client; no request sent."
    else
      log "OAuth credential rotation not configured; OAUTH_CLIENT_ID is unset."
    fi
    ;;
  false|FALSE|False|0)
    log "Execute mode; initiating credential rotation."
    require OAUTH_CLIENT_ID
    require OAUTH_ADMIN_TOKEN

    if [[ -z "${OAUTH_ROTATE_URL:-}" ]]; then
      echo "Missing required environment variable: OAUTH_ROTATE_URL" >&2
      echo "Set OAUTH_ROTATE_URL to the provider rotation endpoint." >&2
      exit 2
    fi

    curl --fail-with-body --silent --show-error \
      --request POST \
      --header "Authorization: Bearer ${OAUTH_ADMIN_TOKEN}" \
      --header "Content-Type: application/json" \
      --data "$(printf '{"client_id":"%s","reason":"incident-response"}' "$OAUTH_CLIENT_ID")" \
      "$OAUTH_ROTATE_URL"
    echo
    ;;
  *)
    echo "DRY_RUN must be true or false." >&2
    exit 2
    ;;
esac

log "OAuth/API credential rotation step completed."
