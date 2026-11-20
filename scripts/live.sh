#!/usr/bin/env bash
# Keeps SwiftHisab online: database, API, a Cloudflare quick tunnel to the API, and the Cloudflare
# Pages site whose /v1 proxy points at that tunnel. When the tunnel gets a new URL (every restart),
# the Pages secret is updated and the site redeployed automatically.
#
#   scripts/live.sh install     start now and at every login (launchd), restart on crash
#   scripts/live.sh uninstall   stop and remove the login service
#   scripts/live.sh status      what is up, and the current tunnel URL
#   scripts/live.sh logs        follow the log
#   scripts/live.sh deploy      rebuild the frontend and redeploy it now
#   scripts/live.sh run         the supervisor itself (launchd runs this; you rarely need to)
#
# Needs: docker, cloudflared (brew install cloudflared), and `npx wrangler login` done once.
# The Mac must stay awake and online: this is a free, quick tunnel (URL changes on restart).
set -uo pipefail

REPO="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
WEB="$REPO/src/frontend"
STATE="$HOME/.swifthisab-live"
LOG="$STATE/live.log"
URL_FILE="$STATE/tunnel-url"
PROJECT="${PAGES_PROJECT:-swifthisab}"
PORT="${API_PORT:-3000}"
LABEL="com.swifthisab.live"
PLIST="$HOME/Library/LaunchAgents/$LABEL.plist"
mkdir -p "$STATE"

log() { printf '%s  %s\n' "$(date '+%F %T')" "$*" >> "$LOG"; }
api_up() { curl -s -m 4 -o /dev/null "http://localhost:$PORT/v1/me"; }   # any HTTP answer counts
tunnel_ok() { local c; c=$(curl -s -m 10 -o /dev/null -w '%{http_code}' "$1/v1/me"); [[ "$c" != 000 && "$c" != 5* ]]; }

deploy_site() { # $1 = API origin
  log "deploying site -> API_ORIGIN $1"
  ( cd "$WEB" || exit 1
    [[ -d dist ]] || npm run build >> "$LOG" 2>&1 || exit 1
    printf '%s' "$1" | npx -y wrangler pages secret put API_ORIGIN --project-name "$PROJECT" >> "$LOG" 2>&1 &&
      npx -y wrangler pages deploy dist --project-name "$PROJECT" --branch main --commit-dirty=true >> "$LOG" 2>&1 )
}

run() {
  cd "$REPO" || exit 1
  caffeinate -i -w $$ &                       # no idle sleep while this runs
  local api_pid="" cf_pid="" cf_log="$STATE/cloudflared.log"
  trap 'log "stopping"; [[ -n "$cf_pid" ]] && kill "$cf_pid" 2>/dev/null; [[ -n "$api_pid" ]] && kill "$api_pid" 2>/dev/null; exit 0' TERM INT
  log "supervisor started"
  while true; do
    # 1. database
    if ! docker exec pos-postgres pg_isready -q 2>/dev/null; then
      log "starting database"; docker compose -f "$REPO/docker-compose.yml" up -d postgres >> "$LOG" 2>&1
    fi
    # 2. API (reuse one that is already listening, e.g. `npm run dev`)
    if ! api_up; then
      log "starting API on :$PORT"
      ( cd "$REPO/src/backend" && exec node --env-file=.env server.ts >> "$STATE/api.log" 2>&1 ) &
      api_pid=$!; sleep 4
    fi
    # 3. tunnel
    if [[ -z "$cf_pid" ]] || ! kill -0 "$cf_pid" 2>/dev/null; then
      : > "$cf_log"
      cloudflared tunnel --url "http://localhost:$PORT" --no-autoupdate >> "$cf_log" 2>&1 &
      cf_pid=$!
      local url="" i
      for i in $(seq 1 30); do url=$(grep -o 'https://[a-z0-9-]*\.trycloudflare\.com' "$cf_log" | head -1); [[ -n "$url" ]] && break; sleep 1; done
      if [[ -z "$url" ]]; then log "tunnel gave no URL, retrying"; kill "$cf_pid" 2>/dev/null; cf_pid=""; sleep 15; continue; fi
      for i in $(seq 1 20); do tunnel_ok "$url" && break; sleep 2; done
      log "tunnel up: $url"
      if [[ "$url" != "$(cat "$URL_FILE" 2>/dev/null)" ]]; then
        if deploy_site "$url"; then echo "$url" > "$URL_FILE"; log "site now points at $url"; else log "DEPLOY FAILED, will retry"; kill "$cf_pid" 2>/dev/null; cf_pid=""; sleep 30; continue; fi
      fi
    fi
    # 4. health: three failed checks in a row restart the tunnel
    local fails=0 cur; cur=$(cat "$URL_FILE" 2>/dev/null)
    while kill -0 "$cf_pid" 2>/dev/null; do
      sleep 30
      if api_up && tunnel_ok "$cur"; then fails=0; else fails=$((fails + 1)); log "health check failed ($fails/3)"; fi
      (( fails >= 3 )) && { log "restarting tunnel"; kill "$cf_pid" 2>/dev/null; break; }
      api_up || break                          # API died: loop back and start it
    done
    cf_pid=""; sleep 3
  done
}

