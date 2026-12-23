// Static assertions over the bundled templates and SKILL.md.
//
// Scope: things a successful `npm run build` cannot see. A plugin builds fine
// with an over-permissive iframe, a wide-open CSP, or a component that writes
// fractional values into an integer field — so those are checked here.
//
// Run: cd test && npm test

import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { join, basename } from "node:path";
import { pathToFileURL } from "node:url";

import {
  CUSTOM_FIELDS_DIR,
  KNOWN_PLACEHOLDERS,
  componentEntry,
  placeholdersIn,
  readRepoFile,
  readTemplate,
  renderTemplate,
  templateNames,
} from "./render.mjs";

const SKILL = readRepoFile("SKILL.md");
const README = readRepoFile("README.md");
const BOILERPLATE = readRepoFile("references", "boilerplate.md");
const TEMPLATES = templateNames();

describe("template structure", () => {
  for (const name of TEMPLATES) {
    test(`${name} has the required override files`, () => {
      const files = readTemplate(name);
      for (const required of ["README.md", "admin-index.ts", "server-register.ts"]) {
        assert.ok(files[required], `${name} is missing ${required}`);
      }
      assert.ok(
        componentEntry(files),
        `${name} has no component/*Field.tsx entry file`
      );
    });
  }
});

describe("placeholders", () => {
  for (const name of TEMPLATES) {
    test(`${name} uses only documented placeholders`, () => {
      for (const [path, body] of Object.entries(readTemplate(name))) {
        for (const token of placeholdersIn(body)) {
          assert.ok(
            KNOWN_PLACEHOLDERS.has(token),
            `${name}/${path} uses undocumented placeholder {{${token}}} — ` +
              `it would ship to the user verbatim`
          );
        }
      }
    });

    test(`${name} renders with nothing left over`, () => {
      // rickroll is pre-filled by design (SKILL.md Step 3), so it has none to
      // begin with; the assertion still holds for it.
      for (const [path, body] of Object.entries(renderTemplate(name))) {
        assert.ok(
          !body.includes("{{"),
          `${name}/${path} still contains a placeholder after rendering`
        );
      }
    });
  }
});

