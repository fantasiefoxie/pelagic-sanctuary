#!/usr/bin/env node
/**
 * Unit-test runner (#80/#85) — node:test, no new dependencies.
 *
 * The target modules are TypeScript with extensionless relative imports,
 * which Node's type stripping cannot resolve. So this runner transpiles
 * the needed sources with the existing `typescript` devDependency
 * (ts.transpileModule) into a fresh os.tmpdir() directory, rewrites
 * relative imports to explicit `.mjs` files, and junctions the project
 * node_modules into the temp dir so bare imports (seeded-random-utilities,
 * zod/mini) resolve. Test files then dynamic-import from
 * $PELAGIC_UNIT_BUILD_DIR (layout: src/core/x.ts -> core/x.mjs).
 *
 * Runs `node --test --test-reporter=spec tests/*.test.mjs` as a child
 * process, prints pass/fail counts, and exits nonzero on any failure.
 */
import { spawn } from 'node:child_process';
import {
  existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync,
  symlinkSync, unlinkSync, writeFileSync,
} from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ts = createRequire(import.meta.url)('typescript');

// Pure modules under test: path relative to src/.
const SOURCE_FILES = [
  'core/rng.ts',
  'util/math.ts',
  'core/validation.ts',
  'core/keymap.ts',
];
const TESTS_DIR = path.join(ROOT, 'tests');
const BUILD_ENV_VAR = 'PELAGIC_UNIT_BUILD_DIR';

function rewriteRelativeImports(code) {
  // from './x' / import './x' / import('./x') -> './x.mjs' (when extensionless)
  return code.replace(
    /(\bfrom\s+|\bimport\s*(?:\(\s*)?)(['"])(\.[^'"]*)\2/g,
    (match, prefix, quote, specifier) => {
      if (/\.(mjs|cjs|js|json)$/.test(specifier)) return match;
      return `${prefix}${quote}${specifier}.mjs${quote}`;
    },
  );
}

function transpileIntoBuildDir(buildDir) {
  const failures = [];
  for (const rel of SOURCE_FILES) {
    const sourcePath = path.join(ROOT, 'src', rel);
    if (!existsSync(sourcePath)) {
      failures.push(`missing source file: src/${rel}`);
      continue;
    }
    const source = readFileSync(sourcePath, 'utf8');
    const { outputText, diagnostics } = ts.transpileModule(source, {
      fileName: sourcePath,
      reportDiagnostics: true,
      compilerOptions: {
        module: ts.ModuleKind.ESNext,
        target: ts.ScriptTarget.ES2022,
      },
    });
    for (const d of diagnostics ?? []) {
      if (d.category === ts.DiagnosticCategory.Error) {
        failures.push(`src/${rel}: ${ts.flattenDiagnosticMessageText(d.messageText, '\n')}`);
      }
    }
    const outRel = rel.replace(/\.ts$/, '.mjs');
    const outPath = path.join(buildDir, outRel);
    mkdirSync(path.dirname(outPath), { recursive: true });
    writeFileSync(outPath, rewriteRelativeImports(outputText));
  }
  return failures;
}

function listTestFiles() {
  if (!existsSync(TESTS_DIR)) return [];
  return readdirSync(TESTS_DIR)
    .filter((name) => name.endsWith('.test.mjs'))
    .sort()
    .map((name) => path.join(TESTS_DIR, name));
}

function runTests(testFiles, buildDir) {
  return new Promise((resolve) => {
    const child = spawn(
      process.execPath,
      ['--test', '--test-reporter=spec', ...testFiles],
      {
        cwd: ROOT,
        env: { ...process.env, [BUILD_ENV_VAR]: buildDir },
        stdio: ['ignore', 'pipe', 'pipe'],
      },
    );
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (chunk) => { stdout += chunk; });
    child.stderr.on('data', (chunk) => { stderr += chunk; });
    child.on('error', (err) => resolve({ code: 1, stdout, stderr: `${stderr}${err.message}` }));
    child.on('close', (code) => resolve({ code: code ?? 1, stdout, stderr }));
  });
}

function parseCounts(output) {
  // node --test spec reporter summary lines look like: "ℹ pass 24" / "ℹ fail 0"
  const pass = output.match(/(?:^|\n)[^\n]*?\bpass\s+(\d+)\s*(?:\n|$)/);
  const fail = output.match(/(?:^|\n)[^\n]*?\bfail\s+(\d+)\s*(?:\n|$)/);
  const tests = output.match(/(?:^|\n)[^\n]*?\btests\s+(\d+)\s*(?:\n|$)/);
  return {
    passed: pass ? Number(pass[1]) : null,
    failed: fail ? Number(fail[1]) : null,
    total: tests ? Number(tests[1]) : null,
  };
}

const testFiles = listTestFiles();
if (testFiles.length === 0) {
  console.error('unit-test: no test files found (expected tests/*.test.mjs)');
  process.exitCode = 1;
} else {
  const buildDir = mkdtempSync(path.join(os.tmpdir(), 'pelagic-unit-'));
  const nodeModulesLink = path.join(buildDir, 'node_modules');
  try {
    symlinkSync(path.join(ROOT, 'node_modules'), nodeModulesLink, 'junction');
  } catch (cause) {
    console.error(`unit-test: cannot junction node_modules into temp dir (${cause.message})`);
    process.exitCode = 1;
  }

  if (!process.exitCode) {
    const failures = transpileIntoBuildDir(buildDir);
    if (failures.length > 0) {
      console.error('unit-test: transpilation failed:');
      for (const failure of failures) console.error(`  - ${failure}`);
      process.exitCode = 1;
    } else {
      const { code, stdout, stderr } = await runTests(testFiles, buildDir);
      if (stdout) process.stdout.write(stdout);
      if (stderr) process.stderr.write(stderr);
      const counts = parseCounts(stdout);
      const total = counts.total ?? ((counts.passed ?? 0) + (counts.failed ?? 0));
      if (counts.passed !== null && counts.failed !== null) {
        console.log(`unit-test: ${counts.passed} passed, ${counts.failed} failed (${total} tests)`);
      } else {
        console.log('unit-test: see counts in the test report above');
      }
      process.exitCode = code === 0 && (counts.failed === null || counts.failed === 0) ? 0 : 1;
    }
  }

  // Remove the junction first so recursive cleanup can never follow it
  // into the project's real node_modules.
  try { unlinkSync(nodeModulesLink); } catch { /* already gone */ }
  rmSync(buildDir, { recursive: true, force: true });
}
