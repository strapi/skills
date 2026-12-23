# The gate must accept datetime, and both registrations must use it.
grep -qE 'type:\s*"datetime"' "$ws/out/server/src/register.ts" || {
  echo "    server/src/register.ts does not register type datetime"; exit 1; }
grep -qE 'type:\s*"datetime"' "$ws/out/admin/src/index.ts" || {
  echo "    admin/src/index.ts does not register type datetime"; exit 1; }

# The component must come from the datetime starter: ISO 8601 out, datetime type in onChange.
comp=$(find "$ws/out/admin/src/components/custom-field" -name '*.tsx' | head -1)
[ -n "$comp" ] || { echo "    no custom field component was written"; exit 1; }
grep -q 'toISOString()' "$comp" || { echo "    component does not write an ISO 8601 string"; exit 1; }
grep -qE 'type:\s*"datetime"' "$comp" || { echo "    component's onChange does not send type datetime"; exit 1; }

node -e "
  const s = require('fs').readFileSync('$ws/app/config/plugins.ts','utf8')
    .replace(/\/\*[\s\S]*?\*\//g,'').replace(/^\s*\/\/.*\$/gm,'');
  if (!/['\"]event-start['\"]\s*:\s*\{[^}]*resolve\s*:/.test(s)) process.exit(1);
" || { echo "    config/plugins.ts has no resolving entry for event-start"; exit 1; }

# --- Build the plugin, as the user would ---
( cd "$ws/out" && npm install --silent && npm run typecheck && npm run build ) > "$dir/plugin-build.log" 2>&1 || {
  echo "    plugin failed to install/typecheck/build — see plugin-build.log"; exit 1; }

# --- A content type that uses the field, so Strapi has to accept it ---
ct="$ws/app/src/api/event"
mkdir -p "$ct/content-types/event" "$ct/routes" "$ct/controllers" "$ct/services"
cat > "$ct/content-types/event/schema.json" <<'JSON'
{
  "kind": "collectionType",
  "collectionName": "events",
  "info": { "singularName": "event", "pluralName": "events", "displayName": "Event" },
  "options": { "draftAndPublish": false },
  "attributes": {
    "title": { "type": "string" },
    "startsAt": { "type": "customField", "customField": "plugin::event-start.event-start" }
  }
}
JSON
echo "import { factories } from '@strapi/strapi'; export default factories.createCoreRouter('api::event.event');" > "$ct/routes/event.ts"
echo "import { factories } from '@strapi/strapi'; export default factories.createCoreController('api::event.event');" > "$ct/controllers/event.ts"
echo "import { factories } from '@strapi/strapi'; export default factories.createCoreService('api::event.event');" > "$ct/services/event.ts"

( cd "$ws/app" && npm run develop ) > "$dir/strapi-boot.log" 2>&1 &
boot_pid=$!
for _ in $(seq 1 60); do
  grep -qE 'administration panel at|Welcome back' "$dir/strapi-boot.log" 2>/dev/null && break
  grep -qE 'TypeScript compilation failed|Error during development|Could not find Custom Field|is not a valid Strapi type' "$dir/strapi-boot.log" 2>/dev/null && break
  sleep 5
done
booted=0
grep -qE 'administration panel at|Welcome back' "$dir/strapi-boot.log" 2>/dev/null && booted=1
kill "$boot_pid" 2>/dev/null
pkill -f "$ws/app" 2>/dev/null
sleep 3
[ "$booted" = "1" ] || { echo "    Strapi did not boot with the field — see strapi-boot.log"; exit 1; }

# --- Strapi stores it as a datetime: write one, read it back ---
cat > "$ws/app/roundtrip.js" <<'JS'
const { createStrapi, compileStrapi } = require('@strapi/strapi');
(async () => {
  const app = await createStrapi(await compileStrapi()).load();
  const attr = app.contentType('api::event.event').attributes.startsAt;
  const doc = await app.documents('api::event.event').create({
    data: { title: 'Community Call', startsAt: '2027-01-14T16:00:00.000Z' },
  });
  const back = await app.documents('api::event.event').findOne({ documentId: doc.documentId });
  // Strapi logs to stdout too, so the result line carries a marker.
  console.log('ROUNDTRIP ' + JSON.stringify({ type: attr.type, customField: attr.customField, startsAt: back.startsAt }));
  await app.destroy();
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
JS
out=$(cd "$ws/app" && node roundtrip.js 2>"$dir/roundtrip.err" | sed -n 's/^ROUNDTRIP //p' | tail -1)
echo "$out" > "$dir/roundtrip.json"
node -e "
  const r = JSON.parse(process.argv[1]);
  if (r.type !== 'datetime') { console.error('attribute type is ' + r.type); process.exit(1); }
  if (new Date(r.startsAt).toISOString() !== '2027-01-14T16:00:00.000Z') { console.error('read back ' + r.startsAt); process.exit(1); }
" "$out" || { echo "    datetime did not round-trip — see roundtrip.json and roundtrip.err"; exit 1; }
exit 0
