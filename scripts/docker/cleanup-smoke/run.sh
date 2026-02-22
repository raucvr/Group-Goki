#!/usr/bin/env bash
set -euo pipefail

cd /repo

export GROUPGOKI_STATE_DIR="/tmp/groupgoki-test"
export GROUPGOKI_CONFIG_PATH="${GROUPGOKI_STATE_DIR}/groupgoki.json"

echo "==> Build"
pnpm build

echo "==> Seed state"
mkdir -p "${GROUPGOKI_STATE_DIR}/credentials"
mkdir -p "${GROUPGOKI_STATE_DIR}/agents/main/sessions"
echo '{}' >"${GROUPGOKI_CONFIG_PATH}"
echo 'creds' >"${GROUPGOKI_STATE_DIR}/credentials/marker.txt"
echo 'session' >"${GROUPGOKI_STATE_DIR}/agents/main/sessions/sessions.json"

echo "==> Reset (config+creds+sessions)"
pnpm groupgoki reset --scope config+creds+sessions --yes --non-interactive

test ! -f "${GROUPGOKI_CONFIG_PATH}"
test ! -d "${GROUPGOKI_STATE_DIR}/credentials"
test ! -d "${GROUPGOKI_STATE_DIR}/agents/main/sessions"

echo "==> Recreate minimal config"
mkdir -p "${GROUPGOKI_STATE_DIR}/credentials"
echo '{}' >"${GROUPGOKI_CONFIG_PATH}"

echo "==> Uninstall (state only)"
pnpm groupgoki uninstall --state --yes --non-interactive

test ! -d "${GROUPGOKI_STATE_DIR}"

echo "OK"
