#!/usr/bin/env bash
# Keeps the site reachable while the API runs on this Mac: runs a free Cloudflare quick tunnel to the API, writes its (ever
# changing) address into Cloudflare KV, and restarts the tunnel and updates KV if it dies or stops answering. The Pages
# function reads that key, so no redeploy is needed. Also keeps the Mac awake while it runs.
#
#   scripts/tunnel.sh start    run in the background          scripts/tunnel.sh stop    stop it
#   scripts/tunnel.sh status   what is up                     scripts/tunnel.sh logs    follow the log
#
# Needs: cloudflared (brew install cloudflared) and `npx wrangler login` done once. The API itself (npm run dev) and Docker
# must already be running. Stays up only while the Mac is on and logged in.
set -uo pipefail
REPO="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
WEB="$REPO/src/frontend"
STATE="$HOME/.swifthisab-tunnel"; LOG="$STATE/tunnel.log"; PIDF="$STATE/pid"; URLF="$STATE/url"
PORT="${API_PORT:-3000}"
NS="$(grep -E '^id *=' "$WEB/wrangler.toml" | head -1 | sed -E 's/.*"([^"]+)".*/\1/')"
mkdir -p "$STATE"
log() { printf '%s  %s\n' "$(date '+%F %T')" "$*" >> "$LOG"; }
alive() { local c; c=$(curl -s -m 10 -o /dev/null -w '%{http_code}' "$1/v1/me"); [[ "$c" != 000 && "$c" != 5* ]]; }
publish() { ( cd "$WEB" && npx -y wrangler kv key put --namespace-id "$NS" api_origin "$1" --remote >> "$LOG" 2>&1 ); }

run() {
  caffeinate -i -s -m -w $$ &     # no idle, system or disk sleep while this runs (on power; a closed lid on battery still sleeps)
  local cf="" cflog="$STATE/cloudflared.log"
  echo $$ > "$PIDF"
  trap 'log "stopping"; [[ -n "$cf" ]] && kill "$cf" 2>/dev/null; [[ "$(cat "$PIDF" 2>/dev/null)" == "$$" ]] && rm -f "$PIDF"; exit 0' TERM INT
  log "started (KV namespace $NS)"
  while true; do
    if ! curl -s -m 4 -o /dev/null "http://localhost:$PORT/v1/me"; then log "API not answering on :$PORT, waiting"; sleep 10; continue; fi
    : > "$cflog"; cloudflared tunnel --url "http://localhost:$PORT" --no-autoupdate >> "$cflog" 2>&1 & cf=$!
    local url="" i
    for i in $(seq 1 30); do url=$(grep -o 'https://[a-z0-9-]*\.trycloudflare\.com' "$cflog" | head -1); [[ -n "$url" ]] && break; sleep 1; done
    if [[ -z "$url" ]]; then log "no tunnel address yet, retrying"; kill "$cf" 2>/dev/null; sleep 15; continue; fi
    for i in $(seq 1 60); do alive "$url" && break; sleep 2; done   # a new quick tunnel can take a minute to resolve
    if alive "$url" && publish "$url"; then echo "$url" > "$URLF"; log "tunnel $url published to KV"; else log "could not publish $url, restarting"; kill "$cf" 2>/dev/null; sleep 15; continue; fi
    local fails=0
    while kill -0 "$cf" 2>/dev/null; do
      sleep 30
      if alive "$url"; then fails=0; else fails=$((fails + 1)); log "health check failed ($fails/3)"; fi
      (( fails >= 3 )) && { log "restarting tunnel"; kill "$cf" 2>/dev/null; break; }
    done
    sleep 3
  done
}

case "${1:-status}" in
  run) run ;;
  start)
    if [[ -f "$PIDF" ]] && kill -0 "$(cat "$PIDF")" 2>/dev/null; then echo "already running (pid $(cat "$PIDF"))"; exit 0; fi
    pkill -f "cloudflared tunnel --url" 2>/dev/null
    nohup "$0" run > /dev/null 2>&1 & disown; echo "started; watch: scripts/tunnel.sh logs" ;;
  stop) [[ -f "$PIDF" ]] && kill "$(cat "$PIDF")" 2>/dev/null; sleep 1; pkill -f "cloudflared tunnel --url" 2>/dev/null; echo stopped ;;
  logs) tail -n 30 -f "$LOG" ;;
  status)
    [[ -f "$PIDF" ]] && kill -0 "$(cat "$PIDF")" 2>/dev/null && echo "script:  running (pid $(cat "$PIDF"))" || echo "script:  NOT running"
    curl -s -m 4 -o /dev/null "http://localhost:$PORT/v1/me" && echo "api:     up" || echo "api:     DOWN"
    u="$(cat "$URLF" 2>/dev/null)"; [[ -n "$u" ]] && alive "$u" && echo "tunnel:  up  $u" || echo "tunnel:  DOWN ${u:-}"
    pgrep -q caffeinate && echo "awake:   caffeinate running" || echo "awake:   caffeinate NOT running"
    echo "site:    HTTP $(curl -s -m 10 -o /dev/null -w '%{http_code}' https://swifthisab.pages.dev/v1/me) via https://swifthisab.pages.dev" ;;
  *) sed -n '2,10p' "$0" ;;
esac
