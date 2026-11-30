import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import merge from 'putil-merge';

const packagesDir = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../packages',
);

/**
 * Builds the manifest a package publishes from its source manifest: keeps only
 * the dependencies in `external`, and drops the fields that exist only in the
 * workspace.
 */
export function filterDependencies(json, external) {
  json = merge({}, json, { deep: true });
  for (const dep of [
    json.dependencies,
    json.devDependencies,
    json.optionalDependencies,
    json.peerDependencies,
  ]) {
    if (!dep) continue;
    for (const k of Object.keys(dep)) {
      if (!external.includes(k)) {
        delete dep[k];
      } else if (dep[k].startsWith('workspace:')) {
        dep[k] = resolveWorkspaceRange(k, dep[k]);
      }
    }
  }
  json.scripts = undefined;
  json.buildDir = undefined;
  // The source manifest is private so that nothing publishes it by mistake;
  // the manifest written here is the one that is published.
  json.private = undefined;
  return json;
}

/**
 * pnpm rewrites `workspace:` ranges only when it publishes the workspace
 * package itself, and rman publishes the build directory, so the range is
 * resolved here against the sibling's current version.
 */
function resolveWorkspaceRange(name, spec) {
  const range = spec.slice('workspace:'.length);
  const dir = path.join(packagesDir, name.split('/').pop());
  const { version } = JSON.parse(
    fs.readFileSync(path.join(dir, 'package.json'), 'utf-8'),
  );
  if (range === '^' || range === '~') return range + version;
  if (range === '*') return version;
  return range;
}
