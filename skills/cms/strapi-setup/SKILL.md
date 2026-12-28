---
name: strapi-setup
description: Create and run a new Strapi 5 headless CMS project end to end (project creation, admin user, content types, locales, seed content, REST API, optional Next.js front end). Use when the user asks for a new Strapi project, a headless CMS, or a content API that editors manage. Not for existing projects, Strapi 4, or generic backends.
---

# Strapi 5 project setup

Use this skill to go from an empty folder to a running Strapi 5 project that answers on its REST API. Follow the steps in order. Work without questions: Strapi can be set up fully from the command line, so make reasonable choices and list them in your final summary. Stop and ask only when this file says so.

## Quick reference

| Task | Where to look |
| --- | --- |
| Check the folder, create the project, locales, permissions, start | This file, steps 0 to 6 |
| Content types, components, dynamic zones, relations, i18n fields | `references/content-modeling.md` |
| Seeding (entries, single types, relations, media), Document Service, REST queries, populate | `references/v5-conventions.md` |
| Next.js front end | `references/v5-conventions.md`, section "Front end" |
| MySQL or PostgreSQL, deploying, pushing to GitHub | "Special requests" below |
| A paid feature is requested, or the user gives a license key | "Paid features" below |

## Common gotchas (read before you start)

- **Strapi 5 is not Strapi 4.** Responses are flat (`data.title`, not `data.attributes.title`), entries are identified by `documentId`, and server code uses `strapi.documents(uid)`, not the Entity Service. See `references/v5-conventions.md`.
- **Nothing is populated by default**, and `populate=*` goes one level deep only. Dynamic zones need the `on` syntax, one fragment per component.
- **`on` drops every dynamic zone component it doesn't list**, with no error.
- **A relation is dropped from the response, with no error, when the caller can't read its target.** To show an article's author publicly, the Public role also needs `api::author.author.find`.
- **Create locales before seeding** localized content, or the seed fails for those locales. Never assume the default locale is `en`.
- **Every content type needs its route, controller and service files**, or its API returns 404.
- **The REST API is closed by default.** Open only what the user asked for (step 5).
- **Every command that loads Strapi runs `bootstrap()`**, so `admin:create-user` and custom scripts also run your seed. If one of them fails, check the seed first.

## Project structure

```
my-project/
├── config/                  # database, server, admin, plugins
├── src/
│   ├── index.ts             # register() and bootstrap(): locales, seed, permissions
│   ├── api/
│   │   └── page/
│   │       ├── content-types/page/schema.json
│   │       ├── controllers/page.ts
│   │       ├── routes/page.ts
│   │       └── services/page.ts
│   └── components/
│       ├── shared/button.json
│       └── sections/hero.json
├── seed-assets/             # images used by the seed, if any
├── public/uploads/          # uploaded media
└── .env                     # secrets, never commit
```

## Which API to use

| Need | Use |
| --- | --- |
| Read or write content from a front end or a script | REST API (`/api/...`), the default |
| GraphQL | Install `@strapi/plugin-graphql` first, it is not included by default |
| Code running inside Strapi (bootstrap, lifecycles, custom controllers) | Document Service API: `strapi.documents(uid)` |
| An AI client working on content in a running project | The Strapi MCP server, if the user has set it up |

## 0. Check what is already in the folder

Look for a `package.json` here and in the direct subfolders, and read its `@strapi/strapi` version.

| What you find | What to do |
| --- | --- |
| No Strapi project | Go to step 1. |
| Strapi 5.x | Don't create a project or an admin user: skip step 1. Add to the existing files and never replace them. In `src/index.ts`, keep the current code and add yours inside `bootstrap`. Never delete a locale or change the default one. |
| Strapi 4.x (or `strapi` 3.x) | Stop. Tell the user this skill only covers Strapi 5, and point to the official upgrade tool: `npx @strapi/upgrade major`. |
| The target folder exists and is not empty | Never delete or move its content. Create the project under another name, or ask if the user required that exact folder. |

