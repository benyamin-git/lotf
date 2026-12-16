#!/usr/bin/env bash
# Start an isolated local Worker + Vite stack for Playwright E2E runs.
set -euo pipefail
cd "$(dirname "$0")/.."

STATE_DIR=".wrangler/e2e-state"
rm -rf "$STATE_DIR"

npx wrangler d1 migrations apply lotf-db --local --persist-to "$STATE_DIR" > /tmp/lotf-e2e-migrate.log 2>&1

npx wrangler dev --port 7415 --ip 127.0.0.1 --persist-to "$STATE_DIR" \
  --var GROUP_CODE:e2e-group-code > /tmp/lotf-e2e-worker.log 2>&1 &
WORKER_PID=$!

npm run dev -- --host 127.0.0.1 --port 7414 --strictPort > /tmp/lotf-e2e-vite.log 2>&1 &
VITE_PID=$!

cleanup() {
  kill "$WORKER_PID" "$VITE_PID" 2>/dev/null || true
}
trap cleanup EXIT INT TERM

for _ in $(seq 1 80); do
  if curl -fsS http://127.0.0.1:7415/api/health >/dev/null 2>&1 &&
    curl -fsS http://127.0.0.1:7414/ >/dev/null 2>&1; then
    break
  fi
  sleep 0.5
done

if ! curl -fsS http://127.0.0.1:7415/api/health >/dev/null 2>&1 ||
  ! curl -fsS http://127.0.0.1:7414/ >/dev/null 2>&1; then
  echo "e2e servers did not start" >&2
  tail -20 /tmp/lotf-e2e-worker.log >&2 || true
  tail -20 /tmp/lotf-e2e-vite.log >&2 || true
  exit 1
fi

# Stay alive until Playwright terminates the webServer process.
while kill -0 "$WORKER_PID" 2>/dev/null && kill -0 "$VITE_PID" 2>/dev/null; do
  sleep 1
done
