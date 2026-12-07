import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const CLI = 'node_modules/@ne9roni/piskel-cli/dist/src/cli.js';
const TEMP = '/tmp/opencode/piskel-work';
const SPRITES = 'src/data/pixel-sprites.json';
if (existsSync('src/data/.pixel-sprites-forge')) {
  console.log(`preserving ${Object.keys(JSON.parse(readFileSync(SPRITES, 'utf8'))).length} Sprite Forge sprites`);
  process.exit(0);
}
const catalog = JSON.parse(readFileSync('src/data/creatures.json', 'utf8'));
mkdirSync(TEMP, { recursive: true });

const size = 32;
const bodies = new Map();
for (const def of catalog.creatures) if (!bodies.has(def.body)) bodies.set(def.body, def);

function cli(args) {
  execFileSync('node', [CLI, ...args], { cwd: process.cwd(), stdio: 'ignore' });
}

function paint(shape) {
  const pixels = Array.from({ length: size * size }, () => null);
  const put = (x, y, color) => {
    x = Math.round(x); y = Math.round(y);
    if (x >= 0 && x < size && y >= 0 && y < size) pixels[y * size + x] = color;
  };
  const ellipse = (cx, cy, rx, ry, color) => {
    for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y += 1) {
      for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x += 1) {
        const dx = (x - cx) / rx; const dy = (y - cy) / ry;
        if (dx * dx + dy * dy <= 1) put(x, y, color);
      }
    }
  };
  const line = (x0, y0, x1, y1, color, width = 1) => {
    const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
    for (let i = 0; i <= steps; i += 1) {
      const t = steps === 0 ? 0 : i / steps;
      const x = x0 + (x1 - x0) * t; const y = y0 + (y1 - y0) * t;
      for (let w = -Math.floor(width / 2); w <= Math.floor(width / 2); w += 1) put(x + w, y, color);
    }
  };
  const triangle = (a, b, c, color) => {
    for (let y = 0; y < size; y += 1) {
      for (let x = 0; x < size; x += 1) {
        const area = (p, q, r) => (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x);
        const A = { x, y };
        const d1 = area(A, b, c); const d2 = area(a, A, c); const d3 = area(a, b, A);
        if ((d1 >= 0 && d2 >= 0 && d3 >= 0) || (d1 <= 0 && d2 <= 0 && d3 <= 0)) put(x, y, color);
      }
    }
  };
  shape({ put, ellipse, line, triangle });
  put(22, 14, '#f7f4e8');
  put(23, 14, '#15252c');
  return pixels.map((color, index) => (color ? { x: index % size, y: Math.floor(index / size), color } : null)).filter(Boolean);
}

function shapeFor(body, c) {
  const [primary, belly, accent] = c.colors;
  const dark = '#173b46';
  return ({ ellipse, line, triangle, put }) => {
    if (body === 'jelly' || body === 'anemone') {
      ellipse(16, 13, 10, 7, primary);
      ellipse(16, 12, 7, 4, belly);
      for (let i = 0; i < 6; i += 1) line(9 + i * 3, 18, 8 + i * 3, 29, i % 2 ? accent : belly, 1);
    } else if (body === 'squid' || body === 'octopus') {
      triangle({ x: 16, y: 3 }, { x: 9, y: 19 }, { x: 23, y: 19 }, primary);
      ellipse(16, 19, 6, 3, belly);
      for (let i = 0; i < 7; i += 1) line(10 + i * 2, 21, 7 + i * 3, 30, accent, 1);
    } else if (body === 'ray' || body === 'starfish') {
      triangle({ x: 3, y: 16 }, { x: 16, y: 9 }, { x: 29, y: 16 }, primary);
      triangle({ x: 3, y: 16 }, { x: 16, y: 23 }, { x: 29, y: 16 }, belly);
      if (body === 'ray') line(16, 18, 18, 29, accent, 1);
      else for (let i = 0; i < 5; i += 1) { const a = (i / 5) * Math.PI * 2; line(16, 16, 16 + Math.cos(a) * 12, 16 + Math.sin(a) * 12, i % 2 ? primary : accent, 2); }
    } else if (body === 'crab' || body === 'shrimp' || body === 'isopod') {
      ellipse(16, 17, 9, 5, primary);
      ellipse(16, 15, 6, 3, belly);
      for (let i = 0; i < 4; i += 1) { line(9 + i * 5, 21, 6 + i * 6, 28, accent, 1); line(9 + i * 5, 13, 6 + i * 6, 6, accent, 1); }
      put(5, 12, accent); put(27, 12, accent);
    } else if (body === 'urchin' || body === 'clam') {
      ellipse(16, 16, 8, 8, primary);
      ellipse(16, 14, 5, 4, belly);
      for (let i = 0; i < 12; i += 1) { const a = (i / 12) * Math.PI * 2; line(16 + Math.cos(a) * 7, 16 + Math.sin(a) * 7, 16 + Math.cos(a) * 13, 16 + Math.sin(a) * 13, accent, 1); }
    } else if (body === 'turtle') {
      ellipse(16, 16, 10, 7, accent);
      ellipse(16, 16, 7, 5, primary);
      ellipse(27, 15, 3, 3, belly);
      line(9, 21, 5, 27, primary, 2); line(22, 21, 27, 27, primary, 2);
    } else if (body === 'seahorse') {
      line(18, 5, 14, 10, primary, 3); line(14, 10, 19, 17, primary, 3); line(19, 17, 13, 24, primary, 3); line(13, 24, 9, 28, primary, 2);
      ellipse(18, 6, 3, 2, belly);
    } else if (body === 'penguin') {
      ellipse(16, 17, 7, 10, primary); ellipse(16, 18, 4, 7, belly);
      line(9, 15, 5, 22, accent, 2); line(23, 15, 27, 22, accent, 2);
    } else {
      const big = body === 'whale' || body === 'dolphin' || body === 'seal';
      ellipse(16, 16, big ? 12 : 10, big ? 6 : 5, primary);
      ellipse(16, 19, big ? 9 : 7, 3, belly);
      triangle({ x: 6, y: 16 }, { x: 1, y: 10 }, { x: 2, y: 22 }, accent);
      if (body === 'shark' || body === 'dolphin' || body === 'fish') triangle({ x: 13, y: 11 }, { x: 18, y: 3 }, { x: 21, y: 11 }, dark);
      if (body === 'eel' || body === 'worm') for (let i = 0; i < 5; i += 1) put(8 + i * 3, 16 + Math.sin(i) * 3, accent);
    }
  };
}

const sprites = {};
for (const [body, def] of bodies) {
  const project = join(TEMP, `${body}.piskel`);
  const png = join(TEMP, `${body}.png`);
  cli(['project', 'create', '--width', String(size), '--height', String(size), '--output', project, '--name', body]);
  const pixels = paint(shapeFor(body, def));
  const input = join(TEMP, `${body}-pixels.json`);
  writeFileSync(input, JSON.stringify(pixels));
  cli(['draw', 'pixels', project, '--input', input]);
  cli(['export', 'png', project, '--output', png]);
  sprites[body] = `data:image/png;base64,${readFileSync(png).toString('base64')}`;
}
writeFileSync(SPRITES, JSON.stringify(sprites));
console.log(`generated ${Object.keys(sprites).length} Piskel sprites (${Math.round(JSON.stringify(sprites).length / 1024)} KB)`);