If you are resuming your own earlier run, the project already exists: treat it as Strapi 5.x and continue at the first step that is not done.

## 1. Create the project and its first admin user

Check the flags first, they can change between releases (`--admin-email` needs 5.66 or later):

```bash
npx create-strapi@latest --help
```

Then create the project (SQLite, TypeScript, no example data, no prompt). Run this as one command, so the password never appears in the command line or in your output:

```bash
ADMIN_EMAIL='admin@example.com'               # or the email the user gave
ADMIN_PASSWORD="Aa1$(openssl rand -hex 16)"   # or the password the user gave, in single quotes
STRAPI_INITIAL_ADMIN_PASSWORD="$ADMIN_PASSWORD" npx create-strapi@latest my-project --non-interactive --dbclient=sqlite --typescript --no-example --no-git-init --use-npm --admin-email="$ADMIN_EMAIL"
[ -f my-project/.env ] && printf "\n# First admin user, created at setup\nINITIAL_ADMIN_EMAIL='%s'\nINITIAL_ADMIN_PASSWORD='%s'\n" "$ADMIN_EMAIL" "$ADMIN_PASSWORD" >> my-project/.env
```

- **Generate a new password for each project.** Never use a fixed or sample password. If the user gave one, use it and leave out the last line: they already have it.
- Password rules: at least 8 characters, with one lowercase letter, one uppercase letter and one number, and no line break.
- The password is stored in `.env`, which is gitignored. In your summary, say where it is and don't print it.
- If a prompt still appears, rerun with the missing flag rather than answering by hand.
- Check the installed version: `npm ls @strapi/strapi` must show 5.x.

**Fallback**, only if the project was created without an admin user. Run it from the project folder, with the credentials already in `.env` as above:

```bash
npx --no strapi ts:generate-types
grep '^INITIAL_ADMIN_PASSWORD=' .env | cut -d= -f2- | tr -d "'" | npx --no strapi admin:create-user --email='admin@example.com' --firstname=Admin --password-stdin
```

`already exists` means the admin user is there: treat it as done, and never retry with another email.

## 2. Model the content

Write schema files directly (faster and more reproducible than the admin panel). See `references/content-modeling.md`:

- Collection and single types: `src/api/<name>/content-types/<name>/schema.json`
- Components: `src/components/<category>/<name>.json`
- Route, controller and service files for every new content type, using the core factories.

If the user wants no content types, skip steps 2, 4 and 5.

## 3. Set the locales

i18n is built into Strapi 5. English (`en`) exists and is the default. Skip this step for an English-only project. Otherwise, create the other locales in `bootstrap` (`src/index.ts`), before seeding:

```ts
const locales = strapi.plugin('i18n').service('locales');
for (const [code, name] of [['fr', 'French (fr)'], ['de', 'German (de)']]) {
  if (!(await locales.findByCode(code))) {
    await locales.create({ code, name });
  }
}
```

If the main language is not English, also change the default, right after creating the locale:

```ts
if ((await locales.getDefaultLocale()) !== 'fr') {
  await locales.setDefaultLocale({ code: 'fr' });
}
```

If the user wants no English at all, remove it after that. **Deleting a locale deletes all its content**, so do this only in a project you just created:

```ts
const en = await locales.findByCode('en');
if (en) await locales.delete({ id: en.id });
```

## 4. Seed content

Seed in `bootstrap` with the Document Service API, following `references/v5-conventions.md`, section "Seeding". Three rules:

- **Guard each seeded type separately**, so restarts do not duplicate content.
- **Read the default locale, never write `'en'`.** Create the default locale first, then add each other locale to the same `documentId`.
- Use `status: 'published'` when content must be live.

## 5. Open the public API (only what was asked)

