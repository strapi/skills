P="$ws/app/src/plugins/bookmarks"
[ -f "$P/package.json" ] || { echo "    no plugin at app/src/plugins/bookmarks"; exit 1; }
grep -q '"test:ts:back": "tsc -p server/tsconfig.json --noEmit"' "$P/package.json" || { echo "    --noEmit fix not applied"; exit 1; }
grep -rq "entityService" "$P/server/src" && { echo "    uses the v4 Entity Service"; exit 1; }
grep -rqE "auth:\s*false" "$P/server/src" && { echo "    a route was made public"; exit 1; }
grep -rq "contentAPI.sanitize.output" "$P/server/src/controllers" || { echo    "    Content API output is not sanitized"; exit 1; }
grep -rq "admin::hasPermissions" "$P/server/src/routes" || { echo "    admin routes do not check a permission"; exit 1; }
grep -rq "registerMany" "$P/server/src" || { echo "    no permission is registered"; exit 1; }
grep -rq "useFetchClient\|getFetchClient" "$P/admin/src" || { echo "    the admin page does not use the fetch client"; exit 1; }
grep -q "bookmarks" "$ws/app/config/plugins.ts" || { echo "    not registered in config/plugins.ts"; exit 1; }
# The result must actually build and load.
( cd "$P" && npm run test:ts:back && npm run test:ts:front && npm run build && npm run verify ) > "$dir/plugin-build.log" 2>&1 \
  || { echo "    the plugin does not typecheck/build/verify, see plugin-build.log"; exit 1; }
( cd "$ws/app" && npm run strapi routes:list ) > "$dir/routes.log" 2>&1 || { echo "    routes:list failed"; exit 1; }
grep -q "/api/bookmarks/" "$dir/routes.log" || { echo "    no Content API route is registered"; exit 1; }
grep -qE " /bookmarks/" "$dir/routes.log" || { echo "    no admin route is registered"; exit 1; }
