#!/usr/bin/env bash
# Sprint-5 MUST-HAVE smoke test:
# HelloWorld.pdf -> MinIO -> OCR -> RabbitMQ -> GenAI (Gemini) -> REST API -> PostgreSQL.
#
# Requires a real Gemini API key and the shared service token:
#   GEMINI_API_KEY=... SUMMARY_SERVICE_TOKEN=... docker compose up -d
# The script never prints those values.
set -uo pipefail

cd "$(dirname "$0")/.."

API_URL="${API_URL:-http://localhost/api}"
KEYCLOAK_URL="${KEYCLOAK_URL:-http://localhost:8180}"
TOKEN_URL="$KEYCLOAK_URL/realms/dms/protocol/openid-connect/token"
PDF="${PDF:-http/HelloWorld.pdf}"
WAIT_SECONDS="${WAIT_SECONDS:-180}"
COMPOSE_PROJECT="${COMPOSE_PROJECT_NAME:-}"

PASS=0
FAIL=0
SKIP=0

ok() {
  printf '  ok    %s\n' "$1"
  PASS=$((PASS + 1))
}

bad() {
  printf '  FAIL  %s\n' "$1"
  FAIL=$((FAIL + 1))
}

skip() {
  printf '  skip  %s\n' "$1"
  SKIP=$((SKIP + 1))
}

summary() {
  echo
  echo "$PASS passed, $FAIL failed, $SKIP skipped"
  if [ "$FAIL" -gt 0 ]; then
    exit 1
  fi
}

compose() {
  if [ -n "$COMPOSE_PROJECT" ]; then
    COMPOSE_PROJECT_NAME="$COMPOSE_PROJECT" docker compose "$@"
  else
    docker compose "$@"
  fi
}

echo "Sprint-5 end-to-end check"
echo

# --- Configuration preflight ------------------------------------------------
# Values are read from the running containers, never echoed.
API_TOKEN_CONFIGURED="$(compose exec -T api printenv SummaryService__Token 2>/dev/null | tr -d '\r\n')"
GENAI_KEY_CONFIGURED="$(compose exec -T genai-worker printenv GenAi__ApiKey 2>/dev/null | tr -d '\r\n')"

if [ -z "$GENAI_KEY_CONFIGURED" ]; then
  bad "GenAi__ApiKey is empty in genai-worker (set GEMINI_API_KEY in .env, then docker compose up -d)"
fi
if [ -z "$API_TOKEN_CONFIGURED" ]; then
  bad "SummaryService__Token is empty in api (set SUMMARY_SERVICE_TOKEN in .env, then docker compose up -d)"
fi
if [ -n "$GENAI_KEY_CONFIGURED" ] && [ -n "$API_TOKEN_CONFIGURED" ]; then
  ok "GenAI API key and summary service token are configured"
fi
GENAI_SERVICE_TOKEN="$(compose exec -T genai-worker printenv GenAi__ServiceToken 2>/dev/null | tr -d '\r\n')"
if [ -n "$API_TOKEN_CONFIGURED" ] && [ "$GENAI_SERVICE_TOKEN" != "$API_TOKEN_CONFIGURED" ]; then
  bad "GenAi__ServiceToken does not match SummaryService__Token; summaries cannot be persisted"
fi

if [ ! -f "$PDF" ]; then
  bad "Test PDF not found: $PDF"
  summary
fi
ok "Test PDF found ($PDF)"

# --- Containers -------------------------------------------------------------
running="$(compose ps --status running --services 2>/dev/null)"
for service in postgres minio rabbitmq elasticsearch api ocr-worker indexing-worker genai-worker frontend keycloak; do
  if printf '%s\n' "$running" | grep -qx "$service"; then
    ok "$service is running"
  else
    bad "$service is not running"
  fi
done

