# Strapi 5 conventions (and the Strapi 4 patterns to avoid)

## Avoid these Strapi 4 patterns

| Strapi 4 (do not use) | Strapi 5 (use) |
| --- | --- |
| `response.data.attributes.title` | `response.data.title` (flat fields) |
| `id` to fetch or update an entry | `documentId` |
| `strapi.entityService.findMany(...)` | `strapi.documents(uid).findMany(...)` |
| `publicationState=preview` | `status=draft` (default is `published`) |
| `populate=deep` plugins or `populate=*` expecting nested data | Explicit populate per relation, component and dynamic zone |

## Document Service API (code running inside Strapi)

```ts
const pages = strapi.documents('api::page.page');

// Never write 'en' by name: the default locale can be another one
const locale = await strapi.plugin('i18n').service('locales').getDefaultLocale();

const home = await pages.create({
  locale,
  status: 'published',
  data: { title: 'Home', slug: 'home' },
});

// Add the French version to the same document
await pages.update({
  documentId: home.documentId,
  locale: 'fr',
  status: 'published',
  data: { title: 'Accueil', slug: 'accueil' },
});
```

## Seeding

Keep the `defineApp` wrapper that `create-strapi` generates in `src/index.ts`: it gives `strapi` its type. With a plain exported object, the TypeScript build fails and the server never starts. In an older project without `defineApp`, keep the existing export and write `bootstrap({ strapi }: { strapi: Core.Strapi })`.

Follow this order: locales, seed, public permissions. The examples use the schemas in `content-modeling.md`: replace them with the project's own types.

```ts
import { defineApp } from '@strapi/strapi';
import type { Core, Modules } from '@strapi/strapi';

// Seed data kept in a variable needs this type, or it does not compile
type PageInput = Modules.Documents.Params.Data.Input<'api::page.page'>;

async function seed(strapi: Core.Strapi) {
  const locale = await strapi.plugin('i18n').service('locales').getDefaultLocale();
  const pages = strapi.documents('api::page.page');

  // One guard per seeded type
  if ((await pages.count({ locale })) === 0) {
    const home: PageInput = {
      title: 'Home',
      slug: 'home',
      seo: { metaTitle: 'Home', metaDescription: 'Welcome to our site' },
      sections: [
        { __component: 'sections.hero', title: 'Welcome', cta: { label: 'Start', url: '/start' } },
        { __component: 'sections.feature-grid', title: 'Features', features: [{ title: 'Fast' }, { title: 'Open' }] },
        { __component: 'sections.testimonial', quote: 'It just works.', author: 'Ada' },
      ],
    };
    const accueil: PageInput = {
      title: 'Accueil',
      slug: 'accueil',
      seo: { metaTitle: 'Accueil', metaDescription: 'Bienvenue sur notre site' },
      sections: [
        { __component: 'sections.hero', title: 'Bienvenue', cta: { label: 'Commencer', url: '/start' } },
        { __component: 'sections.feature-grid', title: 'Fonctionnalités', features: [{ title: 'Rapide' }, { title: 'Ouvert' }] },
        { __component: 'sections.testimonial', quote: 'Ça marche, tout simplement.', author: 'Ada' },
      ],
    };
    const { documentId } = await pages.create({ locale, status: 'published', data: home });
    await pages.update({ documentId, locale: 'fr', status: 'published', data: accueil });
  }
}

export default defineApp({
  register() {},
  async bootstrap({ strapi }) {
    // 1. locales (SKILL.md, step 3)
    await seed(strapi); // 2. seed
    // 3. public permissions (SKILL.md, step 5)
  },
});
```

If a seed fails halfway, its guard finds the first entries and skips the rest on the next start. Delete the partial entries that your seed created, then start again.

### Single type

It has one document, so guard with `findFirst`:

```ts
const globals = strapi.documents('api::global.global');
if (!(await globals.findFirst({ locale }))) {
  await globals.create({ locale, status: 'published', data: { siteName: 'My site' } });
}
```

### Media

Put the files in `seed-assets/` at the project root. Use the images the user gave, or simple ones you create. The guard on the file name avoids a new upload at each restart:

```ts
import fs from 'node:fs';
import path from 'node:path';

async function uploadOnce(strapi: Core.Strapi, fileName: string, mimetype: string, alternativeText: string) {
  const existing = await strapi.db
    .query('plugin::upload.file')
    .findOne({ where: { name: fileName } });
  if (existing) return existing;

  const filepath = path.join(strapi.dirs.app.root, 'seed-assets', fileName);
  const [file] = await strapi.plugin('upload').service('upload').upload({
    data: { fileInfo: { name: fileName, alternativeText } },
    files: { filepath, originalFilename: fileName, mimetype, size: fs.statSync(filepath).size },
  });
  return file;
}
```

A media field takes the file's `id`, not a `documentId`.

### Relations and blocks

A relation takes the `documentId` of the target, so create the target first. This example assumes an Author with `name` and `photo`, and an Article with `title`, `slug`, `body` (blocks), `cover` and `author`:

```ts
type ArticleInput = Modules.Documents.Params.Data.Input<'api::article.article'>;

if ((await strapi.documents('api::article.article').count({ locale })) === 0) {
  const photo = await uploadOnce(strapi, 'ada.png', 'image/png', 'Portrait of Ada');
  const author = await strapi.documents('api::author.author').create({
    status: 'published',
    data: { name: 'Ada', photo: photo.id },
  });
  const article: ArticleInput = {
    title: 'First article',
    slug: 'first-article',
    cover: photo.id,
    author: author.documentId,
    // `as const` is required: without it, TypeScript rejects the blocks
    body: [{ type: 'paragraph' as const, children: [{ type: 'text' as const, text: 'Hello.' }] }],
  };
  await strapi.documents('api::article.article').create({ locale, status: 'published', data: article });
}
```

## REST API

- Collection: `GET /api/pages`, one document: `GET /api/pages/:documentId`, single type: `GET /api/global`.
- Locale: `?locale=fr`. Drafts: `?status=draft` (needs a token with draft access).
- Filters: `?filters[slug][$eq]=home`.

### Populate

Nothing is populated by default. `populate=*` only goes one level deep.

Relations and components:

```
?populate[seo]=true&populate[author]=true
```

Nested, for example the photo of an article's author:

```
?populate[author][populate][photo]=true
```

A relation is missing from the response, with no error, when the caller can't read its target: the Public role or the token also needs `find` on that type.

Dynamic zone with nested components, one fragment per component (`on`). List every component you need: those not listed are dropped from the response, with no error.

```
?populate[sections][on][sections.hero][populate][cta]=true
&populate[sections][on][sections.feature-grid][populate][features]=true
&populate[sections][on][sections.testimonial]=true
```

From JavaScript, build it with `qs`:

```ts
import qs from 'qs';
const query = qs.stringify({
  locale: 'fr',
  filters: { slug: { $eq: 'accueil' } },
  populate: {
    seo: true,
    sections: {
      on: {
        'sections.hero': { populate: { cta: true, image: true } },
        'sections.feature-grid': { populate: { features: true } },
        'sections.testimonial': true,
      },
    },
  },
}, { encodeValuesOnly: true });
const res = await fetch(`${STRAPI_URL}/api/pages?${query}`);
const { data } = await res.json(); // data[0].title, data[0].sections
```

## Front end (Next.js by default)

- Read Strapi from server components or route handlers. Keep any API token server-side (never in a `NEXT_PUBLIC_` variable).
- Media URLs are relative (`/uploads/...`): prefix them with the Strapi URL and allow the host in `next.config` images.
- Use the flat v5 response shape everywhere in the data layer.
