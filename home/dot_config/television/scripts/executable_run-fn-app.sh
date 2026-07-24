#!/usr/bin/env bash
set -euo pipefail

APP_NAME="${1:-}"

if [[ -z "$APP_NAME" ]]; then
  echo "Usage: run-fn-app <app-name>"
  echo "Example: run-fn-app bw-cashflow"
  exit 1
fi

REPO_ROOT="$PWD"

# Find the app directory under provider-*/apps/
APP_DIR=$(find "$REPO_ROOT/provider-bw/apps" "$REPO_ROOT/provider-fx/apps" -maxdepth 1 -type d -name "$APP_NAME" 2>/dev/null | head -1)

if [[ -z "$APP_DIR" ]]; then
  echo "Error: could not find app '$APP_NAME' under provider-bw/apps or provider-fx/apps"
  exit 1
fi

echo "Found app at: $APP_DIR"

# Copy local settings — prefer bwdev/fxdev based on provider, fall back to first match
if [[ "$APP_DIR" == */provider-bw/* ]]; then
  SETTINGS_SRC="$APP_DIR/local_settings/local.settings_bwdev.json"
elif [[ "$APP_DIR" == */provider-fx/* ]]; then
  SETTINGS_SRC="$APP_DIR/local_settings/local.settings_fxdev.json"
fi
if [[ -z "${SETTINGS_SRC:-}" || ! -f "$SETTINGS_SRC" ]]; then
  SETTINGS_SRC=$(find "$APP_DIR/local_settings" -name "local.settings_*.json" 2>/dev/null | head -1)
fi

if [[ -z "$SETTINGS_SRC" ]]; then
  echo "Error: no local settings file found in $APP_DIR/local_settings/"
  exit 1
fi

echo "Copying settings: $(basename "$SETTINGS_SRC") -> local.settings.json"
cp "$SETTINGS_SRC" "$APP_DIR/local.settings.json"

cleanup() {
  echo "Cleaning up..."
  kill "$WATCH_PID" 2>/dev/null || true
  rm -f "$APP_DIR/local.settings.json"
  echo "Removed local.settings.json"
}
trap cleanup EXIT INT TERM

cd "$APP_DIR"

WATCH_LOG="/tmp/fn-watch-${APP_NAME}.log"

# Run watch in background, wait for first successful build
echo "Starting build (npm run watch)... [tail $WATCH_LOG to follow]"
npm run watch >"$WATCH_LOG" 2>&1 &
WATCH_PID=$!

# Wait for the "Found 0 errors" message before starting func
for i in $(seq 1 30); do
  sleep 1
  if [[ -f dist/init.js ]]; then
    echo "Build ready."
    break
  fi
  if [[ $i -eq 30 ]]; then
    echo "Error: build did not produce dist/init.js after 30 seconds"
    exit 1
  fi
done

# Start func (foreground, so output is printed directly)
echo "Starting function app (npm run start)..."
npm run start
