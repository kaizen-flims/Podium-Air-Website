import { chromium } from 'playwright';
import { board } from '../tests/board-db.mjs';
import { readFile, mkdir } from 'node:fs/promises';
import { resolve, extname, sep } from 'node:path';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';

const { db, run, password } = await board();
const root = resolve('dist');
const mime = {
  '.html': 'text/html',
  '.css': 'text/css',
  '.js': 'text/javascript',
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.woff': 'font/woff',
};
const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://localhost:8080');
    if (url.pathname === '/api/community') {
      const chunks = [];
      for await (const b of req) chunks.push(b);
      const response = await run(
        new Request(url, { method: 'POST', headers: req.headers, body: Buffer.concat(chunks) }),
      );
      res.writeHead(response.status, Object.fromEntries(response.headers));
      res.end(await response.text());
      return;
    }
    const path = resolve(root, '.' + (url.pathname === '/' ? '/index.html' : url.pathname));
    assert(path.startsWith(root + sep));
    const bytes = await readFile(path);
    res.writeHead(200, { 'Content-Type': mime[extname(path)] || 'application/octet-stream' });
    res.end(bytes);
  } catch {
    res.writeHead(404);
    res.end();
  }
});
await new Promise((done) => server.listen(8080, '127.0.0.1', done));
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
const errors = [];
await mkdir('download-verification', { recursive: true });
try {
  const base = 'http://localhost:8080';
  const page = async (width, colorScheme) => {
    const p = await browser.newPage({
      viewport: { width, height: 860 },
      colorScheme,
      reducedMotion: 'reduce',
    });
    p.setDefaultTimeout(6000);
    p.on('pageerror', (e) => errors.push(e.message));
    await p.route(/^https:/, (route) => route.abort());
    return p;
  };
  const mobile = await page(390, 'light'),
    other = await page(1280, 'dark');
  const bounds = async (p) =>
    assert(
      await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      'horizontal overflow on ' + p.url(),
    );
  await mobile.goto(base);
  for (const width of [320, 360, 390, 421, 768, 810, 1024]) {
    await mobile.setViewportSize({ width, height: 860 });
    const right = await mobile.locator('.nav-download').evaluate((n) => n.getBoundingClientRect().right);
    assert(right <= width, 'Header overflow at ' + width + 'px. Right edge ' + right);
  }
  await mobile.setViewportSize({ width: 390, height: 860 });
  await mobile.getByRole('link', { name: 'Community', exact: true }).click();
  await mobile.locator('.empty').waitFor();
  await mobile.click('#newBug');
  await mobile.click('#report button');
  assert(await mobile.locator('#report:invalid').count());
  await mobile.locator('#formTitle').click();
  await mobile.evaluate(() => scrollTo(0, 0));
  await mobile.screenshot({ path: 'download-verification/board-form.png', fullPage: true });
  await bounds(mobile);
  for (const [key, value] of Object.entries({
    title: 'Playback stops when skipping a song',
    device: 'Redmi Note 13 5G',
    version: '2.2.1',
    android: '15',
    description: 'Playback stops until I press play again.',
    steps: 'Open the player and tap next.',
  }))
    await mobile.fill('#report [name=' + key + ']', value);
  await mobile.selectOption('[name=frequency]', 'Frequently');
  await mobile.selectOption('[name=category]', 'Playback');
  await mobile.setInputFiles('[name=photos]', 'assets/favicon.png');
  await mobile.click('#report button');
  await mobile.locator('.notice').waitFor();
  await other.goto(base + '/community.html');
  await other.getByText('No open bugs yet').waitFor();
  await other.click('#dev');
  await other.fill('[name=password]', 'wrong');
  await other.click('#adminForm .primary');
  await other.getByText('Incorrect developer password.').waitFor();
  await other.fill('[name=password]', password);
  await other.click('#adminForm .primary');
  await other.click('.row h3 a');
  await other.click('summary');
  await other.locator('details img').waitFor();
  await other.selectOption('[name=status]', 'Investigating');
  await other.click('#manage button');
  await other.getByText('Report updated.').waitFor();
  await other.click('#dev');
  await other.locator('#share').waitFor();
  assert.equal(await other.locator('details img').count(), 0);
  await other.click('[data-vote]');
  await other.getByText(/2 affected/).waitFor();
  await other.fill('#reply textarea', 'Same issue here when I skip songs on Wi-Fi.');
  await other.click('#reply button');
  await other.locator('.comment').waitFor();
  assert.equal(await other.locator('.comment img').count(), 0);
  await other.reload();
  await other.locator('[data-vote][aria-pressed=true]').waitFor();
  await mobile.reload();
  await mobile.locator('.comment').waitFor();
  await mobile.fill('#reply textarea', '<img src=x onerror=alert(1)>');
  await mobile.click('#reply button');
  await mobile.locator('.comment').nth(1).waitFor();
  assert.equal(await mobile.locator('.comment img').count(), 0);
  await mobile.locator('[data-flag]').last().click();
  await mobile.getByText('Reported', { exact: true }).waitFor();
  await other.click('#dev');
  await other.fill('[name=password]', password);
  await other.click('#adminForm .primary');
  await other.locator('[data-dismiss]').waitFor();
  other.once('dialog', (dialog) => dialog.accept());
  await other.locator('[data-remove]').last().click();
  await other.locator('[data-dismiss]').waitFor({ state: 'detached' });
  await other.click('#dev');
  await other.locator('#share').waitFor();
  await mobile.reload();
  await mobile.locator('.comment').waitFor();
  assert.equal(await mobile.locator('.comment').count(), 1);
  await bounds(mobile);
  await mobile.screenshot({ path: 'download-verification/board-discussion.png', fullPage: true });
  await mobile.click('.back');
  await other.click('.back');
  for (const p of [mobile, other]) {
    await p.locator('.row').waitFor();
    await bounds(p);
    await p.screenshot({ path: 'download-verification/board-' + p.viewportSize().width + '.png' });
  }
  await mobile.setViewportSize({ width: 320, height: 760 });
  await bounds(mobile);
  await mobile.click('#newBug');
  await mobile.fill('[name=title]', 'Playback stops');
  await mobile.locator('#similar a').waitFor();
  await mobile.click('#compose .back');
  await mobile.click('#newIdea');
  await mobile.selectOption('[name=category]', 'Widgets');
  await mobile.fill('[name=title]', 'Bigger widgets');
  await mobile.fill('[name=description]', 'Add a full width home screen widget.');
  await mobile.click('#report button');
  await mobile.locator('.notice').waitFor();
  await bounds(mobile);
  assert.deepEqual(errors, []);
  console.log(
    'PASS: responsive navigation, private review, screenshot isolation, vote persistence, comments, suggestions and feature requests.',
  );
} finally {
  await browser.close();
  server.close();
  await db.close();
}
