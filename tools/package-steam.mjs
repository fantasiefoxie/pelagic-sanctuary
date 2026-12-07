import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { packager } from '@electron/packager';

const root = process.cwd();
const dist = resolve(root, 'dist');
const steam = resolve(root, 'steam');
const app = resolve(root, 'build', 'steam');
const release = resolve(root, 'build', 'release');

if (!existsSync(dist)) throw new Error('dist missing; run npm run build first');
if (!existsSync(steam)) throw new Error('steam wrapper missing');

mkdirSync(app, { recursive: true });
mkdirSync(release, { recursive: true });
cpSync(dist, resolve(app, 'dist'), { recursive: true });
for (const name of ['main.js', 'preload.js', 'steam.js', 'package.json']) {
  cpSync(resolve(steam, name), resolve(app, name));
}
mkdirSync(resolve(app, 'node_modules'), { recursive: true });
const steamworks = resolve(root, 'node_modules', 'steamworks.js');
if (existsSync(steamworks)) cpSync(steamworks, resolve(app, 'node_modules', 'steamworks.js'), { recursive: true });
const appId = process.env.PELAGIC_STEAM_APPID || '480';
writeFileSync(resolve(app, 'steam_appid.txt'), `${appId}\n`);

const results = await packager({
  dir: app,
  out: release,
  name: 'Pelagic Sanctuary',
  appVersion: '0.1.0',
  electronVersion: '45.5.0',
  platform: process.platform,
  arch: process.arch,
  asar: true,
  asarUnpack: ['node_modules/steamworks.js/dist/**'],
  overwrite: true,
  prune: false,
});

const output = Array.isArray(results) ? results[0] : String(results);
writeFileSync(resolve(output, 'steam_appid.txt'), `${appId}\n`);
const binary = process.platform === 'win32' ? 'Pelagic Sanctuary.exe' : 'Pelagic Sanctuary';
writeFileSync(resolve(root, 'build', 'launch.sh'), `#!/bin/sh\ncd "$(dirname "$0")" && exec "${output}/./${binary}" "$@"\n`, { mode: 0o755 });
writeFileSync(resolve(root, 'build', 'launch.bat'), `@echo off\r\ncd /d "%~dp0"\r\nstart "" "${output}\\${binary}" %*\r\n`);
console.log(JSON.stringify({ output, binary, launchers: ['build/launch.sh', 'build/launch.bat'] }, null, 2));
