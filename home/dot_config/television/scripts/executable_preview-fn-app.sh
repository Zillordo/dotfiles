#!/usr/bin/env bash
APP_NAME="$1"
REPO_ROOT="$PWD"

APP_DIR=$(find "$REPO_ROOT/provider-bw/apps" "$REPO_ROOT/provider-fx/apps" \
  -maxdepth 1 -type d -name "$APP_NAME" 2>/dev/null | head -1)

if [[ -z "$APP_DIR" ]]; then
  echo "App not found: $APP_NAME"
  exit 1
fi

SETTINGS=$(find "$APP_DIR/local_settings" -name "local.settings_*.json" | head -1)
grep -E '"COSMOS_DB_DATABASE"|"LocalHttpPort"|"FUNCTIONS_WORKER_RUNTIME"' "$SETTINGS"
