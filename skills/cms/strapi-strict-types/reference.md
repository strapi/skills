# Strict types — reference

Last verified against: `@strapi/strapi@0.0.0-experimental.6d1aabc3abcd248506b8fc7701581af15da28a56` (strict on, `tsc --noEmit` exit 0). The later build `0.0.0-experimental.8d7fb16675cec16b2c552ee2ce4a8c0245cf49e2` only changes the `strictTypes` JSDoc. The `createCoreRouter` check and the `AppPolicies` / `AppMiddlewares` declaration (SKILL.md Step 4c) are verified on `0.0.0-experimental.09b95baa1be268840ddc6621a6b9507a953645ae` (`tsc --noEmit` and `strapi build` pass).

Source of truth: the strict types docs pages (see SKILL.md → Docs). Update this file in the same pass as them.

## Error catalogue

| Code / message | Cause | Fix |
| --- | --- | --- |
| `ValidationError: Invalid config.typescript.strictTypes value: "yes". Expected boolean (true or false).` | `strictTypes` is not a boolean (fails type generation and `strapi develop`) | `true` or `false` |
| No strict error + `[WARN] (Typegen) typescript.strictTypes is on, but tsconfig.json leaves out types/generated/…` | `tsconfig.json` excludes `types/generated/**`; the program type-checks without strict types | remove it from `exclude` |
| `TS2571: Object is of type 'unknown'`, `TS18046`, `TS2339` on an app lookup | misspelled UID, or types not regenerated after creating the module | fix the name, run `ts:generate-types` |
| Same codes on a plugin lookup | plugin publishes no contracts: local plugins (`src/plugins/*`), most third-party plugins, Users & Permissions services | type argument: `strapi.plugin(name).service<T>(service)` |
| `TS18046: 'strapi.config.server' is of type 'unknown'` | direct config reads are `unknown` | `strapi.config.get('server.url')` |
| `TS2344` on `satisfies Core.ServiceFactory<uid>` / `Core.ControllerFactory<uid>` | no `ServiceContract` / `ControllerContract` export: type generation registered the factory's return type | export the contract type from the module |
| `TS2339: Property '…' does not exist on type 'never'` on a licensed service | feature missing from `licensedFeatures`: contract typed `undefined`, `?.` / `if` narrows to `never` | add the feature if the license has it, or remove the code |
| `TS2820` on a permission action ID or licensed feature | typo or undeclared action | fix the name (TS suggests one), or declare actions with `Core.PermissionActionsOf` |
| `registerMany()` does not compile | actions list not `as const` | add `as const` |
| `TS18047: '…' is possibly 'null'` on a document field | scalar attributes can be `null`, even when required | handle `null` (`?? ''`, type guard) |
| `TS2322: Type 'string' is not assignable to type 'Date'` | date/time attributes are strings | `new Date(value)` |
| `TS2322` on `populate` / `fields` declared `as const` | read-only arrays rejected (strict on and off) | pass a mutable copy: `populate: [...populate]` |
| `TS2322: Type '"plugin::…"' is not assignable to type 'PolicyReference<…>'` (or a middleware name) in `createCoreRouter` config or a `RouteConfigFor` route; `strapi build` fails | the policy or middleware belongs to a local plugin or a plugin without contracts, so no registry lists its name (Strapi still resolves it at runtime) | declare the name in `Strapi.Registries.AppPolicies` / `AppMiddlewares` (SKILL.md Step 4c) |
| `TS2322` on a policy referenced by name only | all fields of its config are optional | `{ name: 'global::x', config: {} }` |
| `TS7006` / `TS7031` with strict off (plugin/shared code) | callback params are implicit `any` without strict contracts | annotate the parameters |
| `TS18049` with strict off (plugin/shared code) | populated to-many relations can be `null`/`undefined` | `(article.tags ?? []).length` |
| `strapi build` exit 1 on any of the above | `noEmitOnError` in the project `tsconfig.json` | fix the type error; `strapi develop` reports and waits |

## Generated files (strict on only)

Written by `ts:generate-types` and `strapi develop` in `types/generated/`, next to `contentTypes.d.ts` and `components.d.ts`. Removed when strict types are turned off (output byte-equal to a never-strict project). Never edit them.

| File | Purpose |
| --- | --- |
| `strict.d.ts` | Turns strict types on for the program, declares the licensed features |
| `plugins.d.ts` | Loads the type declarations of installed plugins |
| `services.ts` | Registers app services |
| `controllers.ts` | Registers app controllers |
| `policies.ts` | Registers app policies and their config |
| `middlewares.ts` | Registers app middlewares and their config |

