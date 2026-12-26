import assert from 'node:assert/strict';

export const releaseRoot = 'https://github.com/kaizen-flims/Podium-Air/releases';
const desktop = 'desktop-v2.0.0';
const installers = ['win-x64.exe', 'mac-arm64.dmg', 'mac-x64.dmg', 'linux-x86_64.AppImage', 'linux-amd64.deb'];

// Compare everything outside the release text, links, Linux icon and download list
// to the original visual baseline. Check the release destinations separately.
export function platformMetadata(html) {
  return html
    .replaceAll('Android, Windows and macOS', 'Android, Windows, macOS and Linux')
    .replaceAll('Windows &amp; macOS', 'Windows, macOS &amp; Linux')
    .replaceAll('Windows & macOS', 'Windows, macOS & Linux')
    .replace('          "macOS"\n', '          "macOS",\n          "Linux"\n');
}

export function releaseBaseline(html) {
  return platformMetadata(html)
    .replace(/      <symbol id="platform-linux"[^\n]+\n/, '')
    .replace('macOS <span>·</span> LINUX</p>', 'macOS</p>')
    .replace('releases/tag/desktop-v2.0.0', 'releases/tag/2.0.0')
    .replace('PC v2.0.0</span>', 'Android v2.0.0</span>')
    .replace('>See what’s new </span>', '>See what’s new in V2.0.0 </span>')
    .replace(/<div class="platform-downloads">[\s\S]*?\n    <\/section>/, '<!-- downloads -->\n    </section>');
}

export function verifyRelease(html) {
  const urls = [...html.matchAll(/href="(https:\/\/github.com\/kaizen-flims\/Podium-Air\/releases\/[^"#]+)"/g)].map(m => m[1]);
  assert.deepEqual(urls.sort(), [
    releaseRoot + '/tag/' + desktop, releaseRoot + '/tag/' + desktop,
    releaseRoot + '/tag/2.2.2', releaseRoot + '/download/2.2.2/Podium-Air-v2.2.2.apk',
    ...installers.map(name => `${releaseRoot}/download/${desktop}/Podium-Air-2.0.0-${name}`)
  ].sort());
  assert(html.includes('id="platform-linux"'));
  assert(html.includes('class="release-version">PC v2.0.0</span>'));
  assert(html.includes('class="version-text" href="' + releaseRoot + '/tag/2.2.2">v2.2.2</a>'));
  for (const platform of ['android', 'windows', 'macos', 'linux']) {
    assert.equal(html.split(`data-platform="${platform}"`).length, 2);
  }
  assert(!html.includes('desktop-v1.0.1-beta1'));
}
