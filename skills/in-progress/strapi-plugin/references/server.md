# Server code patterns

All examples use a plugin with the ID `bookmarks` and a content-type `link`.
Replace both with the user's values. Files live in `server/src/` of the plugin.
Sources: https://docs.strapi.io/cms/plugins-development/server-api and the
pages it links to.

## Contents

- Entry file
- Content-types
- Services
- Controllers
- Routes
- Configuration
- Permissions
- Lifecycle

## Entry file

The Plugin SDK generates `server/src/index.ts`, which exports every part:
`register`, `bootstrap`, `destroy`, `config`, `controllers`, `routes`,
`services`, `contentTypes`, `policies`, `middlewares`. Each part has its own
folder with an `index.ts` that exports an object of named entries. Add new
entries to those `index.ts` files; do not change the entry file's shape.

## Content-types

One folder per content-type, named after its `singularName`:

```text
server/src/content-types/
  index.ts
  link/
    index.ts
    schema.json
```

`server/src/content-types/link/schema.json`:

```json
{
  "kind": "collectionType",
  "collectionName": "bookmarks_links",
  "info": {
    "singularName": "link",
    "pluralName": "links",
    "displayName": "Link"
  },
  "options": {
    "draftAndPublish": false
  },
  "attributes": {
    "title": { "type": "string", "required": true },
    "url": { "type": "string", "required": true }
  }
}
```

`server/src/content-types/link/index.ts`:

```typescript
import schema from './schema.json';

export default { schema };
```

`server/src/content-types/index.ts`:

```typescript
import link from './link';

export default {
  link, // the key equals info.singularName
};
```

Rules:

- The key in `content-types/index.ts` must equal `info.singularName`. Strapi
  builds the UID from the key: `plugin::bookmarks.link`. If they differ, the
  UID follows the key and the code becomes confusing.
- Prefix `collectionName` (the database table) with the plugin ID in snake_case,
  so it cannot collide with the app's tables or another plugin's.
- Keep `draftAndPublish: false` unless the user wants drafts. With drafts on,
  every query has to think about `status`.
- To hide a plugin content-type from the Content Manager and the Content-Type
  Builder, add `"pluginOptions": { "content-manager": { "visible": false },
  "content-type-builder": { "visible": false } }` to the schema.

## Services

Services hold the business logic and **every** database call. Use the Document
Service API (`strapi.documents(uid)`); never the v4 Entity Service
(`strapi.entityService`). Documents are identified by `documentId` (a string),
not by the numeric `id`.

`server/src/services/link.ts`:

```typescript
import type { Core } from '@strapi/strapi';

const UID = 'plugin::bookmarks.link';

const link = ({ strapi }: { strapi: Core.Strapi }) => ({
  async findMany(params: Record<string, unknown> = {}) {
    return strapi.documents(UID).findMany(params);
  },

  async findOne(documentId: string) {
    return strapi.documents(UID).findOne({ documentId });
  },

  async create(data: { title: string; url: string }) {
    return strapi.documents(UID).create({ data });
  },

  async update(documentId: string, data: Record<string, unknown>) {
    return strapi.documents(UID).update({ documentId, data });
  },

  async delete(documentId: string) {
    return strapi.documents(UID).delete({ documentId });
  },
});

export default link;
```

`server/src/services/index.ts`:

```typescript
import link from './link';

export default { link };
```

Document Service facts that agents often get wrong:

- `findMany` returns a plain array with no pagination metadata. Pair it with
  `count({ filters })` when the caller needs a total.
- There is no `findPage`. Paginate with `start` and `limit`.
- Relations, media and components are not returned unless you `populate` them.
- On a content-type with Draft & Publish, `findMany` returns drafts by default.
  Pass `status: 'published'` for published content.
- Docs: https://docs.strapi.io/cms/api/document-service

Validate input in the service, before writing. The admin UI's validation
protects nothing, because anyone with access can call the route directly.

## Controllers

