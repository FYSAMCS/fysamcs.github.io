import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import {
  homeworkBackend,
  admin,
  alice,
  secondAdmin,
} from './homework-backend.mjs';
test('one-use previews cannot clear official, open, stale or out-of-role sessions', async (t) => {
  const { db, as } = await homeworkBackend();
  t.after(() => db.close());
  await db.query(
    "update platform_roles set role='super_admin' where user_id=$1",
    [admin],
  );
  const real = randomUUID(),
    trial = randomUUID(),
    live = randomUUID();
  for (const id of [real, trial, live]) {
    await as(
      admin,
      'select attendance_open' +
        (id === real ? '' : '_test') +
        "($1,null,'Trial',10,3)",
      [id],
    );
    if (id !== live)
      await as(admin, "select attendance_control($1,'close')", [id]);
  }
  const preview = async (u, id) =>
    (await as(u, 'select attendance_clear_preview($1) as v', [id]))[0].v;
  for (const [u, id] of [
    [alice, trial],
    [admin, real],
    [admin, live],
    [secondAdmin, null],
  ])
    await assert.rejects(preview(u, id));
  const first = await preview(secondAdmin, trial);
  assert.equal(first.records, 3);
  const claim = async (u, key) =>
    (await db.query('select attendance_clear_claim($1,$2) as v', [u, key]))
      .rows[0].v;
  const clear = (u, key) =>
    db.query('select attendance_clear_verified($1,$2)', [u, key]);
  await assert.rejects(
    as(secondAdmin, 'select attendance_clear_verified($1,$2)', [
      secondAdmin,
      first.token,
    ]),
    /permission/,
  );
  assert.equal(await claim(admin, first.token), false);
  assert.equal(await claim(secondAdmin, first.token), true);
  assert.equal(await claim(secondAdmin, first.token), false);
  await db.query(
    'update attendance_signals set revision=revision+1 where session_id=$1',
    [trial],
  );
  await assert.rejects(clear(secondAdmin, first.token), /changed/);
  const all = await preview(admin, null);
  assert.equal(all.sessions, 1);
  assert.equal(await claim(admin, all.token), true);
  await clear(admin, all.token);
  await assert.rejects(clear(admin, all.token));
  assert.equal(
    (await db.query('select count(*)::int n from attendance_private.sessions'))
      .rows[0].n,
    2,
  );
  assert.equal(
    (await db.query('select count(*)::int n from attendance_private.clear_log'))
      .rows[0].n,
    1,
  );
});