case "${1:-status}" in
  run) run ;;
  deploy)
    ( cd "$REPO" && npm run build -w @pos/frontend ) || exit 1
    u="$(cat "$URL_FILE" 2>/dev/null)"; [[ -n "$u" ]] || { echo "no tunnel URL yet; run install first"; exit 1; }
    deploy_site "$u" && echo "deployed -> https://$PROJECT.pages.dev" ;;
  install)
    command -v cloudflared >/dev/null || { echo "install cloudflared first: brew install cloudflared"; exit 1; }
    ( cd "$WEB" && npx -y wrangler whoami 2>&1 | grep -q "logged in" ) || { echo "run once: cd src/frontend && npx wrangler login"; exit 1; }
    pkill -f "cloudflared tunnel --url" 2>/dev/null
    mkdir -p "$HOME/Library/LaunchAgents"
    cat > "$PLIST" <<EOF
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>Label</key><string>$LABEL</string>
  <key>ProgramArguments</key><array><string>/bin/bash</string><string>$REPO/scripts/live.sh</string><string>run</string></array>
  <key>EnvironmentVariables</key><dict><key>PATH</key><string>$PATH</string><key>HOME</key><string>$HOME</string></dict>
  <key>WorkingDirectory</key><string>$REPO</string>
  <key>RunAtLoad</key><true/><key>KeepAlive</key><true/>
  <key>StandardOutPath</key><string>$STATE/launchd.out</string><key>StandardErrorPath</key><string>$STATE/launchd.err</string>
</dict></plist>
EOF
    launchctl bootout "gui/$(id -u)/$LABEL" 2>/dev/null
    launchctl bootstrap "gui/$(id -u)" "$PLIST" && echo "installed. Watch it: scripts/live.sh logs   |   scripts/live.sh status" ;;
  uninstall)
    launchctl bootout "gui/$(id -u)/$LABEL" 2>/dev/null; rm -f "$PLIST"; pkill -f "cloudflared tunnel --url" 2>/dev/null; echo "stopped and removed" ;;
  logs) tail -n 40 -f "$LOG" ;;
  status)
    launchctl print "gui/$(id -u)/$LABEL" >/dev/null 2>&1 && echo "service:  installed" || echo "service:  NOT installed"
    docker exec pos-postgres pg_isready -q 2>/dev/null && echo "database: up" || echo "database: DOWN"
    api_up && echo "api:      up (:$PORT)" || echo "api:      DOWN"
    u="$(cat "$URL_FILE" 2>/dev/null)"
    if [[ -n "$u" ]] && tunnel_ok "$u"; then echo "tunnel:   up  $u"; else echo "tunnel:   DOWN  ${u:-}"; fi
    c=$(curl -s -m 10 -o /dev/null -w '%{http_code}' "https://$PROJECT.pages.dev/v1/me"); echo "site:     https://$PROJECT.pages.dev  (API via proxy: HTTP $c)" ;;
  *) sed -n '2,13p' "$0" ;;
esac