To make types readable without a token, grant actions to the Public role in `bootstrap`, after the seed. `api::page.page` and `api::global.global` are placeholders: list only content types that exist in this project, because Strapi accepts unknown ones with no error.

```ts
const PUBLIC_ACTIONS = [
  'api::page.page.find', // collection type: find and findOne
  'api::page.page.findOne',
  'api::global.global.find', // single type: find only
];

const publicRole = await strapi.db
  .query('plugin::users-permissions.role')
  .findOne({ where: { type: 'public' } });

for (const action of PUBLIC_ACTIONS) {
  const exists = await strapi.db
    .query('plugin::users-permissions.permission')
    .findOne({ where: { action, role: publicRole.id } });
  if (!exists) {
    await strapi.db
      .query('plugin::users-permissions.permission')
      .create({ data: { action, role: publicRole.id } });
  }
}
```

If the user asks for more than reading (public `create`, `update` or `delete`, or public access to users), do it, and say in your summary what it exposes. For example: "anyone can create, edit and delete articles without a token", or "every user's email is publicly readable".

### Private API (token only)

If the content must not be public, leave the Public role closed and use a read-only API token. Save this as `scripts/api-token.js`:

```js
const fs = require('node:fs');
const { compileStrapi, createStrapi } = require('@strapi/strapi');

const NAME = 'setup-read-only';
const envWithoutToken = () =>
  fs.readFileSync('.env', 'utf8').replace(/^STRAPI_API_TOKEN=.*\n?/m, '');

(async () => {
  const app = await createStrapi(await compileStrapi()).load();
  const tokens = app.service('admin::api-token');
  const existing = await tokens.getByName(NAME);
  if (existing) await tokens.revoke(existing.id);

  if (process.argv[2] === 'create') {
    const { accessKey } = await tokens.create({
      kind: 'content-api',
      name: NAME,
      description: 'Created during project setup',
      type: 'read-only',
      lifespan: null,
    });
    fs.writeFileSync('.env', `${envWithoutToken().trimEnd()}\nSTRAPI_API_TOKEN=${accessKey}\n`);
  } else {
    fs.writeFileSync('.env', envWithoutToken());
  }
  process.exit(0);
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
```

Create the token. It goes to `.env`, never to the output:

```bash
npx --no strapi ts:generate-types && node scripts/api-token.js create
```

The token can read every content type. If a front end needs it, keep it, server-side only. Otherwise remove it once step 6 has passed: `node scripts/api-token.js delete`, then delete the script.

## 6. Start and verify

**Find a free port first.** If another app already uses 1337, Strapi can't start and your checks would query that other app:

```bash
PORT=1337
until curl -s -o /dev/null --max-time 2 "http://localhost:$PORT"; [ $? -eq 7 ]; do PORT=$((PORT+1)); done
echo "$PORT"
```

If it is not 1337, set `PORT` in `.env` to the free one. Never stop the other app.

**Start the server in the background.** `npm run develop` never exits, so don't run it in the foreground. Use your agent's background-run option if it has one, because a plain `&` may not survive the end of a tool call:

```bash
npm run develop > strapi.log 2>&1 &
```

**Wait for it, with a limit:**

```bash
PORT=$(grep '^PORT=' .env | cut -d= -f2)
ready=no
for i in $(seq 1 60); do
  grep -qE '\[ERROR\]|already used' strapi.log && break
  curl -sf "http://localhost:$PORT/_health" > /dev/null && { ready=yes; break; }
  sleep 2
done
[ "$ready" = yes ] && echo "Strapi is ready on port $PORT" || tail -n 30 strapi.log
```

If it is not ready, fix the error in the log, then start and wait again.

**Call the API** and show the response. Adapt the type, locale, slug and components to what you seeded. This example matches the seed in `references/v5-conventions.md`:

```bash
curl -sg "http://localhost:$PORT/api/pages?locale=fr&filters[slug][\$eq]=accueil&populate[seo]=true&populate[sections][on][sections.hero][populate]=*&populate[sections][on][sections.feature-grid][populate]=*&populate[sections][on][sections.testimonial]=true"
```

- Keep `-g`: without it, curl reads `[...]` as a URL pattern and prints nothing.
- An empty `data` is a failed check, not a success: look at the locale, the slug and the published status.
- **Private API:** add the token, and check that the same call without it returns 403.

  ```bash
  curl -sg -H "Authorization: Bearer $(grep '^STRAPI_API_TOKEN=' .env | cut -d= -f2-)" "http://localhost:$PORT/api/pages"
  ```

- **No content types:** check that `/_health` returns 204 and `/admin` returns 200.

A Strapi 5 response is flat: fields are directly on each item, with a `documentId`. There is no `data.attributes`.

## 7. Front end (only if asked)

If the user wants a website and names no framework, use Next.js (App Router, TypeScript) in a separate folder next to the Strapi project. Follow the "Front end" section of `references/v5-conventions.md`: read Strapi on the server, populate explicitly, keep tokens server-side, allow the Strapi host for images.

## Safety rules

- Do not deploy, and do not create or change anything on an external service (hosting, DNS, GitHub, Strapi Cloud, a third-party API), unless the user explicitly asked for it.
- Never write secrets (passwords, tokens, license keys) in code, in `.env.example`, in logs or in your summary. Keep them in `.env` and say where they are.
- Never delete files, a database or content that you did not create in this run.

## Special requests

### MySQL or PostgreSQL

SQLite is the default. If the user asks for another database from the start, pass `--dbclient=mysql` or `--dbclient=postgres` in step 1 with the other `--db...` flags. Leave out `--dbpassword` if the password is a real one, since npm can log the command line: create the project with SQLite and switch it as below.

To switch an existing project:

1. Install the driver: `npm install mysql2` or `npm install pg`.
2. Set `DATABASE_CLIENT`, `DATABASE_HOST`, `DATABASE_PORT`, `DATABASE_NAME`, `DATABASE_USERNAME` and `DATABASE_PASSWORD` in `.env`.
3. Create the admin user again with the fallback in step 1: it stayed in the SQLite database. The seed runs again by itself.

Content added by hand in SQLite does not move. Tell the user before switching if there is any.

Use the database server and credentials the user gave. If they gave none and Docker is running, start a local container for this project, with a generated password kept in `.env`, and say so in your summary. If there is no Docker, ask for the connection details.

### Pushing to GitHub

The project is created without a git repository. Run `git init` in the project folder, check with `git check-ignore .env` that `.env` is ignored, then commit. Create the remote repository as private unless the user said otherwise.

### Deploying to Strapi Cloud

`npm run deploy` needs an interactive login. This is a case where you stop: ask the user to run `npx strapi login` in the project folder, then continue. Before you deploy, list what the Public role can access and get the user's OK if anything other than reading is open. The local database and its admin user are not deployed, so the user creates an admin on the live site.

## Paid features

Review Workflows, Audit Logs, SSO, Content History and Releases need a paid Strapi license. Never ask for, invent or generate a license key. When the user asks for one of these:

- Say it requires a paid plan.
- Offer the free option when there is one. For an approval step: Draft & Publish plus custom admin roles (free since v4.8), where authors can create and edit but only an editor role can publish.

If the user gives you a license key, put it in `.env` as `STRAPI_LICENSE` and restart the server. Never repeat it, log it, or copy it anywhere else, including `.env.example` and your summary.

## Final summary

Tell the user:

- The Strapi version installed and how to start the project.
- The admin URL (`http://localhost:<port>/admin`), the admin email, and where the password is stored (`INITIAL_ADMIN_PASSWORD` in `.env`). Suggest changing it before going live. Never print it.
- What was modeled and seeded.
- What is readable or writable without a token.
- The choices you made, and anything you could not do.