Controllers are thin: read `ctx`, call one service, set the response. They are
factories that receive `{ strapi }`. The export key in `controllers/index.ts`
is the first half of a route's `handler` string.

`server/src/controllers/link.ts`:

```typescript
import type { Core } from '@strapi/strapi';

type LinkService = {
  findMany(params?: Record<string, unknown>): Promise<unknown[]>;
  findOne(documentId: string): Promise<unknown | null>;
  create(data: { title: string; url: string }): Promise<unknown>;
};

const UID = 'plugin::bookmarks.link';

const link = ({ strapi }: { strapi: Core.Strapi }) => {
  // Plugin services are typed as unknown in @strapi/types, so cast at the call site.
  const service = () => strapi.plugin('bookmarks').service('link') as LinkService;

  return {
    // Behind a Content API route: sanitize the query and the output.
    async find(ctx) {
      const schema = strapi.contentType(UID);
      const auth = ctx.state.auth;
      const query = await strapi.contentAPI.sanitize.query(ctx.query, schema, { auth });
      const links = await service().findMany(query);
      ctx.body = await strapi.contentAPI.sanitize.output(links, schema, { auth });
    },

    // Behind an admin route: the plugin's own admin page lists every link.
    async list(ctx) {
      ctx.body = await service().findMany();
    },

    async findOne(ctx) {
      const found = await service().findOne(ctx.params.documentId);
      if (!found) {
        return ctx.notFound('Link not found');
      }
      ctx.body = found;
    },

    async create(ctx) {
      const { title, url } = ctx.request.body ?? {};
      if (typeof title !== 'string' || typeof url !== 'string') {
        return ctx.badRequest('title and url are required strings');
      }
      ctx.status = 201;
      ctx.body = await service().create({ title, url });
    },
  };
};

export default link;
```

`server/src/controllers/index.ts`:

```typescript
import link from './link';

export default { link };
```

Rules:

- **Sanitize everything a Content API route returns.** Plugin controllers do not
  extend `createCoreController`, so `this.sanitizeQuery` and
  `this.sanitizeOutput` do not exist. Call `strapi.contentAPI.sanitize.query()`
  and `.output()` with the content-type schema and `ctx.state.auth`. Skipping it
  can return private fields.
- **Return errors the caller can act on.** Use `ctx.badRequest()`,
  `ctx.notFound()` or `ctx.forbidden()` with a message. Koa hides the message
  of any 5xx response, so `ctx.throw(500, message)` reaches the client as a bare
  "Internal Server Error". When an outside service fails, return 502 with a
  reason instead.

## Routes

The SDK generates the named router format: `routes/index.ts` exports an `admin`
router and a `content-api` router. Keep that format.

`server/src/routes/content-api/index.ts`:

```typescript
export default () => ({
  type: 'content-api',
  routes: [
    { method: 'GET', path: '/links', handler: 'link.find', config: { policies: [] } },
    { method: 'GET', path: '/links/:documentId', handler: 'link.findOne', config: { policies: [] } },
  ],
});
```

`server/src/routes/admin/index.ts`:

```typescript
export default () => ({
  type: 'admin',
  routes: [
    {
      method: 'GET',
      path: '/links',
      handler: 'link.list',
      config: {
        policies: [
          {
            name: 'admin::hasPermissions',
            config: { actions: ['plugin::bookmarks.links.manage'] },
          },
        ],
      },
    },
    {
      method: 'POST',
      path: '/links',
      handler: 'link.create',
      config: {
        policies: [
          {
            name: 'admin::hasPermissions',
            config: { actions: ['plugin::bookmarks.links.manage'] },
          },
        ],
      },
    },
  ],
});
```

Where each router is served:

| Router | Full path | Who can call it by default |
|---|---|---|
| `content-api` | `/api/<plugin-id>/<path>`, e.g. `/api/bookmarks/links` | Nobody until a role (Users & Permissions) or an API token is granted the action |
| `admin` | `/<plugin-id>/<path>`, e.g. `/bookmarks/links` | Any logged-in admin user, whatever their role |