describe("registration coherence", () => {
  // A mismatch here means the field silently fails to register: Strapi matches
  // the server and admin registrations by name + plugin id.
  const field = (src, key) => src.match(new RegExp(`${key}:\\s*["']([^"']+)["']`))?.[1];

  for (const name of TEMPLATES) {
    test(`${name} server and admin registrations agree`, () => {
      const files = readTemplate(name);
      const server = files["server-register.ts"];
      const admin = files["admin-index.ts"];

      assert.equal(
        field(server, "name"),
        field(admin, "name"),
        `${name}: custom field name differs between server and admin`
      );
      assert.equal(
        field(server, "type"),
        field(admin, "type"),
        `${name}: field type differs between server and admin`
      );
      assert.ok(
        /plugin:\s*["']/.test(server),
        `${name}: server register has no plugin id`
      );
      assert.ok(
        /pluginId:\s*PLUGIN_ID/.test(admin),
        `${name}: admin register should use the PLUGIN_ID constant`
      );
    });

    test(`${name} sets inputSize`, () => {
      // SKILL.md "Key constraints": custom fields default to half width without it.
      assert.match(
        readTemplate(name)["server-register.ts"],
        /inputSize:\s*\{/,
        `${name}: server register is missing inputSize`
      );
    });
  }
});

describe("iframe permissions", () => {
  // Verified against the rickroll template, where clipboard-write and web-share
  // survived a review that claimed to have removed them.
  const FORBIDDEN = ["clipboard-write", "web-share", "camera", "microphone", "geolocation"];

  const sources = [
    ["SKILL.md", SKILL],
    ...TEMPLATES.flatMap((name) =>
      Object.entries(readTemplate(name)).map(([p, b]) => [`${name}/${p}`, b])
    ),
  ];

  for (const [label, body] of sources) {
    const allows = [...body.matchAll(/allow=["']([^"']+)["']/g)].map((m) => m[1]);
    if (allows.length === 0) continue;

    test(`${label} grants no unnecessary iframe permissions`, () => {
      for (const allow of allows) {
        for (const bad of FORBIDDEN) {
          assert.ok(
            !allow.includes(bad),
            `${label}: iframe allow= grants "${bad}", which a read-only embed does not need`
          );
        }
      }
    });
  }

  test("every iframe sets referrerPolicy", () => {
    // SKILL.md flags this as CRITICAL: without it YouTube returns Error 153.
    // Match the opening tag only, so `<iframe ...></iframe>` is checked too —
    // matching `<iframe ... />` alone silently skips paired tags.
    for (const [label, body] of sources) {
      for (const tag of body.match(/<iframe\s[^>]*>/g) ?? []) {
        assert.match(
          tag,
          /referrerPolicy=["']strict-origin-when-cross-origin["']/,
          `${label}: an <iframe> is missing referrerPolicy`
        );
      }
    }
  });
});

describe("CSP guidance stays narrow", () => {
  test("the middleware template has no blanket sources", () => {
    const block = SKILL.match(/```typescript\n\{\n\s*name: 'strapi::security'[\s\S]*?```/)?.[0];
    assert.ok(block, "could not locate the strapi::security template in SKILL.md");

    assert.ok(
      !/['"]https:['"]/.test(block),
      "the CSP template allows a bare 'https:' source, which permits any HTTPS origin"
    );

    const scriptSrc = block.match(/'script-src':\s*\[([^\]]*)\]/)?.[1] ?? "";
    assert.ok(
      !scriptSrc.includes("unsafe-inline"),
      "'unsafe-inline' must not appear in script-src"
    );
  });

  test("CSP examples obey the rule the checklist states", () => {
    // The checklist requires concrete origins. Every example in the document
    // has to comply, or the example is what gets copied.
    const examples = [...SKILL.matchAll(/'(?:img|script|frame|connect|style|font|media)-src':\s*\[([^\]]*)\]/g)]
      .map((m) => m[1]);
    assert.ok(examples.length > 0, "no CSP directive examples found");

    for (const body of examples) {
      assert.ok(
        !/\*\./.test(body),
        `a CSP example uses a wildcard host, which the checklist forbids: ${body.trim()}`
      );
      assert.ok(
        !/["']https:["']/.test(body),
        `a CSP example uses a bare 'https:' scheme: ${body.trim()}`
      );
    }
  });

  test("Step 5b's origin pattern accepts the examples and rejects broad sources", () => {
    // Step 5b tells the agent to check each source against this pattern before
    // writing it. Run the pattern itself so a typo in it cannot pass unnoticed.
    const src = SKILL.match(/Check every source before you write it[\s\S]*?```text\n(.+)\n```/)?.[1];
    assert.ok(src, "could not locate the CSP origin pattern in Step 5b");
    const origin = new RegExp(src);

    // Collect every quoted source in every *-src example, not only the ones that
    // already start with https:// — a source with no scheme is exactly the kind
    // of example that would fail the gate. Skip only what Strapi itself ships.
    const STRAPI_DEFAULTS = new Set(["'self'", "data:", "blob:", "market-assets.strapi.io", "'unsafe-inline'"]);
    const examples = [...SKILL.matchAll(/'[a-z]+-src':\s*\[([^\]]*)\]/g)]
      .flatMap((m) => [...m[1].matchAll(/"([^"]+)"|'([^']+)'/g)].map((q) => q[1] ?? q[2]))
      .filter((v) => !STRAPI_DEFAULTS.has(v));
    assert.ok(examples.length > 0, "no CSP examples found");
    for (const ok of [...examples, "https://localhost.dev:8443"]) {
      assert.match(ok, origin, `the pattern rejects an example the skill uses: ${ok}`);
    }
    for (const bad of [
      "https://*.example.com", "https:", "http://example.com", "'unsafe-inline'",
      "https://example.com/path", "https://example.com;script-src *", "data:",
      "https://example", "https://exa mple.com",
    ]) {
      assert.doesNotMatch(bad, origin, `the pattern accepts a broad or malformed source: ${bad}`);
    }
  });

  test("no template injects HTML directly", () => {
    for (const name of TEMPLATES) {
      for (const [path, body] of Object.entries(readTemplate(name))) {
        assert.ok(
          !body.includes("dangerouslySetInnerHTML"),
          `${name}/${path} uses dangerouslySetInnerHTML`
        );
      }
    }
  });
});

describe("integer fields round their values", () => {
  // An integer-typed field that emits 3.7 is truncated or rejected server-side.
  // The component exists in two places, which is how it drifted before.
  const sources = [
    ["templates/custom-fields/integer-field", readTemplate("integer-field")[
      "component/IntegerField.tsx"
    ]],
    ["references/boilerplate.md", BOILERPLATE],
  ];

  for (const [label, body] of sources) {
    test(`${label} guards against fractional input`, () => {
      const handler = body.match(/handleValueChange[\s\S]{0,500}?\n\s*\};/)?.[0];
      assert.ok(handler, `${label}: could not find handleValueChange`);
      assert.match(
        handler,
        /Math\.round|Math\.trunc|Number\.isInteger/,
        `${label}: handleValueChange passes fractional values straight through`
      );
    });
  }
});

describe("mount-time writes respect disabled", () => {
  // A read-only field must not dirty the entry just by rendering. Only effects
  // that actually call onChange are relevant — a component may have several.
  const writingEffects = (body) =>
    [...body.matchAll(/useEffect\(\(\)\s*=>\s*\{[\s\S]*?\},\s*\[[^\]]*\]\s*\);/g)]
      .map((m) => m[0])
      .filter((effect) => /onChange\(/.test(effect));

  for (const name of TEMPLATES) {
    const files = readTemplate(name);
    const effects = writingEffects(files[componentEntry(files)]);
    if (effects.length === 0) continue;

    test(`${name} does not call onChange on mount while disabled`, () => {
      for (const effect of effects) {
        assert.match(
          effect,
          /!disabled|disabled\s*\?/,
          `${name}: an effect calls onChange without checking disabled`
        );
        assert.match(
          effect,
          /\[[^\]]*\bdisabled\b[^\]]*\]/,
          `${name}: disabled is missing from the effect dependency list`
        );
      }
    });
  }
});

