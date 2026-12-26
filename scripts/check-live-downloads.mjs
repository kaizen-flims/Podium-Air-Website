import { verifyRelease } from './desktop-release.mjs';
import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
const origin = 'https://podiumair.pages.dev';
let last;
for (let attempt = 0; attempt < 30; attempt++) {
  try {
    const response = await fetch(origin + '/?release-check=' + Date.now(), { signal: AbortSignal.timeout(10000) });
    assert(response.ok);
    const html = await response.text();
    assert(html.includes('Less noise.<br>More music.'), 'Reboot not deployed yet');
    for (const id of ['downloads-count', 'download-count', 'growth-graph', 'journey', 'download']) {
      assert(html.includes('id="' + id + '"'), 'Missing ' + id);
    }
    verifyRelease(html);
    assert(html.includes('Download Podium Air for Android'));
    assert(html.includes('Download Podium Air for Linux'));
    await writeFile('download-verification/live-result.txt', 'Verified the Cloudflare homepage and all five Podium Air PC installer URLs, desktop tag and Android APK.');
    console.log('Verified desktop-v2.0.0 and Android 2.2.2 on ' + origin);
    process.exit(0);
  } catch (error) { last = error; }
  await new Promise(resolve => setTimeout(resolve, 5000));
}
throw last;
