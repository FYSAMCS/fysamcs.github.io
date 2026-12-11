import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import {
  admin,
  alice,
  homeworkBackend,
  retirementMigration,
} from './homework-backend.mjs';

test('retirement freezes existing homework and revokes old API access', async (t) => {
  const { db, as } = await homeworkBackend({
    beforeMigration: retirementMigration,
  });
  t.after(() => db.close());
  const id = randomUUID();
  await as(
    admin,
    "select hw_save_assignment($1,0,'Archived homework','',now()+interval '1 day',null,true,true,false,'all','{}')",
    [id],
  );
  await as(admin, 'select hw_publish($1,1)', [id]);
  const before = await db.query(
    'select * from assignment_recipients where assignment_id=$1',
    [id],
  );
  assert.ok(before.rows.some((entry) => entry.member_id === alice));

  await db.exec(`
    create schema cron;
    create table cron.job(jobid bigint primary key, jobname text, active boolean);
    insert into cron.job values (1, 'microhub-homework-publish', true),
      (2, 'microhub-homework-expire', true),
      (3, 'microhub-homework-storage-cleanup', true),
      (4, 'unrelated-job', true);
    create function cron.alter_job(job_id bigint, active boolean)
    returns void language sql as $$
      update cron.job set active=$2 where jobid=$1;
    $$;
  `);
  await db.exec(
    await readFile(
      new URL('../supabase/migrations/' + retirementMigration, import.meta.url),
      'utf8',
    ),
  );
  const jobs = await db.query('select active from cron.job order by jobid');
  assert.deepEqual(jobs.rows, [
    { active: false },
    { active: false },
    { active: false },
    { active: true },
  ]);
  await assert.rejects(
    as(alice, 'select * from assignments'),
    /permission denied/,
  );
  await assert.rejects(
    as(admin, 'select hw_detail($1)', [id]),
    /permission denied/,
  );
  await assert.rejects(
    as(admin, 'select daily_publish($1,1,2)', [id]),
    /permission denied/,
  );
  await assert.rejects(
    db.transaction(async (tx) => {
      await tx.exec('set local role service_role');
      await tx.query('select hw_cleanup_files()');
    }),
    /permission denied/,
  );

  await db.query(
    "update platform_roles set role='super_admin' where user_id=$1",
    [alice],
  );
  assert.deepEqual(
    (
      await db.query(
        'select * from assignment_recipients where assignment_id=$1',
        [id],
      )
    ).rows,
    before.rows,
  );
  assert.ok((await as(admin, 'select group_workspace()')).length);
  const [events] = await as(
    alice,
    "select class_events_feed('all',null,null,0,false) as items",
  );
  assert.deepEqual(events.items, []);
});
