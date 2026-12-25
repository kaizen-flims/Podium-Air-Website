const $ = (s) => document.querySelector(s);
const board = $('#board'),
  compose = $('#compose'),
  detail = $('#detail'),
  form = $('#report'),
  sort = $('#sort'),
  search = $('#search');
const endpoint = ['localhost', '127.0.0.1'].includes(location.hostname)
  ? '/api/community'
  : 'https://fzrwwoxmerbikopwitcf.supabase.co/functions/v1/community';
let visitor = crypto.randomUUID(),
  persistent = false;
try {
  const key = 'pa.board.id';
  visitor = localStorage.getItem(key) || visitor;
  localStorage.setItem(key, visitor);
  persistent = true;
} catch {}
let admin = '',
  kind = 'bug',
  offset = 0,
  threadOffset = 0,
  revision = 0,
  timer,
  toastTimer,
  idea = false;
const idText = (n) => 'PA-' + n;
const date = (v) =>
  new Date(v).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
const esc = (v) =>
  String(v ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
const option = (v, selected) =>
  '<option ' + (v === selected ? 'selected' : '') + '>' + esc(v) + '</option>';
const priority = (r) =>
  r.priority ||
  (r.urgent || r.votes >= 100 ? 'Critical' : r.votes >= 30 ? 'High' : r.votes >= 10 ? 'Medium' : 'Low');
function toast(s) {
  $('#toast').textContent = s;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => ($('#toast').textContent = ''), 4500);
}
async function api(op, data = {}, key = admin) {
  let response;
  try {
    response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...data, op, visitor, admin: key }),
      signal: AbortSignal.timeout(20000),
      credentials: 'omit',
    });
  } catch {
    throw new Error('Could not reach Community. Check your connection and try again.');
  }
  const result = await response.json().catch(() => null);
  if (result?.error === 'Invalid or expired developer key.' && admin) {
    location.reload();
    throw new Error('Developer session expired.');
  }
  if (!result || !response.ok || result.error)
    throw new Error(result?.error || 'Community is unavailable. Please retry.');
  return result;
}
function meta(r) {
  return `<div class="meta"><span class="status ${r.status === 'Resolved' ? 'done' : ''}">${esc(r.status)}</span>
 ${esc(r.release)} · ${idText(r.id)} · ${esc(r.category)}${r.kind === 'idea' ? ' · Feature' : ''}
 ${admin ? ' · ' + esc(priority(r)) + ' priority' + (r.flags ? ' · ' + r.flags + ' flagged' : '') : ''}</div>`;
}
const unit = (r) => (r.kind === 'bug' ? 'affected' : 'supporting');
const publicReport = (r) => !['Pending', 'Hidden', 'Merged'].includes(r.status);
function vote(r, full = false) {
  const label =
    r.kind === 'bug'
      ? r.voted
        ? 'You’re affected'
        : 'I’m affected too'
      : r.voted
        ? 'Supported'
        : 'Support this idea';
  const locked = r.mine || !publicReport(r);
  return `<button class="${full ? '' : 'vote'}" data-vote="${r.id}" aria-pressed="${r.voted}" ${locked ? 'disabled' : ''} aria-label="${esc(r.title)}, ${r.votes} ${unit(r)}. ${locked ? 'Vote recorded' : label}">
 ${full ? (r.mine ? 'Your report' : label) + ' · ' + r.votes + ' ' + unit(r) : '<b>' + (r.voted ? '✓ ' : '') + r.votes + '</b><span>' + unit(r) + '</span>'}</button>`;
}
function row(r) {
  return `<article class="row">${vote(r)}<div class="rowmain">${meta(r)}
 <h3><a href="#report/${r.id}">${esc(r.title)}</a></h3>
 <div class="rowfoot"><span>${date(r.created)}</span><a href="#report/${r.id}">${r.comments} comment${r.comments === 1 ? '' : 's'} →</a></div></div></article>`;
}
function pager(at, more) {
  return (
    (at ? '<button data-page="-1">← Previous</button>' : '') +
    (more ? '<button data-page="1">Next →</button>' : '')
  );
}
function errorPanel(container, e) {
  container.innerHTML =
    '<div class="empty"><p>' + esc(e.message) + '</p><button data-retry>Try again</button></div>';
}
async function feed() {
  const rev = ++revision;
  $('#pages').replaceChildren();
  sort.hidden = !kind;
  $('#hint').textContent = !kind
    ? persistent
      ? 'Reports submitted in this browser, including those awaiting review.'
      : 'Storage is off. Reports are only linked until you leave this page.'
    : admin
      ? 'Developer mode · ' +
        (sort.value === 'Review'
          ? 'Pending reports and flagged comments.'
          : 'Open a report to manage it.')
      : '';
  try {
    const data = await api('list', {
      kind,
      offset,
      sort: kind ? sort.value : 'My reports',
      q: search.value.trim(),
    });
    if (rev !== revision) return;
    const entries = data.items.slice(0, 20);
    const empty = search.value.trim()
      ? 'No matching reports'
      : !kind
        ? 'No reports from this browser'
        : sort.value === 'Review'
          ? 'All caught up'
          : sort.value === 'Resolved'
            ? 'No resolved reports yet'
            : kind === 'bug'
              ? 'No open bugs yet'
              : 'No feature requests yet';
    $('#list').innerHTML =
      entries.map(row).join('') ||
      `<div class="empty"><h2>${empty}</h2><p>${search.value.trim() ? 'Try a shorter title or a category.' : !kind ? 'Submit a report to follow its progress here.' : sort.value === 'Review' ? 'The review queue is empty.' : 'New reports appear here after review.'}</p></div>`;
    $('#pages').innerHTML = pager(offset, data.items.length > 20);
  } catch (e) {
    if (rev === revision) errorPanel($('#list'), e);
  }
}
function moderation(r) {
  if (!admin) return '';
  return `<details><summary>Manage report · ${esc(priority(r))} priority</summary>
 ${(r.images || []).map((src) => '<img loading="lazy" alt="Private screenshot" src="' + esc(src) + '">').join('')}
 ${
   r.status === 'Merged'
     ? ''
     : `<form id="manage">
 <div class="pair"><label>Status<select name="status">${['Pending', 'Open', 'Investigating', 'In progress', 'Fix ready', 'Resolved', 'Hidden'].map((v) => option(v, r.status)).join('')}</select></label>
 <label>Priority<select name="priority"><option value="">Automatic</option>${['Low', 'Medium', 'High', 'Critical'].map((v) => option(v, r.priority)).join('')}</select></label></div>
 <label>Fix version or cloud update<input name="release" maxlength="60" value="${esc(r.release)}"></label><p role="alert"></p><button class="primary">Save changes</button></form>
 <form id="merge"><label>Merge into an existing public report<input name="target" type="number" min="1" required placeholder="Report number"></label><small>Combines votes and moves comments. Screenshots stay on the original report.</small><p role="alert"></p><button>Merge duplicate</button></form>`
 }
 </details>`;
}
function comment(c) {
  return `<article class="comment"><div class="meta"><strong>${esc(c.name)}</strong>${c.official ? '<span class="official">✓ Developer</span>' : ''} · ${date(c.created)} ${c.flagged ? '· Flagged' : ''}</div>
 <p class="text">${esc(c.body)}</p>
 ${admin ? `<button class="link" data-remove="${c.id}">Remove</button> ${c.flagged ? `<button class="link" data-dismiss="${c.id}">Dismiss flag</button>` : ''}` : c.official ? '' : `<button class="link" data-flag="${c.id}">Report comment</button>`}</article>`;
}
async function show(id) {
  const rev = ++revision;
  try {
    const r = await api('detail', { id, offset: threadOffset });
    if (rev !== revision) return;
    detail.innerHTML = `<button class="link back">← Community</button>
   ${r.status === 'Pending' ? '<p class="notice">Awaiting developer review. ' + (admin ? 'Set the status to Open to publish.' : 'You can follow this report under My reports in this browser.') + '</p>' : ''}
   ${r.target ? '<p class="notice">Merged into <a href="#report/' + r.target + '">' + idText(r.target) + '</a></p>' : ''}
   ${meta(r)}<h1>${esc(r.title)}</h1>
   <p class="muted text">${esc(r.name)} · ${date(r.created)}</p>
   <p class="text">${esc(r.description)}</p>
   ${
     r.steps
       ? `<h3>Steps to reproduce</h3><p class="text">${esc(r.steps)}</p>
   <p class="muted text">${esc(r.device)} · Android ${esc(r.android)} · Podium Air ${esc(r.version)} · ${esc(r.frequency)}</p>`
       : ''
   }
   ${publicReport(r) ? '<div class="actions">' + vote(r, true) + '<button id="share">Copy link</button></div>' : ''}
   ${moderation(r)}
   ${
     publicReport(r) || admin
       ? `<hr><h2 id="discussion">Discussion (${r.comments})</h2>
   ${r.thread.slice(0, 50).map(comment).join('')}<div class="actions">${pager(threadOffset, r.thread.length > 50)}</div>
   ${
     r.status === 'Merged'
       ? ''
       : `<form id="reply">
   <label>${admin ? 'Official developer reply' : 'Add a public comment *'}<textarea required name="body" rows="3" maxlength="1500" placeholder="What happened on your device?"></textarea></label>
   ${admin ? '' : '<label>Name (optional)<input name="name" maxlength="40" placeholder="Anonymous" autocomplete="off"></label><small>Comments are public. Leave out contact details and private links.</small>'}
   <p role="alert"></p><button class="primary">Post comment</button></form>`
   }`
       : ''
   }`;
    bind('#reply', async (data) => {
      await api('comment', { id, ...data });
      threadOffset = Math.floor(r.comments / 50) * 50;
      await show(id);
      toast('Comment posted.');
      $('#reply')?.scrollIntoView({ block: 'end' });
    });
    bind('#manage', async (data) => {
      await api('update', { id, ...data });
      await show(id);
      toast('Report updated.');
    });
    bind('#merge', async (data) => {
      if (!confirm('Merge into PA-' + data.target + '? This cannot be undone.')) return;
      await api('merge', { id, target: Number(data.target) });
      location.hash = 'report/' + data.target;
    });
  } catch (e) {
    if (rev === revision) {
      errorPanel(detail, e);
      detail.insertAdjacentHTML('afterbegin', '<button class="link back">← Community</button>');
    }
  }
}
function bind(selector, action) {
  const f = $(selector);
  if (!f) return;
  f.onsubmit = async (ev) => {
    ev.preventDefault();
    const btn = ev.submitter || f.querySelector('button');
    const alert = f.querySelector('[role=alert]');
    alert.textContent = '';
    if (btn.disabled) return;
    btn.disabled = true;
    try {
      await action(Object.fromEntries(new FormData(f)));
    } catch (e) {
      alert.textContent = e.message;
    } finally {
      btn.disabled = false;
    }
  };
}
async function image(file) {
  if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > 8 * 1024 * 1024)
    throw new Error('Choose a PNG, JPEG or WebP under 8 MB.');
  const bitmap = await createImageBitmap(file);
  const canvas = document.createElement('canvas');
  try {
    for (const side of [1600, 1200, 900]) {
      const scale = Math.min(1, side / Math.max(bitmap.width, bitmap.height));
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      const url = canvas.toDataURL('image/jpeg', 0.8);
      if (url.startsWith('data:image/jpeg;') && url.length <= 700000) return url;
    }
    throw new Error('Choose a smaller screenshot.');
  } finally {
    bitmap.close();
  }
}
bind('#report', async (data) => {
  const files = [...form.elements.photos.files];
  if (files.length > 2) throw new Error('Choose at most two screenshots.');
  delete data.photos;
  const kind = idea ? 'idea' : 'bug';
  const images = await Promise.all(files.map(image));
  const result = await api('submit', { ...data, kind, images });
  form.reset();
  $('#similar').replaceChildren();
  location.hash = 'report/' + result.id;
  toast(idText(result.id) + ' received.');
});
let suggestion = 0;
function similar() {
  const request = ++suggestion;
  const q = form.elements.title.value.trim();
  $('#similar').replaceChildren();
  if (q.length < 4) return;
  clearTimeout(timer);
  timer = setTimeout(async () => {
    try {
      const words = q
        .toLowerCase()
        .split(/\s+/)
        .filter((w) => w.length > 3)
        .sort((a, b) => b.length - a.length);
      const data = await api('list', {
        offset: 0,
        sort: 'Most affected',
        kind: idea ? 'idea' : 'bug',
        q: words[0] || q,
      });
      if (request !== suggestion || compose.hidden) return;
      const score = (r) => words.filter((w) => r.title.toLowerCase().includes(w)).length;
      const matches = data.items
        .filter(publicReport)
        .sort((a, b) => score(b) - score(a))
        .slice(0, 3);
      if (matches.length)
        $('#similar').innerHTML =
          'Already reported? Open a match to add your vote.' +
          matches
            .map((r) => `<a href="#report/${r.id}">${esc(r.title)} · ${r.votes} ${unit(r)}</a>`)
            .join('');
    } catch {
      /* Suggestions never block reporting. */
    }
  }, 350);
}
form.elements.title.oninput = similar;
function current() {
  return Number(location.hash.match(/^#report\/(\d+)$/)?.[1]);
}
window.addEventListener('pagehide', () => {
  if (admin) {
    admin = '';
    detail.replaceChildren();
    $('#list').replaceChildren();
  }
});
window.addEventListener('pageshow', (e) => {
  if (e.persisted) location.reload();
});
function route() {
  clearTimeout(timer);
  revision++;
  threadOffset = 0;
  const id = current();
  const writing = ['#bug', '#idea'].includes(location.hash);
  board.hidden = writing || !!id;
  compose.hidden = !writing;
  detail.hidden = !id;
  detail.replaceChildren();
  if (id) {
    detail.textContent = 'Loading report…';
    show(id);
  } else if (writing) {
    idea = location.hash === '#idea';
    $('#bugFields').disabled = $('#bugFields').hidden = idea;
    $('#formTitle').textContent = idea ? 'Request a feature' : 'Report a bug';
    $('#descLabel').textContent = idea ? 'What would you like to do? *' : 'What happened? *';
    form.elements.description.placeholder = idea
      ? 'How would this improve your experience?'
      : 'Describe what you saw and what you expected.';
    form.elements.title.placeholder = idea ? 'Summarize your idea' : 'What went wrong?';
    similar();
  } else feed();
  window.scrollTo(0, 0);
}
function startReport(type) {
  if (idea !== (type === 'idea')) {
    form.reset();
    form.querySelector('[role=alert]').textContent = '';
  }
  location.hash = type;
}
$('#newBug').onclick = () => startReport('bug');
$('#newIdea').onclick = () => startReport('idea');
$('#tabs').onclick = (e) => {
  if (e.target.dataset.kind === undefined) return;
  kind = e.target.dataset.kind;
  for (const b of $('#tabs').children) b.setAttribute('aria-pressed', b === e.target);
  sort.value = 'Trending';
  search.value = '';
  offset = 0;
  feed();
};
sort.onchange = () => {
  offset = 0;
  feed();
};
search.oninput = () => {
  clearTimeout(timer);
  revision++;
  offset = 0;
  timer = setTimeout(feed, 250);
};
document.addEventListener('click', async (e) => {
  const b = e.target.closest('button');
  if (!b || b.disabled) return;
  const d = b.dataset,
    id = current();
  if (b.classList.contains('back')) {
    location.hash = 'board';
    return;
  }
  if ('retry' in d) {
    route();
    return;
  }
  if (d.page) {
    if (id) {
      threadOffset += Number(d.page) * 50;
      await show(id);
      $('#discussion')?.scrollIntoView();
    } else {
      offset += Number(d.page) * 20;
      await feed();
      $('.filters').scrollIntoView();
    }
    return;
  }
  if (b.id === 'share') {
    try {
      await navigator.clipboard.writeText(location.href);
      toast('Link copied.');
    } catch {
      prompt('Copy this link', location.href);
    }
    return;
  }
  const op = ['vote', 'flag', 'remove', 'dismiss'].find((k) => d[k]);
  if (!op) return;
  if (op === 'remove' && !confirm('Remove this comment from public view?')) return;
  b.disabled = true;
  try {
    if (op === 'vote')
      await api('vote', { id: Number(d.vote), active: b.getAttribute('aria-pressed') !== 'true' });
    else await api(op, { id, comment: Number(d[op]) });
    if (op === 'flag') {
      toast('Flagged for developer review.');
      b.textContent = 'Reported';
      return;
    }
    if (!id) {
      if (!board.hidden) await feed();
    } else if (id === current()) {
      const draft = $('#reply') ? new FormData($('#reply')) : null;
      await show(id);
      if (draft && $('#reply')) for (const [k, v] of draft) $('#reply').elements[k].value = v;
    }
  } catch (err) {
    toast(err.message);
  } finally {
    b.disabled = false;
  }
});
const login = $('#login');
const access = $('#adminForm');
function setupMode(enabled) {
  access.reset();
  access.querySelector('[role=alert]').textContent = '';
  $('#setupField').hidden = $('#repeatField').hidden = !enabled;
  access.elements.code.disabled = access.elements.repeat.disabled = !enabled;
  access.elements.password.autocomplete = enabled ? 'new-password' : 'current-password';
  access.elements.password.minLength = enabled ? 11 : 1;
  access.querySelector('.primary').textContent = enabled ? 'Set password' : 'Sign in';
  $('#setupToggle').textContent = enabled ? 'Back to sign in' : 'Set or reset password';
  $('#accessHint').textContent = enabled
    ? 'Enter your private setup code and a new password. Use 15 or more characters if possible.'
    : 'Sign in to review reports and moderate discussions.';
}
$('#dev').onclick = async () => {
  if (admin) {
    try {
      const token = admin;
      admin = '';
      revision++;
      detail.replaceChildren();
      $('#list').replaceChildren();
      $('#dev').disabled = true;
      await api('logout', {}, token);
    } catch {
      toast('Could not reach the server. Clearing this tab.');
    } finally {
      admin = '';
      location.reload();
    }
    return;
  }
  if (!['podiumair.pages.dev', 'localhost', '127.0.0.1'].includes(location.hostname)) {
    location.assign('https://podiumair.pages.dev/community');
    return;
  }
  setupMode(false);
  login.showModal();
};
$('#setupToggle').onclick = () => setupMode($('#setupField').hidden);
$('#cancel').onclick = () => login.close();
login.onclose = () => access.reset();
bind('#adminForm', async ({ password, code, repeat }) => {
  const setup = !$('#setupField').hidden;
  if (setup && password !== repeat) throw new Error('The passwords don’t match.');
  const result = await api(setup ? 'setup' : 'login', { password, code: code?.trim() }, '');
  if (!login.open) {
    await api('logout', {}, result.token);
    return;
  }
  admin = result.token;
  setTimeout(() => { if (admin === result.token) location.reload(); }, 12 * 60 * 60 * 1000);
  login.close();
  $('#dev').textContent = 'Exit developer mode';
  sort.prepend(new Option('Review'), new Option('All'));
  sort.value = 'Review';
  kind = 'bug';
  offset = 0;
  search.value = '';
  for (const b of $('#tabs').children) b.setAttribute('aria-pressed', b.dataset.kind === kind);
  if (current()) route();
  else if (board.hidden) location.hash = 'board';
  else feed();
});
window.addEventListener('hashchange', route);
route();
