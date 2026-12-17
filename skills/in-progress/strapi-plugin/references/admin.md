# Admin code patterns

All examples use a plugin with the ID `bookmarks`. Replace it with the user's
plugin ID. Files live in `admin/src/` of the plugin. Sources:
https://docs.strapi.io/cms/plugins-development/admin-panel-api and the pages it
links to.

## Contents

- Entry file
- Calling the plugin's API
- Admin page
- Settings page
- Permissions
- Translations
- Other extension points

## Entry file

The Plugin SDK generates `admin/src/index.ts` with `register` (adds a menu link
and registers the plugin) and `registerTrads` (loads translations). Add new
links in `register`. Add links to settings sections Strapi already has in
`bootstrap`.

The SDK also generates `pluginId.ts` (`PLUGIN_ID`), `utils/getTranslation.ts`,
`components/PluginIcon.tsx`, `components/Initializer.tsx`, and
`pages/App.tsx` with `pages/HomePage.tsx`. Reuse them.

## Calling the plugin's API

Use the admin fetch client from `@strapi/strapi/admin`. It adds the logged-in
admin's token and refreshes it on a 401. Never use raw `fetch` or axios for the
plugin's own routes.

- Inside a React component: `useFetchClient()`. It cancels requests when the
  component unmounts.
- Anywhere else: `getFetchClient()`.

Both return `get`, `post`, `put` and `del` (not `delete`). Each resolves to
`{ data }`, the parsed JSON body. Pass the response type, as in
`get<Link[]>(...)`: without it, `data` is `unknown` and the typecheck fails. Admin routes are called by their path without
`/api`: a route `GET /links` in the plugin `bookmarks` is `get('/bookmarks/links')`.

`admin/src/api.ts`:

```typescript
import { getFetchClient } from '@strapi/strapi/admin';

import { PLUGIN_ID } from './pluginId';

export type Link = { documentId: string; title: string; url: string };

export const listLinks = async (): Promise<Link[]> => {
  const { get } = getFetchClient();
  const { data } = await get<Link[]>(`/${PLUGIN_ID}/links`);
  return data;
};

export const createLink = async (link: { title: string; url: string }): Promise<Link> => {
  const { post } = getFetchClient();
  const { data } = await post<Link>(`/${PLUGIN_ID}/links`, link);
  return data;
};
```

## Admin page

The SDK's menu link already opens `pages/App.tsx`, which routes to
`HomePage.tsx`. Build the page there with `@strapi/design-system` components and
`Layouts` and `Page` from `@strapi/strapi/admin`.

`admin/src/pages/HomePage.tsx`:

```tsx
import { useEffect, useState } from 'react';
import { Box, Typography } from '@strapi/design-system';
import { Layouts, Page, useFetchClient } from '@strapi/strapi/admin';
import { useIntl } from 'react-intl';

import { PLUGIN_ID } from '../pluginId';
import { getTranslation } from '../utils/getTranslation';

type Link = { documentId: string; title: string; url: string };

const HomePage = () => {
  const { formatMessage } = useIntl();
  const { get } = useFetchClient();
  const [links, setLinks] = useState<Link[] | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    get<Link[]>(`/${PLUGIN_ID}/links`)
      .then(({ data }) => setLinks(data))
      .catch(() => setError(true));
  }, [get]);

  if (error) return <Page.Error />;
  if (!links) return <Page.Loading />;

  return (
    <Page.Main>
      <Layouts.Header title={formatMessage({ id: getTranslation('plugin.name'), defaultMessage: 'Bookmarks' })} />
      <Layouts.Content>
        {links.map((link) => (
          <Box key={link.documentId} paddingBottom={2}>
            <Typography>{link.title}</Typography>
          </Box>
        ))}
      </Layouts.Content>
    </Page.Main>
  );
};

export { HomePage };
```

Rules:

- Lay out pages with Design System components and their props (`padding`,
  `gap`, `background`), not inline `style`.