# --- Authentication ---------------------------------------------------------
TOKEN=""
for ((attempt = 0; attempt < 60; attempt += 3)); do
  TOKEN="$(curl -s --max-time 15 \
    --request POST \
    --data-urlencode "grant_type=password" \
    --data-urlencode "client_id=frontend" \
    --data-urlencode "username=alice" \
    --data-urlencode "password=password" \
    "$TOKEN_URL" 2>/dev/null | sed -n 's/.*"access_token":"\([^"]*\)".*/\1/p')"
  if [ -n "$TOKEN" ] && curl -fs --max-time 5 "$API_URL/health" >/dev/null 2>&1; then
    break
  fi
  TOKEN=""
  sleep 3
done

if [ -z "$TOKEN" ]; then
  bad "could not obtain a Keycloak access token"
  summary
fi
ok "obtained access token"

# --- Upload -----------------------------------------------------------------
response="$(curl -s --max-time 120 --fail-with-body \
  --request POST \
  --header "Authorization: Bearer $TOKEN" \
  --form "file=@${PDF};type=application/pdf" \
  "$API_URL/documents" 2>/dev/null)"

DOCUMENT_ID="$(printf '%s' "$response" | sed -n 's/.*"id":"\([0-9a-f-]\{36\}\)".*/\1/p')"
if [ -z "$DOCUMENT_ID" ]; then
  bad "upload did not return a document id: $response"
  summary
fi
ok "uploaded $(basename "$PDF") as $DOCUMENT_ID"

# --- Wait for the AI summary through the REST API ---------------------------
waited=0
AI_SUMMARY=""
while [ "$waited" -lt "$WAIT_SECONDS" ]; do
  body="$(curl -s --max-time 15 --header "Authorization: Bearer $TOKEN" "$API_URL/documents/$DOCUMENT_ID" 2>/dev/null)"
  AI_SUMMARY="$(printf '%s' "$body" | sed -n 's/.*"aiSummary":"\([^"]*\)".*/\1/p')"
  if [ -n "$AI_SUMMARY" ]; then
    break
  fi
  sleep 3
  waited=$((waited + 3))
done

if [ -n "$AI_SUMMARY" ]; then
  ok "document API returned an AI summary (${#AI_SUMMARY} characters)"
else
  bad "no AI summary for $DOCUMENT_ID within ${WAIT_SECONDS}s"
  echo "        genai-worker state:"
  compose logs genai-worker --tail 25 2>/dev/null | sed 's/^/          /'
  echo "        hint: a missing/invalid GEMINI_API_KEY or SUMMARY_SERVICE_TOKEN is the usual cause."
fi

# --- Verify persistence in PostgreSQL --------------------------------------
db_value="$(compose exec -T postgres psql -U postgres -d document_management -tAc \
  "SELECT \"AiSummary\" FROM documents WHERE \"Id\" = '$DOCUMENT_ID';" 2>/dev/null | tr -d '\r\n')"
if [ -n "$db_value" ]; then
  ok "summary is persisted in PostgreSQL"
else
  bad "summary is not persisted in PostgreSQL"
fi

# --- Worker evidence --------------------------------------------------------
genai_logs="$(compose logs genai-worker --tail 500 2>/dev/null)"
if printf '%s' "$genai_logs" | grep -Fq "$DOCUMENT_ID"; then
  ok "GenAI worker log references the uploaded document"
else
  bad "GenAI worker log does not reference the uploaded document"
fi
if printf '%s' "$genai_logs" | grep -F "Summary persisted for document $DOCUMENT_ID" | grep -q .; then
  ok "GenAI worker confirmed the summary was persisted"
else
  skip "no explicit 'Summary persisted' log line (log rotation or very recent start)"
fi

# --- Secrets must not leak into logs ---------------------------------------
if printf '%s' "$genai_logs" | grep -Fq "${GENAI_KEY_CONFIGURED:-__unset__}"; then
  bad "GenAI API key appears in worker logs"
else
  ok "GenAI API key is not present in worker logs"
fi

echo
echo "Manual MUST-HAVE check (smartphone app):"
echo "  1. Start the mobile app against this API: cd mobile && npm.cmd run android"
echo "  2. Sign in as alice / password."
echo "  3. Open the document that this script just uploaded."
echo "  4. Confirm the AI summary is displayed under 'AI summary'."
echo "     If processing was still running, press 'Refresh document'."
echo

summary