Rules:

- **Keep `handler` a string**, `'<controller>.<action>'`. Strapi generates the
  auth scope for string handlers only.
- **Never set `auth: false` on an admin route.** It opens the route to anyone.
- **Set `auth: false` on a Content API route only when the user explicitly asks
  for a public endpoint.** Otherwise tell them to grant the action to a role.
- **Admin routes do not need `admin::isAuthenticatedAdmin`**: they already
  require a logged-in admin. To limit a route to some roles, add
  `admin::hasPermissions` (see Permissions).
- Policy and middleware parameters go in `config`, never `options`: routes do
  not read `options`.
- Refer to a plugin policy by its full name, `plugin::<plugin-id>.<policy>`.
- Remove the SDK's sample route (`GET /` → `controller.index`) and its sample
  `controller` and `service` once the plugin has real ones.

## Configuration

`server/src/config/index.ts` exports a `default` and a `validator`. Strapi
deep-merges the default with the user's `config/plugins` entry, then runs the
validator before the plugin loads.

`server/src/config/index.ts`:

```typescript
export default {
  // A function, so values can come from environment variables.
  default: ({ env }) => ({
    maxLinks: env.int('BOOKMARKS_MAX_LINKS', 100),
  }),
  validator(config: { maxLinks?: unknown }) {
    if (typeof config.maxLinks !== 'number' || config.maxLinks < 1) {
      throw new Error('bookmarks: "maxLinks" must be a positive number');
    }
  },
};
```

The user overrides it in the app's `config/plugins.ts`:

```typescript
export default () => ({
  bookmarks: {
    enabled: true,
    config: { maxLinks: 500 },
  },
});
```

Rules:

- Give every option a default, so the plugin works with no config.
- Read config inside service methods, not at module load:
  `strapi.plugin('bookmarks').config('maxLinks')`. At load time the user's
  overrides are not merged yet.
- Secrets (API keys, tokens) come from environment variables through `env()`.
  Never write a real secret as a default.
- Validator messages name the plugin and the option, so the person starting the
  app knows what to fix.

## Permissions

A permission has three parts. A permission that is registered but not checked
on a route protects nothing.

1. **Register the action** in `bootstrap.ts`.

`server/src/bootstrap.ts`:

```typescript
import type { Core } from '@strapi/strapi';

const bootstrap = async ({ strapi }: { strapi: Core.Strapi }) => {
  await strapi.admin.services.permission.actionProvider.registerMany([
    {
      section: 'plugins',
      displayName: 'Manage links',
      uid: 'links.manage',
      pluginName: 'bookmarks',
    },
  ]);
};

export default bootstrap;
```

The action's full name is `plugin::<pluginName>.<uid>`:
`plugin::bookmarks.links.manage`. Roles get it under Settings → Administration
Panel → Roles → Plugins.

2. **Check it on every admin route** that reads or changes the protected data,
   with the `admin::hasPermissions` policy (see Routes). If `actions` lists
   several actions, the user needs all of them; otherwise Strapi returns 403.
   Do not use `admin::hasPermissions` on a route with `auth: false`.

3. **Hide the UI** for users without it: see `references/admin.md` →
   Permissions. Hiding the UI alone protects nothing.

## Lifecycle

| Function | Runs | Use it for |
|---|---|---|
| `register({ strapi })` | Before the database and routes are ready | Registering things other code looks up at startup: a custom field (`strapi.customFields.register`), Document Service middlewares (`strapi.documents.use`), MCP tools |
| `bootstrap({ strapi })` | After everything is loaded | Registering permissions, seeding data, starting cron jobs |
| `destroy({ strapi })` | On shutdown | Closing connections and timers the plugin opened |

To react to content changes (the v5 replacement for most v4 lifecycle hooks),
register a Document Service middleware in `register()`:
https://docs.strapi.io/cms/api/document-service/middlewares
