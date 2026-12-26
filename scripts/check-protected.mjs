import { platformMetadata, releaseBaseline, verifyRelease } from './desktop-release.mjs';
import { withoutCommunityLinks } from './community-links.mjs';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { removeApprovedV1Rules } from './v1-css-cleanup.mjs';
const base = 'b8b23ef97b877d96d229b47a725fea2356e6b59f';
const releaseBase = '73bee5dc3e4ccba2ee98019dd67c174ca9398813';
const before = path => execFileSync('git', ['show', `${path === 'assets/podium-air-icon.webp' ? releaseBase : base}:${path}`]);
for (const path of ['intro-gate.js', 'src/intro.tsx', 'src/intro.css', 'components/ui/shader-animation.tsx', 'components/ui/web-gl-shader.tsx', 'components/ui/liquid-glass-button.tsx', 'assets/red-record.webp', 'assets/podium-air-icon.webp', 'download-counter.js', 'functions/api/downloads.js', 'robots.txt']) {
  assert(before(path).equals(readFileSync(path)), `Protected file changed: ${path}`);
}
assert.equal(readFileSync('styles.css', 'utf8'), removeApprovedV1Rules(before('styles.css').toString()), 'Only the approved unused V1 CSS rules may be deleted; all retained styles are protected');
// Only the release badge changed. Keep the motion, download and header code exact.
const protectedHero = source => source.replace('import { flushSync } from "react-dom"\n', '')
  .replace(/const announcement = [\s\S]*?\n}\n/, '');
const hero = readFileSync('src/hero.tsx', 'utf8');
assert.equal(protectedHero(hero), protectedHero(before('src/hero.tsx').toString()));
assert(hero.includes('releaseLink.querySelector(".release-version")?.textContent'));
const old = execFileSync('git', ['show', `${releaseBase}:index.html`]).toString();
const original = withoutCommunityLinks(readFileSync('index.html', 'utf8'));
verifyRelease(original);
const current = releaseBaseline(original);
const baseline = releaseBaseline(old);
for (const pattern of [/<header[\s\S]*?<\/header>/, /<section class="hero[\s\S]*?<\/section>/, /<div id="intro-root"[^\n]+/]) assert.equal(current.match(pattern)[0], baseline.match(pattern)[0]);
const meta = html => html.match(/<meta[^>]+>/g);
// PR #18 approved new SEO metadata; keep all visual baselines above unchanged.
const approvedSEO = platformMetadata(execFileSync('git', ['show', '31a88875126165796dbf0c589b2c5ea4bd9d5c96:index.html']).toString().replaceAll('podium-air-website.pages.dev', 'podiumair.pages.dev'));
// The approved social card is checked separately below.
const unchangedMeta = html => meta(html).filter(tag => !/^<meta (?:property="og:image(?::type)?"|name="twitter:image") /.test(tag));
assert.deepEqual(unchangedMeta(current), unchangedMeta(approvedSEO), 'Approved SEO metadata must stay unchanged');
for (const pattern of [/<title>[\s\S]*?<\/title>/, /<link rel="canonical"[^>]+>/]) {
  assert.equal(current.match(pattern)?.[0], approvedSEO.match(pattern)[0], 'Approved title and canonical must stay unchanged');
}
// Creator identity adds only explicit Person relationships to the approved graph.
const schema = html => JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
const expectedSchema = schema(approvedSEO);
const profile = schema(readFileSync('prem.html', 'utf8'));
assert.equal(profile['@type'], 'ProfilePage');
assert.equal(profile.mainEntity.name, 'Prem Das');
assert.equal(profile.mainEntity['@id'], 'https://podiumair.pages.dev/prem#person');
assert.deepEqual(profile.mainEntity.sameAs, ['https://www.instagram.com/nottt.premm/', 'https://github.com/kaizen-flims']);
expectedSchema['@graph'][0].creator = { '@id': profile.mainEntity['@id'] };
expectedSchema['@graph'][2].maintainer = { '@id': profile.mainEntity['@id'] };
expectedSchema['@graph'].push(profile.mainEntity);
assert.deepEqual(schema(current), expectedSchema, 'Preserve the linked creator identity and current platform list');
// Preserve developer credit and every body byte outside the checked release changes.
assert.equal(current.slice(current.indexOf('<body')), baseline.slice(baseline.indexOf('<body')));
for (const kind of ['property="og:image"', 'name="twitter:image"']) {
  assert(current.includes(`<meta ${kind} content="https://podiumair.pages.dev/assets/social-card-v2.png">`), `Missing approved ${kind} URL`);
}
assert(current.includes('<meta property="og:image:type" content="image/png">'), 'OG PNG type must be declared');
console.log('PASS: checked platform downloads, creator, metadata and protected visual baseline.');