describe("package.json.template", () => {
  const raw = readRepoFile("templates", "plugin-base", "package.json.template");

  test("renders to valid JSON with awkward free text", () => {
    // DISPLAY_NAME and DESCRIPTION are free text substituted into JSON.
    const hostile = {
      PKG_NAME: "strapi-plugin-my-field",
      PLUGIN_ID: "my-field",
      DISPLAY_NAME: 'He said "hello"',
      DESCRIPTION: "Line one\nline two, with a \\ backslash",
    };

    const rendered = raw.replace(/\{\{\s*([A-Z_]+)\s*\}\}/g, (whole, key) =>
      key in hostile
        ? JSON.stringify(hostile[key]).slice(1, -1) // escape as JSON string body
        : whole
    );

    assert.doesNotThrow(
      () => JSON.parse(rendered),
      "package.json.template must survive quotes, newlines and backslashes in free-text fields"
    );
  });

  test("dependency versions are pinned", () => {
    const pkg = JSON.parse(
      raw.replace(/\{\{\s*([A-Z_]+)\s*\}\}/g, "placeholder")
    );
    for (const group of ["dependencies", "devDependencies", "peerDependencies"]) {
      for (const [dep, range] of Object.entries(pkg[group] ?? {})) {
        assert.notEqual(range, "*", `${group}.${dep} is unpinned`);
      }
    }
  });

  test("react ranges match the shipped @types/react", () => {
    const pkg = JSON.parse(
      raw.replace(/\{\{\s*([A-Z_]+)\s*\}\}/g, "placeholder")
    );
    const types = pkg.devDependencies["@types/react"];
    const major = types.match(/(\d+)/)[1];
    for (const group of ["devDependencies", "peerDependencies"]) {
      const range = pkg[group].react;
      assert.ok(
        !/\^17/.test(range),
        `${group}.react allows React 17 but @types/react is ${types}`
      );
      assert.ok(
        range.includes(major),
        `${group}.react (${range}) does not cover the React major the types target (${major})`
      );
    }
  });

  test("scripts do not hardcode a package manager", () => {
    // A script that shells out to `npm run` breaks the Yarn/pnpm projects the
    // skill's own package-manager detection is meant to support.
    const pkg = JSON.parse(raw.replace(/\{\{\s*([A-Z_]+)\s*\}\}/g, "placeholder"));
    for (const [script, cmd] of Object.entries(pkg.scripts)) {
      assert.ok(
        !/\b(npm|yarn|pnpm|bun)\s+run\b/.test(cmd),
        `script "${script}" hardcodes a package manager: ${cmd}`
      );
    }
  });

  test("scripts run under npm", () => {
    const pkg = JSON.parse(
      raw.replace(/\{\{\s*([A-Z_]+)\s*\}\}/g, "placeholder")
    );
    for (const [script, cmd] of Object.entries(pkg.scripts)) {
      assert.ok(
        !/^run\s+-T\b/.test(cmd),
        `script "${script}" uses Yarn-Berry "run -T", which fails under the npm workflow SKILL.md prescribes`
      );
    }
    assert.ok(pkg.scripts.typecheck, "a typecheck script is required by Step 4");
  });
});

