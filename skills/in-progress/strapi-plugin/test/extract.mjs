// Reads the code examples in references/*.md that are introduced by a file
// path ("`server/src/...`:" followed by a fenced block) and returns them as
// { path: contents }. Used by the static tests and by integration/run.sh.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const REPO = join(dirname(fileURLToPath(import.meta.url)), '..');

export const readRepoFile = (...parts) => readFileSync(join(REPO, ...parts), 'utf8');

export function namedBlocks(markdown) {
  const out = {};
  const re = /`((?:server|admin)\/src\/[^`]+)`:\n\n```[a-z]*\n([\s\S]*?)\n```/g;
  for (const m of markdown.matchAll(re)) out[m[1]] = m[2];
  return out;
}

export function referenceFiles() {
  return {
    ...namedBlocks(readRepoFile('references', 'server.md')),
    ...namedBlocks(readRepoFile('references', 'admin.md')),
  };
}

// CLI: node extract.mjs <plugin-dir> writes every named example into the plugin.
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const target = process.argv[2];
  if (!target) { console.error('usage: node extract.mjs <plugin-dir>'); process.exit(1); }
  for (const [path, contents] of Object.entries(referenceFiles())) {
    mkdirSync(dirname(join(target, path)), { recursive: true });
    writeFileSync(join(target, path), contents + '\n');
    console.log(`wrote ${path}`);
  }
}
