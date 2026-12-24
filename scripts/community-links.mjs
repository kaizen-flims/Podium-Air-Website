import assert from 'node:assert/strict';

// Compare the rest of the page to the existing exact visual/SEO baselines.
export function withoutCommunityLinks(html) {
  const nav = '<a href="community.html">Community</a>';
  const footer = '<a href="community.html#bug">Report a bug</a>';
  assert(html.includes(nav + '<a href="#download" class="nav-download">'));
  assert(html.includes(footer + '<a href="privacy.html">Privacy</a>'));
  return html.replace(nav, '').replace(footer, '');
}
