---
name: strapi-plugin
description: >-
  Build a Strapi 5 plugin with the official Plugin SDK: scaffold it, then add
  plugin content-types, services that use the Document Service API, thin
  controllers, admin and Content API routes, plugin configuration, admin
  permissions, and admin pages and settings links. Use when the user wants to
  create, extend or fix a Strapi plugin, add an API or a content-type to a
  plugin, add an admin page or settings page, or protect plugin routes. Triggers
  on phrases like "create a Strapi plugin", "add a route to my plugin", "plugin
  content type", "plugin settings page", "plugin permissions". For a custom
  field (a new field type in the Content-Type Builder), this skill hands the
  field itself to the strapi-custom-field skill.
---

# Strapi 5 Plugin

This skill builds a Strapi 5 plugin the way the Strapi documentation recommends:
scaffold it with the Plugin SDK (`@strapi/sdk-plugin`), then add only the parts
the plugin needs. `references/server.md` and `references/admin.md` hold the code
patterns for each part. Read the reference section for a part before writing it.

Every pattern in this skill comes from the Strapi 5 docs at
https://docs.strapi.io/cms/plugins-development/developing-plugins. When a
question is not covered here, read the matching docs page (the index is
https://docs.strapi.io/llms.txt) rather than answering from memory.

## Step 1: Gather requirements

Ask for what you don't already know. Keep it to one message.

1. **What the plugin does**, in one or two sentences.
2. **Plugin ID**: kebab-case, for example `bookmarks`. It becomes the plugin's
   folder name, `strapi.name` in `package.json`, the key in `config/plugins`,
   the admin URL `/plugins/<plugin-id>`, and the prefix of every UID
   (`plugin::<plugin-id>.<name>`).
3. **Where the plugin lives**:
   - inside an existing Strapi app, at `<app>/src/plugins/<plugin-id>`
     (a local plugin, the default when the user has an app); or
   - in its own folder, to publish on npm or the Marketplace.
4. **Which parts it needs.** Offer this list and let the user pick:

| Part | What it adds | Reference |
|---|---|---|
| Content-type | A plugin collection or single type, stored in the database | `references/server.md` → Content-types |
| Service | Business logic and every database call (Document Service API) | `references/server.md` → Services |
| Content API routes | Endpoints for front ends, under `/api/<plugin-id>/…` | `references/server.md` → Routes |
| Admin routes | Endpoints for the plugin's own admin pages, under `/<plugin-id>/…` | `references/server.md` → Routes |
| Configuration | Options users set in `config/plugins`, with defaults and validation | `references/server.md` → Configuration |
| Admin permissions | RBAC actions that roles can be granted, checked on routes and pages | `references/server.md` → Permissions, `references/admin.md` → Permissions |
| Admin page | A page reached from the main navigation | `references/admin.md` → Admin page |
| Settings page | A page under Settings | `references/admin.md` → Settings page |
| Custom field | A new field type in the Content-Type Builder | Step 4 (handed to the strapi-custom-field skill) |

5. **The Strapi app path**, if the plugin should be wired into an app.

If the user only describes a goal, propose the parts that goal needs and ask
them to confirm the list.

## Step 1b: Check the identifiers and paths

**This is a gate.** Do not create, copy, or edit any file, and do not run any
command, until every value below passes and the user has accepted any change
you proposed. If a value fails, ask again; never continue with a value that
fails.

| Value | Must match | Why |
|---|---|---|
| Plugin ID | `^[a-z0-9]+(-[a-z0-9]+)*$` | It becomes a folder name, a config key, a URL segment and part of every UID |
| npm package name (published plugins only) | `^(@[a-z0-9-]+/)?[a-z0-9]+(-[a-z0-9]+)*$` | It is an npm package name |
| Content-type `singularName` and `pluralName` | `^[a-z0-9]+(-[a-z0-9]+)*$`, and different from each other | They build the UID and the API paths |
| Service and controller names | `^[a-z][a-z0-9-]*$` | They are registry keys used in route handlers |

**If a value doesn't match, do not silently rewrite it.** Say what is wrong,
propose a value that matches, and wait for the user to accept it or give
another one.

**Paths reach a shell.** The plugin path and the Strapi app path are used in
`cd` and other commands. Double quotes do **not** make a path safe: inside
`"..."` the shell still runs `$(...)` and backticks, and a `"` in the path ends
the quoted string. Handle paths in two steps:

1. **If a path contains `$`, a backtick, `"`, `\`, or a newline, stop.** Do not
   use it. Tell the user which character is the problem and ask for the
   directory they meant.
2. **Otherwise wrap it in single quotes**, and write any `'` inside the path as
   `'\''`. Inside single quotes the shell interprets nothing.

## Step 1c: Pick the package manager

Use the package manager the Strapi app already uses, and use the same one for
every command. Detect it in this order: the `packageManager` field of the app's
`package.json` (use the name before the `@`), then `yarn.lock` → yarn,
`pnpm-lock.yaml` → pnpm, `package-lock.json` or nothing → npm. Below it is
written `<pm>`.

## Step 2: Scaffold the plugin with the Plugin SDK

The Plugin SDK is the scaffolding tool the Strapi docs recommend. It writes the
full TypeScript plugin (server and admin), installs its dependencies, and builds
it once.

**First check the target folder.** If `<app>/src/plugins/<plugin-id>` (or the
standalone folder) already exists and is not empty, list what is in it and ask
before going on. Never scaffold over an existing plugin. If the user wants to
change an existing plugin instead, skip to Step 3.

**Then tell the user the exact command and where it runs, and run it only
after they agree.** It downloads the SDK from npm and installs packages.

For a local plugin, run it from the Strapi app's root with the bare plugin ID.
The SDK then creates the plugin in `./src/plugins/<plugin-id>` and uses the
app's package manager:

```bash
cd '<strapi-app-path>'
npx @strapi/sdk-plugin@6 init <plugin-id> --silent
```

For a standalone plugin, run it from the parent folder and pass the package
manager:

```bash
cd '<parent-folder>'
npx @strapi/sdk-plugin@6 init <plugin-id> --silent --use-<pm>
```

`--silent` skips the SDK's prompts and uses its defaults: TypeScript, both an
admin and a server part, ESLint, Prettier and `.editorconfig`, with the folder
name as both the package name and the plugin ID. That is why the folder name
must be the plugin ID.

After it finishes:

1. In the plugin's `package.json`, fill in `strapi.displayName` and
   `strapi.description` (and the top-level `description`). For a published
   plugin, set `name` to the npm package name and keep `strapi.name` as the
   plugin ID. Escape these free-text values as JSON strings.
2. **Align the Strapi version.** The SDK pins `@strapi/strapi` and
   `@strapi/typescript-utils` to the latest Strapi release. For a local plugin,
   set both to the version range the app uses, so the plugin builds against the
   same Strapi as the app.
3. **Make the typecheck scripts check only.** The SDK's `test:ts:back` and
   `test:ts:front` scripts run `tsc` without `--noEmit`, so they write `.js`
   files next to the `.ts` sources in `server/src`, and the next build fails
   with `"default" is not exported by "server/src/register.js"`. Add
   `--noEmit` to both scripts in `package.json`:

   ```json
   "test:ts:front": "tsc -p admin/tsconfig.json --noEmit",
   "test:ts:back": "tsc -p server/tsconfig.json --noEmit"
   ```

   If `.js` files were already written into `server/src` or `admin/src`,
   delete them.
4. Tell the user which files the SDK created, in one line.

## Step 3: Add the parts

Add only the parts the user chose in Step 1. For each part, read its section in
the reference file first, then write the code. The rules that matter most:

**Server (`references/server.md`):**
- **Content-types:** one folder per type with a `schema.json`. The export key in
  `content-types/index.ts` equals `info.singularName`, so the UID is
  `plugin::<plugin-id>.<singularName>`. Prefix `collectionName` with the plugin
  ID in snake_case (`bookmarks_links`). Enable `draftAndPublish` only if the
  user asked for drafts.
- **Services:** every database call goes through the Document Service API
  (`strapi.documents(uid)`), and only in services. Never use the v4 Entity
  Service (`strapi.entityService`). Use `documentId`, not `id`.
- **Controllers:** thin. Read `ctx`, call one service, set `ctx.body` or
  `ctx.status`. Controllers behind Content API routes sanitize the query and
  the output with `strapi.contentAPI.sanitize`, because plugin controllers have
  no `sanitizeQuery`/`sanitizeOutput` shorthand.
- **Routes:** use the named router format the SDK generated (`admin` and
  `content-api`). Keep every `handler` a string (`'<controller>.<action>'`).
  Remove the SDK's sample `controller.index` route and its sample controller and
  service once the plugin has its own.
- **Configuration:** a `default` (an object, or `({ env }) => ({...})` for values
  from environment variables) and a `validator` that throws a clear message.
  Read config inside service methods with
  `strapi.plugin('<plugin-id>').config('<key>')`. Secrets come from environment
  variables, never from literal values in the config.
- **Permissions:** register actions in `bootstrap()` with
  `strapi.admin.services.permission.actionProvider.registerMany()`, and protect
  every admin route that reads or changes data with the `admin::hasPermissions`
  policy.

**Admin (`references/admin.md`):**
- **API calls:** use `useFetchClient` inside components and `getFetchClient`
  elsewhere, both from `@strapi/strapi/admin`. Never use raw `fetch` or axios:
  the fetch client adds the admin's token.
- **UI:** build pages with `@strapi/design-system` components. Use
  `<Page.Protect>` on pages that need a permission, and pass the same permission
  to the menu link so users without it don't see the link.
- **Translations:** add every label to `admin/src/translations/en.json` and read
  it with `formatMessage({ id: getTranslation('<key>') })`. The SDK's
  `registerTrads` prefixes the keys with the plugin ID.
- **Settings:** use `app.addSettingsLink()`. `createSettingSection` and
  `addSettingsLinks` are deprecated.

## Step 4: Custom fields go to the strapi-custom-field skill

A custom field is its own job: a server registration, an admin registration, an
input component, and sometimes a Content Security Policy change. The
**strapi-custom-field** skill handles it and has its own checks, templates and
tests. Do not write custom field code from this skill.

When the plugin needs a custom field:

1. Check that the strapi-custom-field skill is available to you. If it is not,
   tell the user to install it and stop this part:

   ```bash
   npx skills add strapi/skills --skill strapi-custom-field
   ```

2. Follow that skill to add the field **to this plugin**, not to a new one: run
   its Step 1b checks for the field's values, skip its scaffolding step (this
   plugin already exists), and follow its step for wiring up the custom field,
   using this plugin's ID and folder. Then follow its CSP step if the field
   loads anything from another domain.
