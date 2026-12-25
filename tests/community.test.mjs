import assert from 'node:assert/strict';
import test from 'node:test';
import { board } from './board-db.mjs';

test('Community uses private storage, review, one vote per browser and moderated comments', async (t) => {
  const { db, run, admin, password, code } = await board();
  t.after(() => db.close());
  const reporter = crypto.randomUUID(),
    reader = crypto.randomUUID();
  const send = async (data, status = 200) => {
    const response = await run(
      new Request('http://localhost/api/community', {
        method: 'POST',
        headers: { Origin: 'http://localhost:8080', 'Content-Type': 'application/json' },
        body: JSON.stringify({ visitor: reporter, ...data }),
      }),
    );
    const result = await response.json();
    assert.equal(response.status, status, JSON.stringify(result));
    return result;
  };
  const bug = {
    op: 'submit',
    kind: 'bug',
    category: 'Playback',
    title: 'Track skips',
    description: 'The next song starts.',
    steps: 'Tap play.',
    version: '2.2.1',
    device: 'Phone',
    android: '15',
    frequency: 'Only once',
  };
  const list = { op: 'list', offset: 0, sort: 'Trending' };
  for (const key of Object.keys(bug)) await send({ ...bug, [key]: ' ' }, 400);
  await send({ ...bug, images: ['data:text/html,not-an-image'] }, 400);
  const images = ['data:image/jpeg;base64,/9j/2Q=='];
  const { id } = await send({ ...bug, images, moderator: true, status: 'Open' });
  const read = { op: 'detail', id, offset: 0 };
  assert.equal((await send(read)).status, 'Pending');
  assert.equal((await send(list)).items[0].name, 'Anonymous');
  assert.deepEqual((await send({ ...list, visitor: reader })).items, []);
  await send({ ...read, visitor: reader }, 400);
  await send({ op: 'vote', id, active: true, visitor: reader }, 400);
  const update = { op: 'update', id, status: 'Open' };
  await send({ ...update, moderator: true }, 400);
  await send({ ...update, admin: 'fake' }, 403);
  await send({ ...update, admin: 'a'.repeat(72) }, 400);
  await assert.rejects(db.query('select pa_board.issue_key()'), /permission denied/);
  assert.deepEqual((await send({ ...read, admin })).images, images);
  await send({ ...update, admin });
  const vote = { op: 'vote', id, active: true, visitor: reader };
  await Promise.all([send(vote), send(vote)]);
  let item = await send({ ...read, visitor: reader });
  assert.equal(item.votes, 2);
  assert.equal(item.images, undefined);
  assert.equal(item.author, undefined);
  assert.equal(item.voted, true);
  await send({ ...vote, active: false });
  assert.equal((await send(read)).votes, 1);
  const comment = { op: 'comment', id, body: 'Happens on Android 15', visitor: reader };
  await send({ ...comment, name: 'Podium Air' }, 400);
  await send({ ...comment, official: true });
  await send({ ...comment, admin });
  const [first, second] = (await send(read)).thread;
  assert.equal(first.official, false);
  assert.equal(second.official, true);
  await send({ op: 'flag', id, comment: first.id });
  assert.equal((await send({ ...list, admin, sort: 'Review' })).items[0].flags, 1);
  await send({ op: 'remove', id, comment: first.id, admin });
  assert.equal((await send(read)).comments, 1);
  const duplicate = await send({ ...bug, visitor: reader });
  await send({ op: 'merge', admin, id: duplicate.id, target: id });
  assert.equal((await send(read)).votes, 2);
  await send({ ...update, admin, status: 'Resolved', release: '2.3.0' });
  assert.equal((await send({ ...list, sort: 'Resolved' })).items[0].release, '2.3.0');
  for (let i = 0; i < 3; i++) await send(bug);
  await send(bug, 429);
  await send({ op: 'setup', code, password }, 403);
  const login = await send({ op: 'login', password });
  assert.equal(login.token.length, 72);
  assert.notEqual(login.token, admin);
  await send({ ...read, admin }, 400);
  await send({ ...read, admin: login.token });
  await send({ op: 'logout', admin: login.token });
  await send({ ...read, admin: login.token }, 400);
  for (let n = 0; n < 8; n++) await send({ op: 'login', password: 'wrong' }, 403);
  await send({ op: 'login', password: 'wrong' }, 429);
  await db.exec('reset role;set role anon');
  await assert.rejects(db.query('select * from pa_board.developer_password'), /permission denied/);
  await assert.rejects(
    db.query("select public.pa_developer('login','x','x',null,'x')"),
    /permission denied/,
  );
  await assert.rejects(db.query('select * from pa_board.reports'), /permission denied/);
  await assert.rejects(db.query("select public.pa_community('{}','a','b',null)"), /permission denied/);
});
