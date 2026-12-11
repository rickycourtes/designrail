// Records the card hover loop: designrail's real demo (demo/theme.html, the real
// foundation.css) as the five core tokens are set on the right panel one at a
// time. Writes assets/loop.webp (plays once, then rests on its last frame) and
// assets/loop-rest.webp (that last frame, the same look as assets/screenshot.webp).
// Needs network once, for the demo's Google Font. Uses the installed Google
// Chrome through playwright-core; set CHROME_PATH to use another Chromium.
// usage: npm run loop [-- out.webp width]
import { chromium } from 'playwright-core';
import sharp from 'sharp';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = process.argv[2] ?? join(root, 'assets/loop.webp');
const width = Number(process.argv[3] ?? 720);
const demo = pathToFileURL(join(root, 'demo/theme.html')).href;

const FIVE = [
  ['--surface', '#1c1612'],
  ['--text', '#f2e9df'],
  ['--accent', '#ff8a3d'],
  ['--text-on-accent', '#1c1612'],
  ['--font-ui', "'Avenir Next', Avenir, 'Nunito Sans', sans-serif"],
];
const DELAY = { first: 800, step: 600, hold: 2600 };

const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' });
try {
  const page = await browser.newPage({ viewport: { width: 840, height: 525 }, deviceScaleFactor: width / 840, colorScheme: 'light' });
  await page.goto(demo, { waitUntil: 'networkidle' });
  const themed = page.frames()[2];                       // the right panel
  await themed.evaluate(() => { document.getElementById('five-tokens').media = 'not all'; });   // start on the default theme
  await page.waitForTimeout(700);                        // let the foundation's colour transitions settle
  // a chip, in the page around the panels, naming the token being set
  await page.evaluate(() => {
    const c = document.createElement('div');
    c.id = 'chip';
    c.style.cssText = 'position:fixed;left:50%;bottom:34px;transform:translateX(25%);font:600 13px ui-monospace,Menlo,monospace;background:#1b1b20;color:#f2e9df;padding:7px 12px;border-radius:9px;opacity:0;box-shadow:0 6px 18px #0004;white-space:nowrap';
    document.body.append(c);
  });
  const shot = () => page.screenshot({ type: 'png' });
  const frames = [await shot()], delay = [DELAY.first];
  for (const [name, value] of FIVE) {
    await themed.evaluate(([n, v]) => document.documentElement.style.setProperty(n, v), [name, value]);
    await page.evaluate(([n, v]) => { const c = document.getElementById('chip'); c.textContent = `${n}: ${v.split(',')[0].replace(/'/g, '')}`; c.style.opacity = 1; }, [name, value]);
    for (const f of page.frames()) await f.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(500);
    frames.push(await shot());
    delay.push(DELAY.step);
  }
  // final frame: the chip goes, as in the README image
  await page.evaluate(() => { document.getElementById('chip').style.opacity = 0; });
  await page.waitForTimeout(500);
  frames.push(await shot());
  delay.push(DELAY.hold);

  const meta = await sharp(frames[0]).metadata();
  const raw = await Promise.all(frames.map(f => sharp(f).ensureAlpha().raw().toBuffer()));
  await sharp(Buffer.concat(raw), { raw: { width: meta.width, height: meta.height * frames.length, channels: 4, pageHeight: meta.height } })
    .webp({ quality: 78, effort: 6, loop: 1, delay })
    .toFile(out);
  await sharp(frames.at(-1)).webp({ quality: 82, effort: 6 }).toFile(out.replace(/\.webp$/, '-rest.webp'));
  console.log(`wrote ${out} (${frames.length} frames)`);
} finally {
  await browser.close();
}