3. Keep this plugin's own `register.ts` and `admin/src/index.ts` content: add
   the custom field registration next to what is already there.

## Step 5: Wire the plugin into the app

For a local plugin, register it in the app's `config/plugins.ts` (or `.js`).
Read the file first, show the user the change, and apply it only after they
agree. Merge into what is there and keep every existing entry:

```typescript
export default () => ({
  // existing plugins stay here
  '<plugin-id>': {
    enabled: true,
    resolve: './src/plugins/<plugin-id>',
  },
});
```

The key is the plugin ID. Do not add an `({ env })` argument the file doesn't
use: TypeScript apps compile `config/` strictly, and an unused untyped `env`
fails startup.

A standalone plugin is tested by linking it, not through `config/plugins`: run
`<pm> run watch:link` in the plugin folder, then `npx yalc add --link
<package-name> && <pm> install` in the app. This needs `yalc` installed
globally.

## Step 6: Build and verify

Run these in the plugin folder. Tell the user the commands first and run them
after they agree:

```bash
cd '<plugin-path>'
<pm> run test:ts:back
<pm> run test:ts:front
<pm> run build
<pm> run verify
```

- `test:ts:back` and `test:ts:front` typecheck the server and admin code (with
  the `--noEmit` fix from Step 2). Run them before the build: the build does
  not report type errors.
