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

// Create in the default locale, published
const home = await pages.create({
  locale: 'en',
  status: 'published',
  data: {
    title: 'Home',
    slug: 'home',
    sections: [
      { __component: 'sections.hero', title: 'Welcome', cta: { label: 'Start', url: '/start' } },
      { __component: 'sections.feature-grid', title: 'Features', features: [{ title: 'Fast' }, { title: 'Open' }, { title: 'Flexible' }] },
    ],
  },
});

// Add the French version to the same document
await pages.update({
  documentId: home.documentId,
  locale: 'fr',
  status: 'published',
  data: { title: 'Accueil', slug: 'accueil', sections: [ /* same structure, translated */ ] },
});
```

Idempotent seeding in `src/index.ts`:

```ts
export default {
  register() {},
  async bootstrap({ strapi }) {
    // 1. locales, 2. public permissions, then:
    const count = await strapi.documents('api::page.page').count({ locale: 'en' });
    if (count === 0) {
      // create content here
    }
  },
};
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

Dynamic zone with nested components, one fragment per component (`on`):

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
  filters: { slug: { $eq: 'home' } },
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
