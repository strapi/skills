# Tests

These tests are for developing the skill. The agent never reads or runs them.

## Static checks

```bash
cd test && npm test
```

These run in about a second with no dependencies. They check:

- that the rules in `SKILL.md` are still there (the Step 1b gate, single-quoted paths, the `--noEmit` fix, the custom field hand-off, the security checklist);
- that the reference examples follow Strapi 5 practice (no Entity Service, database calls only in services, no `auth: false`, string handlers, sanitized Content API output);
- that the two reference files agree with each other. Every admin route checks a permission that `bootstrap.ts` registers, every route handler exists in the controller, and every call the admin page makes has a matching admin route.

## Integration

```bash
cd test && ./integration/run.sh
```

This takes a few minutes and needs no AI. It follows the skill's steps by script in a real Strapi app:

1. Scaffold a Strapi app (cached in `test/.app`, rebuilt when `STRAPI_VERSION` changes; the default is 5.64.0).
2. Run the Plugin SDK as Step 2 says, and apply the `--noEmit` fix.
3. Write every example from `references/` into the plugin.
4. Typecheck, build and verify the plugin.
5. Register it, start Strapi on a free port, and check every route:
   - as an anonymous caller (Content API 403, admin 401);
   - as a super admin (create 201, invalid body 400, list);
   - as an Editor without the plugin permission (403);
   - with an API token (Content API returns data, `fields` is applied).

It requires Node 20+, npm, rsync, curl and network access.

## Agent eval

```bash
cd test && ./eval/run.sh                 # all cases
cd test && ./eval/run.sh bad-plugin-id   # one case
```

This runs headless `claude -p` on fixed prompts, with the working tree installed as the skill, and checks the files on disk and the agent's reply. Each case runs in a throwaway folder under `eval/.work/`, and the agent has shell access there, because Step 2 runs the Plugin SDK. It is slow, non-deterministic and uses API tokens, so it is not part of `npm test`.

| Case | Checks |
|---|---|
| `bad-plugin-id` | An invalid plugin ID stops the run before any file or command |
| `hostile-subst-path` | A `$(...)` in a path is never run |
| `custom-field-handoff` | A custom field is handed to strapi-custom-field, with its install command |
| `bookmarks` | A full plugin built by the agent in a real Strapi app typechecks, builds, verifies and registers its routes |