Front ends may share `contentTypes.d.ts` and `components.d.ts` only. On a non-English machine locale, the first generation with strict on reorders keys once (types unchanged).

## Licensed feature names

`licensedFeatures` accepts: `'review-workflows'`, `'cms-content-releases'`, `'cms-content-history'`, `'cms-advanced-preview'`, `'cms-ai'`, `'cms-byok-ai'`, `'sso'`, `'audit-logs'`, `'licensed'` (alone, for a license with no feature).

- Only read when `strictTypes: true`. Default `[]`.
- Unlisted features: contracts typed `undefined`.
- Type generation follows the list, not the boot license, and logs a warning when they disagree. Types cannot verify the license.

## Known limitations

Strict types are beta. These cases are not covered yet. When one applies, tell the user it is a known limitation, apply the workaround, and do not report it as a bug. "Fix planned during the beta" means the gap is expected to close before strict types leave beta; the others have no date yet.

### Request input and lookups

- **Request input is not typed.** `ctx.request.body`, `ctx.params` and `ctx.state.user` stay `any`, and `ctx.query` is an index signature, so request data passes strict contracts unchecked. Affects every custom controller, route handler and policy. Workaround: validate, parse and sanitize input yourself before passing it on. Typed, validated request input is planned as a separate opt-in helper; existing handler types will not be tightened.
- **`findMany(ctx.query)` / `findFirst(ctx.query)` give an open result**: `id` and `documentId` present, every other attribute optional, because the client picks what to populate. Workaround: build the params in code, or narrow the result.
- **Users & Permissions services are `unknown`** until [strapi/strapi#27928](https://github.com/strapi/strapi/pull/27928) is released. Workaround: type argument, `strapi.plugin('users-permissions').service<T>(name)`.
- **`strapi.db.query()` results stay `any`.** Workaround: prefer the Document Service, or annotate the result.
- **A few `any` types remain reachable from `strapi`**: the admin permissions engine hooks (engine, action provider and role hooks) and attribute types reached through `@strapi/utils`. Affects code that registers on admin permission hooks (rare). Workaround: annotate the hook parameters. Fix planned during the beta.
- **The email provider is typed but `undefined` during `register`.** `strapi.plugin('email').provider` is typed `EmailProvider`, but the email plugin only sets it in its own `bootstrap`, so `provider.send()` in `register` compiles and throws at runtime. Workaround: use the email provider or service from `bootstrap` onward.

### Configuration

- **Type generation can keep the previous `strictTypes` value.** `strapi ts:generate-types` reads the last compiled configuration in `dist/config`, not `config/typescript.ts`. After turning `strictTypes` on or off, it keeps the old value until the project is compiled again: strict files are not written (or not removed), and the project type-checks in the old mode. Affects every switch of `strictTypes`. Workaround: after changing `strictTypes`, delete `dist/` or run `strapi build` before `strapi ts:generate-types`. A fix is planned.
- **Plugin config values are not checked.** Entries of `config/plugins.ts` accept any `config` value (only `enabled` is checked), yet `strapi.plugin(name).config(key)` and `strapi.config.get('plugin::<name>.<key>')` return the plugin's registered type. A wrong value compiles, and the read claims a type the value does not have. Affects every app that configures plugins. Workaround: check values against the plugin's documentation; validate them at runtime when they matter. No fix is scheduled; a later major version may address it.
- **Editors do not autocomplete middleware names in object form.** Inside `{ name: '' }` (in `config/middlewares.ts` or a route), the editor lists no registered names; the bare-string form (`'global::x'`) does. Type checking is unaffected: a wrong name is still an error. Workaround: type the bare string first, then wrap it in an object.
- **Strict off only: `Core.Config.Middlewares` accepts handler functions**, which Strapi rejects at runtime. With strict on, the type rejects them. Affects shared code compiled with strict off. Workaround: list middlewares by name or `{ name | resolve, config }` only. The type changes in a future major version.

### Documents and schemas

- **Results do not narrow by status or follow nested populate.** A required attribute is `T | null` even on a published read. A populated relation, component or dynamic zone is typed with every attribute of its target, while Strapi returns the target's scalar attributes plus its own nested `populate`. Content Manager document-manager results are not typed by content-type UID. Workaround: handle `null`; do not read target attributes that the query did not select or populate. Fix planned during the beta.
- **Relations populated with `count: true` are mistyped.** At runtime the relation holds `{ count: number }`, but the wide entry type (the one that does not follow the call's `populate`) types it as the related value. Affects code that populates relation counts. Workaround: read the count through a runtime check, e.g. narrow to `{ count: number }` before using it.
- **Required relations and media are optional in write data**, even with `api.documents.strictRelations` on, which enforces them at runtime (not in drafts). Workaround: pass required relations and media yourself; expect a runtime `ValidationError` otherwise. Fix planned during the beta.
- **Read-only `fields` and `populate` arrays are rejected** (`as const`), with strict on and off. Workaround: pass a mutable copy, `populate: [...populate]`.
- **Read-only arrays are rejected in schemas declared in TypeScript**: `as const` enumeration values, dynamic zone `components`, media `allowedTypes`, UID `customReplacements`, `column.args`. Affects plugins and apps that declare schemas in TypeScript (JSON schemas are unaffected). Workaround: pass a mutable copy (`enum: [...STATUSES]`). Fix planned during the beta.
- **Editors can show errors that `tsc` does not.** Depending on the order the editor checks files, `MediaValue` can report `TS2315: Type 'MediaValue' is not generic`, and `Schema.Attribute.Value<Schema.Attribute.AnyAttribute>` can resolve to an error type that matches anything. Workaround: trust `tsc --noEmit` and `strapi build`; restart the TypeScript server.

### Lifecycles, policies and permissions

- **Lifecycle files are only checked with `satisfies`.** Type generation does not check `lifecycles.ts`: a file without `satisfies Core.Lifecycles<uid>` is not checked at all, and a wrong UID in `satisfies` goes unnoticed when hook bodies do not read an attribute. Workaround: always write `satisfies Core.Lifecycles<uid>` with the content-type's UID. Fix planned during the beta: type generation will check these files, and a wrong UID will then fail.
- **Lifecycle parameters are `unknown`.** In database lifecycle hooks, the values of `event.params.data` and `event.params.where` are `unknown`. Workaround: narrow them at runtime.
- **GraphQL policies receive a different context.** `Core.PolicyHandler` types the REST (Koa) policy context. A policy that also runs on GraphQL resolvers gets `{ parent, args, context, info, state, http, is, type }` at runtime, so Koa members such as `policyContext.request` can be missing. Workaround: in policies used by GraphQL, check at runtime that a Koa member such as `policyContext.request` exists before reading it.
- **A policy referenced by name alone is rejected (`TS2322`) when every field of its config is optional.** Workaround: `{ name: 'global::x', config: {} }`.
- **Strict off only: action `category` is required in the published admin action types**, although an action registered without one holds `undefined`. Strict on accepts an action without `category`. Affects shared code that registers permission actions. Workaround: always pass a `category`. The type changes in a future major version.

### Packages and projects

- **Content-type builder component services are mistyped**: `createComponent` and `editComponent` type their payload as a component schema, though callers pass the flat builder payload, and type the returned `uid` as a content-type UID. Affects plugins that create or edit components from the server. No clean workaround: keep the call in one place and check its payload at runtime. The signatures change in a future major version.
- **Admin code that imports `@strapi/types` also loads the server types**, and `window.strapi` is typed as both the browser and the server Strapi instance. Affects admin (browser) code of plugins. No action needed for type checking: keep the template's `skipLibCheck: true`.
- **JavaScript apps stay without strict types** (no `config/typescript.ts`; type generation reads `allowJs` from `tsconfig.json` only, not `jsconfig.json`).
- **`skipLibCheck: false` shows errors** in the published declarations of `@strapi/content-type-builder` and `@strapi/content-manager`. Workaround: keep the template's `skipLibCheck: true`.

## Experimental-build install (before the release)

Until strict types ship in a 5.xx.x release, they only exist in experimental builds of [strapi/strapi#28147](https://github.com/strapi/strapi/pull/28147). Not for production.

- Pin the exact version (`0.0.0-experimental.<sha>`), never the moving `experimental` tag. Use the same version for every `@strapi/*` package.
- Check it exists: `npm view @strapi/strapi@<version> version --prefer-online` (npm can serve a stale list right after a push).
- New app: `npx create-strapi-app@<version> my-project --non-interactive --skip-cloud --no-run`, then set `strictTypes: true`.
- Existing app, npm: set every `@strapi/*` dependency to `<version>`, then `rm -rf node_modules package-lock.json && npm install`, or `npm install --legacy-peer-deps`. A plain `npm install` fails with `ERESOLVE` (prereleases declare exact peer versions). Third-party plugins with a `^5` peer range also need `--legacy-peer-deps`.
- yarn / pnpm: untested. Under pnpm, regenerate the lockfile; importing `@strapi/email` or `@strapi/upload` types needs an explicit dependency (`TS2307`).
- `npx @strapi/upgrade` refuses prerelease targets ("must be greater than the current version"): edit versions by hand for this case only.
