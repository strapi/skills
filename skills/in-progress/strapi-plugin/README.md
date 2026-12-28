# Strapi Plugin Skill

An agent skill that builds Strapi 5 plugins the way the Strapi documentation recommends. It works with any agent that loads `SKILL.md` skills (Claude Code, Cursor, Codex and others).

## What it does

1. Asks what the plugin does, its plugin ID, where it lives, and which parts it needs.
2. Checks the plugin ID, names and paths before it creates any file or runs any command.
3. Scaffolds the plugin with the official Plugin SDK (`npx @strapi/sdk-plugin@6 init --silent`), after you agree.
4. Adds only the parts you chose:
   - plugin content-types;
   - services that use the Document Service API;
   - thin controllers that sanitize Content API output;
   - admin and Content API routes;
   - plugin configuration with defaults and validation;
   - admin permissions, checked on routes and pages;
   - admin pages and settings links.
5. Hands custom fields to the [strapi-custom-field](https://github.com/strapi/skills/tree/main/skills/cms/strapi-custom-field) skill.
6. Registers the plugin in your app, typechecks, builds and verifies it.
7. Runs a security checklist and summarizes the routes, content-types and next steps.

The code patterns are in `references/server.md` and `references/admin.md`. Each one follows a page of the [Strapi plugin development docs](https://docs.strapi.io/cms/plugins-development/developing-plugins).

## Install

```bash
npx skills add https://github.com/strapi/skills/tree/main/skills/in-progress/strapi-plugin
```

For custom fields, also install the custom field skill:

```bash
npx skills add strapi/skills --skill strapi-custom-field
```

## Usage

Describe the plugin to your agent:

```text
Create a Strapi plugin that stores bookmarks and lists them on an admin page
```

```text
Add a settings page and a Content API route to my reviews plugin
```

## Tests

The `test/` folder is for developing the skill. The agent never reads it, and an installed copy works without it. See [test/README.md](test/README.md).

## Requirements

- Strapi 5
- Node.js 20 or later
- Network access to npm for the Plugin SDK
