#!/usr/bin/env bash
#
# Integration test for the reference examples. No AI involved: it follows the
# skill's steps by script and checks the result in a real Strapi app.
#
#   1. Scaffold a real Strapi app once (cached in test/.app, rebuilt when
#      STRAPI_VERSION changes) and copy it.
#   2. Run the Plugin SDK the way Step 2 says, and apply the --noEmit fix.
#   3. Write every example from references/*.md into the plugin.
#   4. Typecheck, build and verify the plugin (Step 6).
#   5. Register it in config/plugins.ts (Step 5), start Strapi on a free port,
#      and check each route's behaviour as an anonymous caller, a super admin,
#      an Editor-role admin, and an API token.
#
#   ./integration/run.sh
#
# Requires Node 20+, npm, rsync, curl and network access (npm registry).

set -euo pipefail

HERE="$(cd "$(dirname "$0")" && pwd)"
TEST="$(cd "$HERE/.." && pwd)"
VERSION="${STRAPI_VERSION:-5.64.0}"
APP_CACHE="$TEST/.app"
WORK="$TEST/.work/integration"
APP="$WORK/app"
PLUGIN="$APP/src/plugins/bookmarks"
LOG="$WORK/logs"

fail() { echo "  ✖ $*"; exit 1; }
ok() { echo "  ✔ $*"; }

# --- 1. A real Strapi app -----------------------------------------------------
if [ ! -f "$APP_CACHE/.scaffold-complete" ] || [ "$(cat "$APP_CACHE/.scaffold-complete")" != "$VERSION" ]; then
  echo "scaffolding Strapi $VERSION (one time, several minutes)…"
  rm -rf "$APP_CACHE"
  ( cd "$TEST" && npx -y "create-strapi@$VERSION" .app --quickstart --skip-cloud --no-run --use-npm --ts ) > /dev/null 2>&1 \
    || fail "create-strapi failed"
  printf '%s' "$VERSION" > "$APP_CACHE/.scaffold-complete"
fi

rm -rf "$WORK" && mkdir -p "$APP" "$LOG"
rsync -a --exclude='/.tmp' --exclude='/dist' --exclude='/.cache' "$APP_CACHE/" "$APP/" || fail "could not copy the app"
echo "▶ Strapi $VERSION"

# --- 2. Scaffold with the Plugin SDK (Step 2) --------------------------------
( cd "$APP" && npx -y @strapi/sdk-plugin@6 init bookmarks --silent ) > "$LOG/init.log" 2>&1 || fail "sdk-plugin init failed, see $LOG/init.log"
[ -f "$PLUGIN/package.json" ] || fail "the SDK did not create src/plugins/bookmarks"
node -e '
  const fs = require("fs"); const p = process.argv[1];
  const pkg = JSON.parse(fs.readFileSync(p, "utf8"));
  for (const k of ["test:ts:front", "test:ts:back"]) pkg.scripts[k] += " --noEmit";
  fs.writeFileSync(p, JSON.stringify(pkg, null, 2) + "\n");
' "$PLUGIN/package.json"
ok "scaffolded with @strapi/sdk-plugin@6 init --silent"

# --- 3. The reference examples ------------------------------------------------
rm -f "$PLUGIN/server/src/controllers/controller.ts" "$PLUGIN/server/src/services/service.ts"
node "$TEST/extract.mjs" "$PLUGIN" > "$LOG/extract.log"
ok "wrote $(wc -l < "$LOG/extract.log" | tr -d ' ') example files from references/"

# --- 4. Typecheck, build, verify (Step 6) ------------------------------------
( cd "$PLUGIN" && npm run test:ts:back && npm run test:ts:front ) > "$LOG/typecheck.log" 2>&1 || fail "typecheck failed, see $LOG/typecheck.log"
emitted=$(find "$PLUGIN/server/src" "$PLUGIN/admin/src" -name '*.js' | wc -l | tr -d ' ')
[ "$emitted" = "0" ] || fail "the typecheck wrote $emitted .js files into src"
( cd "$PLUGIN" && npm run build && npm run verify ) > "$LOG/build.log" 2>&1 || fail "build or verify failed, see $LOG/build.log"
ok "typecheck, build and verify pass"

