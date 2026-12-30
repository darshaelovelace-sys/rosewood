#!/usr/bin/env bash
set -Eeuo pipefail

execute=false
if [[ "${1:-}" == "--execute" ]]; then
  execute=true
elif [[ $# -gt 0 ]]; then
  echo "Usage: $0 [--execute]" >&2
  exit 2
fi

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

if [[ "$execute" == false ]]; then
  log "Dry-run mode; no external changes will be made."
else
  log "Execute mode; containment requests will be sent."
fi

provider="${CDN_PROVIDER:-cloudflare}"
case "$provider" in
  cloudflare)
    if [[ "$execute" == true ]]; then
      require CDN_ZONE_ID
      require CDN_API_TOKEN
      log "Cloudflare purge for zone ${CDN_ZONE_ID}"
      curl --fail-with-body --silent --show-error \
        --request POST \
        --header "Authorization: Bearer ${CDN_API_TOKEN}" \
        --header "Content-Type: application/json" \
        --data '{"purge_everything":true}' \
        "https://api.cloudflare.com/client/v4/zones/${CDN_ZONE_ID}/purge_cache"
      echo
    elif [[ -n "${CDN_ZONE_ID:-}" ]]; then
      log "Cloudflare purge planned for zone ${CDN_ZONE_ID}; no request sent."
    else
      log "Cloudflare purge not configured; CDN_ZONE_ID is unset."
    fi
    ;;
  *)
    log "No CDN purge adapter configured for provider: ${provider}"
    ;;
esac

if [[ -n "${EDGE_KEYS_FILE:-}" && -f "$EDGE_KEYS_FILE" ]]; then
  log "Edge key file: $EDGE_KEYS_FILE"
  while IFS= read -r key_id || [[ -n "$key_id" ]]; do
    key_id="${key_id#"${key_id%%[![:space:]]*}"}"
    key_id="${key_id%"${key_id##*[![:space:]]}"}"
    [[ -z "$key_id" || "$key_id" == \#* ]] && continue
    log "Contain edge key: $key_id"
  done < "$EDGE_KEYS_FILE"
fi

if [[ -n "${WEBHOOK_API_BASE:-}" ]]; then
  if [[ "$execute" == true ]]; then
    require WEBHOOK_API_TOKEN
    log "Webhook revocation endpoint: ${WEBHOOK_API_BASE%/}/revoke"
    curl --fail-with-body --silent --show-error \
      --request POST \
      --header "Authorization: Bearer ${WEBHOOK_API_TOKEN}" \
      --header "Content-Type: application/json" \
      --data '{"reason":"incident-response","revoke_all":true}' \
      "${WEBHOOK_API_BASE%/}/revoke"
    echo
  else
    log "Webhook revocation planned for ${WEBHOOK_API_BASE%/}/revoke; no request sent."
  fi
elif [[ "$execute" == false ]]; then
  log "Webhook revocation not configured; WEBHOOK_API_BASE is unset."
fi

log "Edge lockdown step completed."
