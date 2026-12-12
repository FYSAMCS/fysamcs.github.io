import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { randomUUID } from 'node:crypto';
import {
  homeworkBackend,
  admin,
  alice,
  bob,
  secondAdmin,
} from './homework-backend.mjs';

test('learning resources protect metadata and file bytes across changes in live access', async (t) => {
  const { db, as } = await homeworkBackend();
  t.after(() => db.close());
  const group = randomUUID();
  const file = randomUUID();
  const link = randomUUID();
  const bytes = Buffer.from('Worksheet').toString('base64');
  await db.query(
    "update platform_roles set role='super_admin' where user_id=$1",
    [admin],
  );
  await db.query(
    "insert into club_groups(id,name,state,teacher_id) values ($1,'Falcons','active',$2)",
    [group, admin],
  );
  await db.query('insert into group_students values ($1,$2,false)', [
    alice,
    group,
  ]);

  const save = (
    actor,
    id,
    revision,
    scope,
    title,
    url,
    filename = null,
    body = null,
  ) =>
    as(actor, 'select resource_save($1,$2,$3,$4,$5,$6,$7,$8)', [
      id,
      revision,
      scope,
      title,
      'Practice notes',
      url,
      filename,
      body,
    ]);
  const library = async (actor, search = '', id = null) =>
    (
      await as(actor, 'select resource_library($1,0,$2) as result', [
        search,
        id,
      ])
    )[0].result;
  const favorites = async (
    actor,
    search = '',
    favoritesOnly = true,
    page = 0,
  ) =>
    (
      await as(
        actor,
        'select resource_library_with_favorites($1,$2,null,$3) as result',
        [search, page, favoritesOnly],
      )
    )[0].result.items;
  const favorite = (actor, id, enabled) =>
    as(actor, 'select resource_set_favorite($1,$2)', [id, enabled]);
  const download = async (actor, id, revision) =>
    (
      await as(actor, 'select resource_download($1,$2) result', [id, revision])
    )[0].result;
  const withdraw = (actor, id, revision) =>
    as(actor, 'select resource_withdraw($1,$2)', [id, revision]);

  await assert.rejects(
    save(alice, file, 0, group, 'Worksheet', null, 'sheet.txt', bytes),
    /teach access/,
  );
  await assert.rejects(
    save(secondAdmin, link, 0, null, 'Notes', 'https://example.org'),
    /teach access/,
  );
  await assert.rejects(
    save(admin, link, 0, null, 'Notes', 'http://example.org'),
    /check constraint/,
  );
  await assert.rejects(
    save(admin, link, 0, null, 'Notes', 'https://example.org@evil.test'),
    /check constraint/,
  );
  await assert.rejects(
    save(admin, file, 0, group, 'Worksheet', null, '../sheet.txt', bytes),
    /check constraint/,
  );
  await assert.rejects(
    save(
      admin,
      file,
      0,
      group,
      'Worksheet',
      null,
      'sheet.txt',
      'A'.repeat(6990512),
    ),
    /5 MB/,
  );
  await save(
    admin,
    link,
    0,
    null,
    'Club link',
    'https://example.org/?ref=@example',
  );
  await save(admin, file, 0, group, 'Worksheet', null, 'sheet.txt', bytes);
  await save(admin, file, 0, group, 'Worksheet', null, 'sheet.txt', bytes);
  await favorite(alice, file, true);
  await favorite(alice, file, true);
  await favorite(alice, link, true);
  await favorite(bob, link, false);
  assert.deepEqual(
    (await favorites(alice, 'worksheet')).map((item) => [
      item.id,
      item.is_favorite,
    ]),
    [[file, true]],
  );
  assert.deepEqual(await favorites(bob), []);
  assert.equal((await favorites(bob, '', false))[0].is_favorite, false);
  await assert.rejects(favorite(bob, file, true), /Resource unavailable/);
  await assert.rejects(
    as(bob, 'select * from resource_favorites'),
    /permission denied/,
  );
  await assert.rejects(
    db.transaction(async (tx) => {
      await tx.exec('set local role anon');
      await tx.query('select resource_set_favorite($1,true)', [file]);
    }),
    /permission denied/,
  );
  assert.equal((await library(admin)).can_publish_club, true);
  assert.deepEqual(
    (await library(alice, 'SHEET.TXT')).items.map((item) => item.id),
    [file],
  );
  assert.deepEqual((await library(bob, 'SHEET.TXT')).items, []);
  assert.deepEqual((await library(bob, '', file)).items, []);
  assert.equal((await library(bob, 'club')).items[0].id, link);
  assert.equal((await library(alice, '', file)).items[0].can_manage, false);
  assert.deepEqual(await download(alice, file, 1), {
    filename: 'sheet.txt',
    base64: bytes,
  });
  assert.equal(await download(bob, file, 1), null);
  assert.equal(await download(secondAdmin, file, 1), null);
  await assert.rejects(withdraw(alice, file, 1), /unavailable/);
  await assert.rejects(
    as(alice, 'select file_bytes from learning_resources'),
    /permission denied/,
  );
  await assert.rejects(
    db.transaction(async (tx) => {
      await tx.exec('set local role anon');
      await tx.query('select resource_download($1,1)', [file]);
    }),
    /permission denied/,
  );

  await save(admin, file, 1, group, 'Corrected worksheet', null);
  await save(admin, file, 1, group, 'Corrected worksheet', null);
  await assert.rejects(
    save(admin, file, 1, group, 'Stale edit', null),
    /Resource changed/,
  );
  assert.equal(await download(alice, file, 1), null);
  assert.equal((await download(alice, file, 2)).base64, bytes);
  await db.query('delete from group_students where user_id=$1', [alice]);
  assert.deepEqual((await library(alice, '', file)).items, []);
  assert.equal(await download(alice, file, 2), null);
  assert.deepEqual(
    (await favorites(alice)).map((item) => item.id),
    [link],
  );
  await save(admin, file, 2, null, 'Club worksheet', null);
  assert.equal((await download(bob, file, 3)).base64, bytes);
  await db.query("update profiles set status='suspended' where id=$1", [bob]);
  assert.deepEqual((await library(bob)).items, []);
  assert.equal(await download(bob, file, 3), null);

  await withdraw(admin, file, 3);
  await withdraw(admin, file, 3);
  assert.deepEqual((await library(admin, '', file)).items, []);
  assert.equal(await download(admin, file, 4), null);
  assert.deepEqual(
    (await favorites(alice)).map((item) => item.id),
    [link],
  );
  await favorite(alice, link, false);
  await favorite(alice, link, false);
  assert.deepEqual(await favorites(alice), []);
  for (let index = 0; index < 21; index++) {
    const id = randomUUID();
    await save(
      admin,
      id,
      0,
      null,
      'Pagination favorite',
      'https://example.org',
    );
    await favorite(alice, id, true);
  }
  assert.equal((await favorites(alice, 'Pagination', true, 0)).length, 21);
  const lastPage = await favorites(alice, 'Pagination', true, 1);
  assert.equal(lastPage.length, 1);
  await favorite(alice, lastPage[0].id, false);
  assert.deepEqual(await favorites(alice, 'Pagination', true, 1), []);
  const { rows } = await db.query(
    'select withdrawn, file_bytes, (select count(*)::int from audit_logs where target_id=$1) as audits from learning_resources where id=$1',
    [file],
  );
  assert.deepEqual(rows, [{ withdrawn: true, file_bytes: null, audits: 4 }]);
});