# --- 5. Register, boot and call the routes (Step 5) --------------------------
node -e '
  const fs = require("fs"); const p = process.argv[1];
  const s = fs.readFileSync(p, "utf8");
  const out = s.replace(/=>\s*\(\{/, "=> ({\n  bookmarks: {\n    enabled: true,\n    resolve: \"./src/plugins/bookmarks\",\n  },");
  if (out === s) { console.error("could not find the config object"); process.exit(1); }
  fs.writeFileSync(p, out);
' "$APP/config/plugins.ts" || fail "could not register the plugin in config/plugins.ts"

( cd "$APP" && npm run strapi routes:list ) > "$LOG/routes.log" 2>&1 || fail "routes:list failed"
for r in "/api/bookmarks/links" "/api/bookmarks/links/:documentId" "/bookmarks/links"; do
  grep -q "$r " "$LOG/routes.log" || fail "routes:list does not list $r"
done
( cd "$APP" && npm run strapi content-types:list ) > "$LOG/types.log" 2>&1 || fail "content-types:list failed"
grep -q "plugin::bookmarks.link" "$LOG/types.log" || fail "content-types:list does not list plugin::bookmarks.link"
ok "routes:list and content-types:list show the plugin's routes and content-type"

PORT=$(node -e 'const s=require("net").createServer().listen(0,()=>{console.log(s.address().port);s.close()})')
( cd "$APP" && PORT=$PORT npm run develop ) > "$LOG/strapi.log" 2>&1 &
server=$!
cleanup() { kill "$server" 2>/dev/null; pkill -f "$APP/node_modules" 2>/dev/null || true; }
trap cleanup EXIT

B="http://127.0.0.1:$PORT"
for _ in $(seq 1 60); do curl -s -o /dev/null "$B/_health" && break; sleep 5; done
curl -s -o /dev/null "$B/_health" || fail "Strapi did not start, see $LOG/strapi.log"
ok "Strapi started with the plugin on port $PORT"

code() { curl -s -o /dev/null -w '%{http_code}' "$@"; }
json() { node -pe "const j=JSON.parse(require('fs').readFileSync(0,'utf8')); $1"; }
J='Content-Type: application/json'

[ "$(code "$B/api/bookmarks/links")" = "403" ] || fail "an anonymous Content API call was not refused with 403"
[ "$(code "$B/bookmarks/links")" = "401" ] || fail "an anonymous admin call was not refused with 401"
ok "anonymous callers: Content API 403, admin 401"

PW="Test$(openssl rand -hex 8)!a1"
( cd "$APP" && npm run strapi admin:create-user -- --email admin@example.test --password "$PW" --firstname Test --lastname Admin ) > "$LOG/admin.log" 2>&1 \
  || fail "could not create the test admin"
T=$(curl -s -X POST "$B/admin/login" -H "$J" -d "{\"email\":\"admin@example.test\",\"password\":\"$PW\"}" | json 'j.data.token')
A="Authorization: Bearer $T"

[ "$(code -X POST "$B/bookmarks/links" -H "$A" -H "$J" -d '{"title":"Strapi docs","url":"https://docs.strapi.io"}')" = "201" ] \
  || fail "the super admin could not create a link"
[ "$(code -X POST "$B/bookmarks/links" -H "$A" -H "$J" -d '{"title":1}')" = "400" ] || fail "an invalid body was not refused with 400"
curl -s "$B/bookmarks/links" -H "$A" | grep -q '"Strapi docs"' || fail "the admin list route does not return the new link"
ok "super admin: create 201, invalid body 400, list returns the link"

ROLE=$(curl -s "$B/admin/roles" -H "$A" | json 'j.data.find(r => r.code === "strapi-editor").id')
REG=$(curl -s -X POST "$B/admin/users" -H "$A" -H "$J" \
  -d "{\"email\":\"editor@example.test\",\"firstname\":\"Ed\",\"lastname\":\"Itor\",\"roles\":[$ROLE]}" | json 'j.data.registrationToken')
curl -s -o /dev/null -X POST "$B/admin/register" -H "$J" \
  -d "{\"registrationToken\":\"$REG\",\"userInfo\":{\"firstname\":\"Ed\",\"lastname\":\"Itor\",\"password\":\"$PW\"}}"
ET=$(curl -s -X POST "$B/admin/login" -H "$J" -d "{\"email\":\"editor@example.test\",\"password\":\"$PW\"}" | json 'j.data.token')
[ "$(code "$B/bookmarks/links" -H "Authorization: Bearer $ET")" = "403" ] || fail "an Editor without the plugin permission was not refused with 403"
ok "Editor role without the permission: 403"

AK=$(curl -s -X POST "$B/admin/api-tokens" -H "$A" -H "$J" -d '{"name":"integration","type":"full-access","lifespan":null}' | json 'j.data.accessKey')
curl -s "$B/api/bookmarks/links" -H "Authorization: Bearer $AK" | grep -q '"Strapi docs"' || fail "the Content API did not return the link to an API token"
only=$(curl -s "$B/api/bookmarks/links?fields%5B0%5D=title" -H "Authorization: Bearer $AK")
echo "$only" | grep -q '"url"' && fail "fields=title was ignored, so the query is not sanitized and applied"
ok "API token: Content API returns the link, and fields=title is applied"

echo
echo "pass"