describe("docs match the templates on disk", () => {
  test("every template is listed in SKILL.md and README.md", () => {
    for (const name of TEMPLATES) {
      assert.ok(SKILL.includes(name), `SKILL.md does not mention the ${name} template`);
      assert.ok(README.includes(name), `README.md does not mention the ${name} template`);
    }
  });

  test("every template named in SKILL.md's list exists on disk", () => {
    const listed = [...SKILL.matchAll(/^\s*-\s*`([a-z-]+)`\s*—/gm)].map((m) => m[1]);
    for (const name of listed) {
      if (!/-field$|picker$|rating$|rickroll/.test(name)) continue;
      assert.ok(
        existsSync(join(CUSTOM_FIELDS_DIR, name)),
        `SKILL.md offers the ${name} template but templates/custom-fields/${name} does not exist`
      );
    }
  });

  test("the config/plugins.ts snippet compiles under noImplicitAny", () => {
    // Verified against real Strapi 5.52 and 5.60 TS apps: an unused `({ env })`
    // parameter fails the dev server with
    // "TS7031: Binding element 'env' implicitly has an 'any' type".
    const snippet = SKILL.match(
      /```typescript\nexport default[^\n]*\n(?:.*\n)*?```/
    )?.[0];
    assert.ok(snippet, "could not locate the config/plugins.ts snippet");
    assert.ok(
      !/export default \(\{\s*env\s*\}\)\s*=>/.test(snippet),
      "the plugins.ts snippet destructures an untyped `env`, which fails TypeScript apps at startup"
    );
  });

  test("the Step 1b icon check imports @strapi/icons as an ES module", () => {
    // @strapi/icons 2.x is ESM: require() returns {}, so a require-based check
    // reports every icon as missing (seen on Strapi 5.60, icons 2.2.4).
    assert.ok(
      !/require\(['"]@strapi\/icons['"]\)\)\.includes/.test(SKILL),
      "SKILL.md checks icons with require(), which always prints false"
    );
    assert.match(SKILL, /import \* as icons from '@strapi\/icons'/);
  });

  test("SKILL.md Step 4 runs the typecheck", () => {
    // The build alone exits 0 on a nonexistent icon import; only tsc catches it.
    assert.match(
      SKILL,
      /(?:<pm>|npm) run typecheck/,
      "Step 4 must run the typecheck — the build does not catch bad icon names"
    );
  });

  test("fenced blocks declare a language", () => {
    const lines = SKILL.split("\n");
    let inFence = false;
    lines.forEach((line, i) => {
      if (!line.startsWith("```")) return;
      if (inFence) {
        inFence = false;
        return;
      }
      inFence = true;
      assert.notEqual(
        line.trim(),
        "```",
        `SKILL.md:${i + 1} opens a fenced block with no language`
      );
    });
  });
});

describe("multi-file component templates", () => {
  test("location-picker ships its supporting module", () => {
    const files = readTemplate("location-picker");
    assert.ok(files["component/tileMath.ts"], "tileMath.ts is missing");

    const entry = files[componentEntry(files)];
    assert.match(entry, /from "\.\/tileMath"|from '\.\/tileMath'/);
  });

  test("SKILL.md tells the agent to copy the whole component directory", () => {
    // Copying only `component/<ComponentName>.tsx` would drop tileMath.ts and
    // break the build on a missing import.
    assert.match(
      SKILL,
      /Everything in `templates\/custom-fields\/<template>\/component\/`/,
      "Step 3 Option A must copy the component directory, not a single file"
    );
  });

  test("tile URLs are built from bounded integers only", () => {
    const tileMath = readTemplate("location-picker")["component/tileMath.ts"];
    const builder = tileMath.match(/buildTileUrl[\s\S]*?\n\};/)?.[0] ?? "";
    assert.match(builder, /clamp\(/, "buildTileUrl must bound its coordinates");
    assert.match(builder, /Math\.floor/, "buildTileUrl must floor its coordinates");
    assert.match(
      builder,
      /Number\.isFinite/,
      "buildTileUrl must reject non-finite input — Math.floor(NaN) is NaN and " +
        "clamp passes it through, producing `<origin>/NaN/NaN/NaN.png`"
    );
  });

  test("buildTileUrl actually survives NaN and Infinity", async () => {
    // Execute the real module rather than pattern-matching it. Node strips the
    // TypeScript annotations natively, so no transform step is needed.
    const { buildTileUrl } = await import(
      pathToFileURL(
        join(CUSTOM_FIELDS_DIR, "location-picker", "component", "tileMath.ts")
      ).href
    );

    for (const args of [
      [NaN, NaN, NaN],
      [Infinity, -Infinity, 5],
      [0, 0, NaN],
    ]) {
      const url = buildTileUrl(...args);
      assert.ok(
        !/NaN|Infinity|undefined/.test(url),
        `buildTileUrl(${args.join(", ")}) produced ${url}`
      );
      assert.match(url, /^https:\/\/[\w.-]+\/\d+\/\d+\/\d+\.png$/, `bad URL: ${url}`);
    }
  });
});

describe("confirmation gates", () => {
  test("Step 1b is a gate before any file or shell step", () => {
    const step = SKILL.match(/### Step 1b[\s\S]*?### Step 1c/)?.[0] ?? "";
    assert.match(step, /\*\*This is a gate\.\*\*/, "Step 1b no longer states it is a gate");
    assert.match(step, /never continue with a value that fails/);
  });

  test("Step 5c asks before installing or starting the user's app", () => {
    const step = SKILL.match(/#### 5c\. Install and Start[\s\S]*?### Step 6/)?.[0] ?? "";
    assert.match(step, /run them only after they agree/, "Step 5c runs install/develop without asking");
  });
});

describe("PR #2 review follow-ups", () => {
  test("location-picker tiles send a referrer (OpenStreetMap blocks requests without one)", () => {
    const body = readTemplate("location-picker")["component/LocationPickerField.tsx"];
    assert.ok(body, "LocationPickerField.tsx not found");
    const tile = body.match(/<Tile\b[\s\S]*?\/>/)?.[0] ?? "";
    assert.match(tile, /referrerPolicy="strict-origin-when-cross-origin"/);
  });

  test("path commands use single quotes, and Step 1b stops on shell-active characters", () => {
    assert.ok(!/(cd|find) "<(output|strapi-app)-path>/.test(SKILL), "a path command still uses double quotes");
    const step = SKILL.match(/### Step 1b[\s\S]*?### Step 1c/)?.[0] ?? "";
    assert.match(step, /Double quotes do \*\*not\*\* make a path safe/);
    assert.match(step, /contains `\$`, a backtick/);
  });

  test("free text is never inserted into a single-quoted TypeScript literal", () => {
    for (const name of TEMPLATES) {
      for (const [path, body] of Object.entries(readTemplate(name))) {
        if (!/\.tsx?$/.test(path)) continue;
        const all = body.match(/\{\{(DISPLAY_NAME|DESCRIPTION)\}\}/g)?.length ?? 0;
        const doubleQuoted = body.match(/"\{\{(DISPLAY_NAME|DESCRIPTION)\}\}"/g)?.length ?? 0;
        assert.equal(
          doubleQuoted,
          all,
          `${name}/${path} puts free text somewhere other than a plain "..." literal`
        );
      }
    }
  });

  test("starting over in Step 4 needs the same explicit yes as Step 2a", () => {
    const step = SKILL.match(/### Step 4[\s\S]*?### Step 5/)?.[0] ?? "";
    assert.match(step, /Deleting needs the same explicit yes as Step 2a/);
  });
});

describe("field types", () => {
  // Strapi's own list of types a custom field may use: ALLOWED_TYPES in
  // packages/core/core/src/registries/custom-fields.ts (checked at v5.0.0 and v5.68.0).
  const STRAPI_ALLOWED_TYPES = [
    "biginteger", "boolean", "date", "datetime", "decimal", "email", "enumeration",
    "float", "integer", "json", "password", "richtext", "string", "text", "time", "uid",
  ];

  const gateRow = SKILL.match(/\| Field type \| exactly one of ([^|]+)\|/)?.[1] ?? "";
  const gateTypes = [...gateRow.matchAll(/`([a-z]+)`/g)].map((m) => m[1]);
  const boilerplateTypes = [...BOILERPLATE.matchAll(/^For `type: "([a-z]+)"`/gm)].map((m) => m[1]);
  const section = (type) =>
    BOILERPLATE.match(new RegExp(`^For \`type: "${type}"\`[\\s\\S]*?^\`\`\`\\n\\n`, "m"))?.[0] ?? "";

  test("the Step 1b gate lists the date and time types", () => {
    for (const type of ["date", "time", "datetime"]) {
      assert.ok(gateTypes.includes(type), `Step 1b does not accept ${type}`);
    }
  });

  test("every type the gate accepts is one Strapi accepts for a custom field", () => {
    for (const type of gateTypes) {
      assert.ok(STRAPI_ALLOWED_TYPES.includes(type), `Strapi rejects custom field type ${type}`);
    }
  });

  test("every type the gate accepts has a starter in boilerplate.md, and no other", () => {
    assert.deepEqual([...boilerplateTypes].sort(), [...gateTypes].sort());
  });

  test("every type the gate accepts is offered in Step 1 and listed in README.md", () => {
    const step1 = SKILL.match(/### Step 1: [\s\S]*?### Step 1b/)?.[0] ?? "";
    for (const type of gateTypes) {
      assert.match(step1, new RegExp(`- \`${type}\` — `), `Step 1 does not offer ${type}`);
      assert.match(README, new RegExp(`\\| \`${type}\` +\\|`), `README.md does not list ${type}`);
    }
  });

  test("each starter writes its own type in onChange", () => {
    for (const type of gateTypes) {
      assert.match(section(type), new RegExp(`type: "${type}"`), `${type} starter writes another type`);
    }
  });

  test("date and time starters write the formats Strapi's own inputs write", () => {
    // Strapi's admin: Date writes YYYY-MM-DD, Time writes `${time}:00.000`,
    // DateTime writes date.toISOString() (packages/core/admin/admin/src/components/FormInputs).
    const date = section("date");
    assert.match(date, /padStart\(2, "0"\)/, "date starter does not zero-pad YYYY-MM-DD");
    assert.ok(!/toISOString/.test(date), "date starter converts through UTC and can shift the day");
    assert.match(section("time"), /`\$\{time\}:00\.000`/, "time starter does not write HH:mm:ss.SSS");
    assert.match(section("datetime"), /date\.toISOString\(\)/, "datetime starter does not write ISO 8601");
  });

  test("the date starter keeps the picked day in every time zone", async () => {
    const date = section("date");
    const parse = date.match(/const parseDate = [\s\S]*?\n};/)?.[0];
    const format = date.match(/const formatDate = [\s\S]*?\.join\("-"\);/)?.[0];
    assert.ok(parse && format, "could not find parseDate and formatDate");
    const js = (parse + "\n" + format).replace(/\(value\?: string \| null\): Date \| undefined/, "(value)")
      .replace(/\(date: Date\): string/, "(date)");
    const { parseDate, formatDate } = new Function(`${js}; return { parseDate, formatDate };`)();
    for (const value of ["2027-01-14", "2027-12-31", "2028-02-29"]) {
      assert.equal(formatDate(parseDate(value)), value);
    }
    assert.equal(parseDate("not a date"), undefined);
  });
});
