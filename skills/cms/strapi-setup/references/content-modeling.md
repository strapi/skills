# Content modeling in Strapi 5 (schema files)

## Collection type

`src/api/page/content-types/page/schema.json`

```json
{
  "kind": "collectionType",
  "collectionName": "pages",
  "info": { "singularName": "page", "pluralName": "pages", "displayName": "Page" },
  "options": { "draftAndPublish": true },
  "pluginOptions": { "i18n": { "localized": true } },
  "attributes": {
    "title": { "type": "string", "required": true, "pluginOptions": { "i18n": { "localized": true } } },
    "slug": { "type": "uid", "targetField": "title", "pluginOptions": { "i18n": { "localized": true } } },
    "seo": { "type": "component", "component": "shared.seo", "repeatable": false, "pluginOptions": { "i18n": { "localized": true } } },
    "sections": {
      "type": "dynamiczone",
      "components": ["sections.hero", "sections.feature-grid", "sections.testimonial"],
      "pluginOptions": { "i18n": { "localized": true } }
    }
  }
}
```

Every content type also needs these three files (core factories):

```ts
// src/api/page/routes/page.ts
import { factories } from '@strapi/strapi';
export default factories.createCoreRouter('api::page.page');

// src/api/page/controllers/page.ts
import { factories } from '@strapi/strapi';
export default factories.createCoreController('api::page.page');

// src/api/page/services/page.ts
import { factories } from '@strapi/strapi';
export default factories.createCoreService('api::page.page');
```

## Single type

Same structure with `"kind": "singleType"`, and the same three files. Its REST route is singular: `GET /api/global`. It has no `findOne` action, only `find`.

`src/api/global/content-types/global/schema.json`

```json
{
  "kind": "singleType",
  "collectionName": "globals",
  "info": { "singularName": "global", "pluralName": "globals", "displayName": "Global" },
  "options": { "draftAndPublish": true },
  "pluginOptions": { "i18n": { "localized": true } },
  "attributes": {
    "siteName": { "type": "string", "pluginOptions": { "i18n": { "localized": true } } }
  }
}
```

## Localization (i18n)

- Turn it on for the type: `"pluginOptions": { "i18n": { "localized": true } }` at the root.
- Then choose per field: `localized: true` for text that is translated, `false` for values shared by all locales (a name, a price).

## Components

The component UID is `<category>.<file name>`: `src/components/shared/button.json` is `shared.button`. These are all the components used by the Page example and by the seed and populate examples in `v5-conventions.md`.

`src/components/shared/button.json`

```json
{
  "collectionName": "components_shared_buttons",
  "info": { "displayName": "Button" },
  "attributes": {
    "label": { "type": "string" },
    "url": { "type": "string" }
  }
}
```

`src/components/shared/seo.json`

```json
{
  "collectionName": "components_shared_seos",
  "info": { "displayName": "SEO" },
  "attributes": {
    "metaTitle": { "type": "string" },
    "metaDescription": { "type": "text" }
  }
}
```

`src/components/shared/feature.json`

```json
{
  "collectionName": "components_shared_features",
  "info": { "displayName": "Feature" },
  "attributes": {
    "title": { "type": "string" },
    "description": { "type": "text" }
  }
}
```

`src/components/sections/hero.json` (nested component and media)

```json
{
  "collectionName": "components_sections_heroes",
  "info": { "displayName": "Hero" },
  "attributes": {
    "title": { "type": "string" },
    "text": { "type": "text" },
    "image": { "type": "media", "multiple": false, "allowedTypes": ["images"] },
    "cta": { "type": "component", "component": "shared.button", "repeatable": false }
  }
}
```

`src/components/sections/feature-grid.json` (nested and repeatable component)

```json
{
  "collectionName": "components_sections_feature_grids",
  "info": { "displayName": "Feature grid" },
  "attributes": {
    "title": { "type": "string" },
    "features": { "type": "component", "component": "shared.feature", "repeatable": true }
  }
}
```

`src/components/sections/testimonial.json`

```json
{
  "collectionName": "components_sections_testimonials",
  "info": { "displayName": "Testimonial" },
  "attributes": {
    "quote": { "type": "text" },
    "author": { "type": "string" }
  }
}
```

## Dynamic zone

An attribute of type `dynamiczone` with the list of allowed component UIDs (see the Page example). Each item stored in it carries a `__component` key with its UID.

## Relations

```json
"author": { "type": "relation", "relation": "manyToOne", "target": "api::author.author", "inversedBy": "articles" }
```

and on Author:

```json
"articles": { "type": "relation", "relation": "oneToMany", "target": "api::article.article", "mappedBy": "author" }
```

## Media

```json
"cover": { "type": "media", "multiple": false, "allowedTypes": ["images"] }
```

## Long text: `blocks` or `richtext`

```json
"body": { "type": "blocks" }
```

- `blocks` (default choice): structured JSON, edited in a visual editor. Render it with `@strapi/blocks-react-renderer`.
- `richtext`: a Markdown string. Use it when the user wants Markdown or already has Markdown content.

To fill relations, media, blocks and single types, see "Seeding" in `v5-conventions.md`.

## After changing schemas

Restart the server (`npm run develop` reloads automatically in development). Types are regenerated at startup. Before running any other command that loads Strapi (`admin:create-user`, a custom script), run `npx --no strapi ts:generate-types`, or typed seed code does not compile.