- Strapi loads a local plugin from its built `dist/` folder, so build after
  every change, or keep `<pm> run watch` running while you work.
- Server changes need a restart of the Strapi app.

Then start the app (`<pm> run develop` in the app folder, again after the user
agrees) and check:

- the app starts without errors;
- each new route is listed by `<pm> run strapi routes:list`;
- each new content-type is listed by `<pm> run strapi content-types:list`;
- each admin page opens from its menu link and loads its data. An admin page
  needs an admin route for every call it makes: a page calling
  `GET /<plugin-id>/links` needs a `GET /links` route in the `admin` router.

**Content API routes are closed by default.** A request returns 403 until a
role is allowed to call the action: Settings → Users & Permissions → Roles,
or an API token. Tell the user this instead of setting `auth: false`.

If a step fails, read the error, fix the cause, and run the step again.
Common errors:

| Error | Cause | Fix |
|---|---|---|
| `X must be used within StrapiApp` | The local plugin bundles its own copy of `@strapi/strapi` | Remove `@strapi/strapi` from the plugin's `devDependencies` and reinstall |
| Plugin missing after a server change | The app is still running the old build | Rebuild the plugin and restart the app |
| `Cannot find module` for the plugin | It was never built, or `resolve` points to the wrong folder | Build it; check the `resolve` path from the app root |
| Admin route returns 403 | The user's role lacks the action in `admin::hasPermissions` | Grant the action to the role under Settings → Roles |
| Admin page shows "Something went wrong" | The page's API call failed, often a 404 because the admin route doesn't exist | Check the browser's network tab and add the missing admin route |
| `"default" is not exported by "server/src/register.js"` | A typecheck without `--noEmit` wrote `.js` files into `src` | Delete the `.js` files in `src` and apply the Step 2 fix |

## Step 7: Security checklist

Before the summary, check each point and fix what fails:

1. **No public route by accident.** `auth: false` appears only on Content API
   routes the user explicitly asked to make public, and never on an admin route.
2. **Content API output is sanitized.** Every controller behind a Content API
   route sanitizes the query and the output against the content-type schema.
3. **Admin routes check permissions.** Every admin route that reads or changes
   data has `admin::hasPermissions` with the plugin's registered actions, if the
   plugin registers permissions. An admin route without it is open to every
   admin user.
4. **Input is validated in the service.** Requests are checked on the server;
   admin UI validation alone protects nothing.
5. **No secrets in code or config defaults.** API keys come from environment
   variables.
6. **Nothing unused is left.** The SDK's sample route, controller and service,
   and empty admin pages the user didn't ask for, are removed.

## Step 8: Summary

Tell the user, briefly:

- the plugin ID and where the plugin is;
- the parts added, with their files;
- each route with its method, full path (`/api/<plugin-id>/…` for Content API,
  `/<plugin-id>/…` for admin) and who can call it;
- each content-type UID;
- what they still have to do (grant Content API permissions to a role, set
  environment variables, restart the app).
