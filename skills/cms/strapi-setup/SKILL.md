---
name: strapi-setup
description: Create, configure and run a new Strapi 5 project end to end with no human step (project creation, admin user, content types, locales, seed content, public API, optional Next.js front end). Use when asked to start, scaffold or bootstrap a Strapi project or backend. Requires Strapi 5.
---

# Strapi 5 project setup

Use this skill to go from an empty folder to a running Strapi 5 project that answers on its REST API. Follow the steps in order. Never stop to ask the user: Strapi can be set up fully from the command line. Make reasonable choices and list them in your final summary.

## Quick reference

| Task | Where to look |
| --- | --- |
| Create the project, admin user, locales, permissions, start | This file, steps 1 to 7 |
| Content types, components, dynamic zones, relations, i18n fields | `references/content-modeling.md` |
| Seeding, Document Service, REST queries, populate | `references/v5-conventions.md` |
| Next.js front end | `references/v5-conventions.md`, section "Front end" |
| A paid feature is requested | "Paid features" below |

## Common gotchas (read before you start)

- **Strapi 5 is not Strapi 4.** Responses are flat (`data.title`, not `data.attributes.title`), entries are identified by `documentId`, and server code uses `strapi.documents(uid)`, not the Entity Service. See `references/v5-conventions.md`.
- **Nothing is populated by default**, and `populate=*` goes one level deep only. Dynamic zones need the `on` syntax, one fragment per component.
- **Create locales before seeding** localized content, or the seed fails for those locales.
- **Every content type needs its route, controller and service files**, or its API returns 404.
- **The REST API is closed by default.** Open only what the user asked for (step 6).

## Project structure

```
my-project/
├── config/                  # database, server, admin, plugins
├── src/
│   ├── index.ts             # register() and bootstrap(): locales, permissions, seed
│   ├── api/
│   │   └── page/
│   │       ├── content-types/page/schema.json
│   │       ├── controllers/page.ts
│   │       ├── routes/page.ts
│   │       └── services/page.ts
│   └── components/
│       ├── shared/button.json
│       └── sections/hero.json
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

## 1. Create the project

Use the latest Strapi 5 release and no prompt. Check the flags first, they can change between releases:

```bash
npx create-strapi@latest --help
```

Typical non-interactive command (SQLite, TypeScript, no example data, no Cloud login):

```bash
npx create-strapi@latest my-project --non-interactive --skip-cloud --dbclient=sqlite --typescript --no-example --no-git-init --use-npm
```

- Do not start the server with a command that waits forever in the foreground. Start it in the background and poll it (step 7).
- If a prompt still appears, rerun with the missing flag rather than answering by hand.
- Check the installed version: `npm ls @strapi/strapi` must show 5.x.

## 2. Create the first admin user without the browser

```bash
cd my-project
npm run strapi admin:create-user -- --firstname=Admin --lastname=User --email=admin@example.com --password='Admin12345!'
```

The password needs at least 8 characters, one uppercase letter and one number. Tell the user the credentials in your final summary.

## 3. Model the content

Write schema files directly (faster and more reproducible than the admin panel). See `references/content-modeling.md`:

- Collection and single types: `src/api/<name>/content-types/<name>/schema.json`
- Components: `src/components/<category>/<name>.json`
- Route, controller and service files for every new content type, using the core factories.

## 4. Add locales (if the project is multilingual)

i18n is built into Strapi 5. English (`en`) exists by default. Create other locales in the bootstrap function (`src/index.ts`), before seeding:

```ts
const locales = strapi.plugin('i18n').service('locales');
for (const [code, name] of [['fr', 'French (fr)'], ['de', 'German (de)']]) {
  if (!(await locales.findByCode(code))) {
    await locales.create({ code, name });
  }
}
```

## 5. Seed content

Seed in `bootstrap` with the Document Service API, only when the collection is empty, so restarts do not duplicate content. See the seeding pattern in `references/v5-conventions.md`. Create the default locale first, then add each other locale to the same `documentId`. Use `status: 'published'` when content must be live.

## 6. Open the public API (only what was asked)

To make a type readable without a token, grant `find` and `findOne` to the Public role in `bootstrap`:

```ts
const publicRole = await strapi.db
  .query('plugin::users-permissions.role')
  .findOne({ where: { type: 'public' } });

for (const action of ['api::page.page.find', 'api::page.page.findOne']) {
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

If the user wants content readable only with a token, do not open the Public role. Create a read-only API token instead and keep it server-side.

## 7. Start and verify

```bash
npm run develop > strapi.log 2>&1 &
# wait until the server answers
until curl -s http://localhost:1337/_health > /dev/null; do sleep 2; done
```

Then call the API and show the response, for example:

```bash
curl -s "http://localhost:1337/api/pages?locale=fr&filters[slug][\$eq]=home&populate[sections][on][sections.hero][populate]=*"
```

A Strapi 5 response is flat: fields are directly on each item, with a `documentId`. There is no `data.attributes`.

## 8. Front end (only if asked)

If the user wants a website and names no framework, use Next.js (App Router, TypeScript) in a separate folder next to the Strapi project. Follow the "Front end" section of `references/v5-conventions.md`: read Strapi on the server, populate explicitly, keep tokens server-side, allow the Strapi host for images.

## Safety rules

- Do not deploy, and do not create or change anything on an external service (hosting, DNS, Strapi Cloud, a third-party API), unless the user explicitly asked for it.
- Never write secrets in code or in your summary. Keep them in `.env`.

## Paid features

Review Workflows, Audit Logs, SSO, Content History and Releases need a paid Strapi license. Never ask for, invent or generate a license key. When the user asks for one of these:

- Say it requires a paid plan.
- Offer the free option when there is one. For an approval step: Draft & Publish plus custom admin roles (free since v4.8), where authors can create and edit but only an editor role can publish.

## Final summary

Tell the user: the Strapi version installed, how to start the project, the admin URL (http://localhost:1337/admin) and credentials, what was modeled and seeded, the choices you made, and anything you could not do.
