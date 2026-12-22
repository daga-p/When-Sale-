// Draws the glitter tiles used on pink surfaces and saves them as PNG files.
// Run with: node scripts/make-glitter.cjs   (needs Playwright's Chromium)
const { chromium } = require('playwright');
const { mkdir, writeFile } = require('node:fs/promises');
const path = require('node:path');

const SIZE = 300;

function random(seed) {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function tile(seed, { specks, stars, colours }) {
  const next = random(seed);
  const pick = (list) => list[Math.floor(next() * list.length)];
  const parts = [];
  for (let i = 0; i < specks; i += 1) {
    const radius = pick([0.35, 0.35, 0.45, 0.45, 0.55, 0.55, 0.55, 0.7, 0.9, 0.9, 1.15]);
    const x = (next() * SIZE).toFixed(1);
    const y = (next() * SIZE).toFixed(1);
    const opacity = (0.3 + next() * 0.7).toFixed(2);
    parts.push(`<circle cx="${x}" cy="${y}" r="${radius}" fill="${pick(colours)}" opacity="${opacity}"/>`);
  }
  for (let i = 0; i < stars; i += 1) {
    const x = 20 + next() * (SIZE - 40);
    const y = 20 + next() * (SIZE - 40);
    const r = 2.6 + next() * 2.8;
    const k = r * 0.08;
    const f = (n) => n.toFixed(1);
    parts.push(
      `<path d="M${f(x)} ${f(y - r)}C${f(x + k)} ${f(y - k)} ${f(x + k)} ${f(y - k)} ${f(x + r * 0.8)} ${f(y)}C${f(x + k)} ${f(y + k)} ${f(x + k)} ${f(y + k)} ${f(x)} ${f(y + r)}C${f(x - k)} ${f(y + k)} ${f(x - k)} ${f(y + k)} ${f(x - r * 0.8)} ${f(y)}C${f(x - k)} ${f(y - k)} ${f(x - k)} ${f(y - k)} ${f(x)} ${f(y - r)}Z" fill="${pick(colours)}" opacity="${(0.7 + next() * 0.3).toFixed(2)}"/>`,
    );
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${SIZE} ${SIZE}" width="${SIZE}" height="${SIZE}">${parts.join('')}</svg>`;
}

// White and warm specks for hot pink surfaces. Pink specks for the light pink ground.
const WHITE = ['#FFFFFF', '#FFFFFF', '#FFFFFF', '#FFFFFF', '#FFE8C9', '#FFE3EE', '#FFF3E2'];
const ROSE = ['#FFFFFF', '#FFFFFF', '#FF9CC5', '#FF7DB8', '#FF2E8F', '#FFB8D6'];
const TILES = {
  'light-a': tile(11, { specks: 260, stars: 9, colours: WHITE }),
  'light-b': tile(29, { specks: 260, stars: 9, colours: WHITE }),
  'rose-a': tile(47, { specks: 190, stars: 7, colours: ROSE }),
  'rose-b': tile(83, { specks: 190, stars: 7, colours: ROSE }),
};

async function main() {
  const out = path.join(__dirname, '..', 'assets', 'glitter');
  await mkdir(out, { recursive: true });
  const browser = await chromium.launch();
  // One file per screen density: plain for the web, @2x and @3x for iPhones.
  for (const scale of [1, 2, 3]) {
    const page = await browser.newPage({ viewport: { width: SIZE, height: SIZE }, deviceScaleFactor: scale });
    for (const [name, svg] of Object.entries(TILES)) {
      await page.setContent(`<body style="margin:0;background:transparent">${svg}</body>`);
      const png = await page.screenshot({ omitBackground: true, clip: { x: 0, y: 0, width: SIZE, height: SIZE } });
      await writeFile(path.join(out, `${name}${scale === 1 ? '' : `@${scale}x`}.png`), png);
      console.log(name, `${scale}x`, png.length);
    }
    await page.close();
  }
  await browser.close();
}

main();
