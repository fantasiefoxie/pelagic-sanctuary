/**
 * Shared loader for unit tests.
 *
 * scripts/unit-test.mjs transpiles the pure TS sources into a temp build
 * dir and exports its location via $PELAGIC_UNIT_BUILD_DIR. Layout mirrors
 * src/ without the prefix: src/core/rng.ts -> <buildDir>/core/rng.mjs.
 * Run tests via `npm run test:unit`, not `node --test` directly.
 */
import path from 'node:path';
import { pathToFileURL } from 'node:url';

export function buildDir() {
  const dir = process.env.PELAGIC_UNIT_BUILD_DIR;
  if (!dir) {
    throw new Error(
      'PELAGIC_UNIT_BUILD_DIR is not set — run the tests via `npm run test:unit` (scripts/unit-test.mjs).',
    );
  }
  return dir;
}

/** Dynamic-import a transpiled module, e.g. loadBuild('core/rng.mjs'). */
export function loadBuild(relPath, suffix = '') {
  return import(`${pathToFileURL(path.join(buildDir(), relPath)).href}${suffix}`);
}
