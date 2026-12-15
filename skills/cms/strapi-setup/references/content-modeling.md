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

Same structure with `"kind": "singleType"`. Its REST route is singular: `GET /api/global`.

## Localization (i18n)

- Turn it on for the type: `"pluginOptions": { "i18n": { "localized": true } }` at the root.
- Then choose per field: `localized: true` for text that is translated, `false` for values shared by all locales (a name, a price).

## Components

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

The component UID is `<category>.<file name>`, here `shared.button`.

Nested and repeatable components, `src/components/sections/feature-grid.json`:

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
"image": { "type": "media", "multiple": false, "allowedTypes": ["images"] }
```

## After changing schemas

Restart the server (`npm run develop` reloads automatically in development). Types are regenerated at startup.