- Use `Page.Loading` and `Page.Error` for the loading and error states.
- A page module referenced by a menu link's `Component` must have a **default**
  export: `Component: () => import('./pages/App')`.

## Settings page

Use `addSettingsLink`. The deprecated `createSettingSection` and
`addSettingsLinks` still work but new code must not use them.

A new section of its own, in `register`:

```typescript
app.addSettingsLink(
  {
    id: PLUGIN_ID,
    intlLabel: { id: `${PLUGIN_ID}.settings.section`, defaultMessage: 'Bookmarks' },
  },
  [
    {
      id: 'general',
      to: `${PLUGIN_ID}/general`, // relative to /settings, no "settings/" prefix
      intlLabel: { id: `${PLUGIN_ID}.settings.general`, defaultMessage: 'General' },
      Component: () => import('./pages/Settings'),
      permissions: [],
    },
  ],
);
```

A link in a section Strapi already has (for example `global`), in `bootstrap`:

```typescript
bootstrap(app) {
  app.addSettingsLink('global', {
    id: PLUGIN_ID,
    to: PLUGIN_ID,
    intlLabel: { id: `${PLUGIN_ID}.settings.link`, defaultMessage: 'Bookmarks' },
    Component: () => import('./pages/Settings'),
    permissions: [],
  });
},
```

Settings a user changes at runtime are stored by the plugin, usually through an
admin route and the plugin store (`strapi.store({ type: 'plugin', name:
PLUGIN_ID })`) or a plugin content-type. Values that only change between
deployments belong in the plugin configuration instead (`references/server.md`
→ Configuration).

## Permissions

The server side (registering the action and checking it on routes) is in
`references/server.md` → Permissions. The admin side only hides UI.

`admin/src/permissions.ts`:

```typescript
export const PERMISSIONS = {
  manage: [{ action: 'plugin::bookmarks.links.manage', subject: null }],
};
```

Protect a page:

```tsx
import { Page } from '@strapi/strapi/admin';

import { PERMISSIONS } from '../permissions';

const ProtectedHomePage = () => (
  <Page.Protect permissions={PERMISSIONS.manage}>
    <HomePage />
  </Page.Protect>
);
```

Hide the menu link from users without the permission: pass
`permissions: PERMISSIONS.manage` to `addMenuLink`.

Show or hide a part of a page with `useRBAC`:

```tsx
import { useRBAC } from '@strapi/strapi/admin';

const { allowedActions: { canManage } } = useRBAC(PERMISSIONS);
```

`useRBAC` turns each key of the object into `can<Key>`.

## Translations

Put every label in `admin/src/translations/en.json` without the plugin prefix:

```json
{
  "plugin.name": "Bookmarks",
  "settings.general": "General"
}
```

Read it with `formatMessage({ id: getTranslation('plugin.name'), defaultMessage: 'Bookmarks' })`.
The SDK's `registerTrads` adds the `<plugin-id>.` prefix when it loads the file,
so keys from different plugins never collide. Labels passed to `intlLabel` use
the full prefixed id (`${PLUGIN_ID}.plugin.name`).

## Other extension points

Use these only when the user asks for them. Read the docs page first.

| Goal | API | Docs |
|---|---|---|
| A panel or action in the Content Manager edit view | `addEditViewSidePanel`, `addDocumentAction`, `addDocumentHeaderAction`, `addBulkAction` | https://docs.strapi.io/cms/plugins-development/content-manager-apis |
| A component in a predefined admin area | `getPlugin('content-manager').injectComponent()` | https://docs.strapi.io/cms/plugins-development/admin-injection-zones |
| Reuse the Media Library dialog | `useStrapiApp` component registry | https://docs.strapi.io/cms/plugins-development/guides/reuse-admin-panel-components |
| Tools for Strapi's MCP server | `strapi.ai.mcp` in `register()` | https://docs.strapi.io/cms/plugins-development/extend-mcp-server |
