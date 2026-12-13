import assert from 'node:assert/strict';
import test from 'node:test';
import { randomUUID } from 'node:crypto';
import { homeworkBackend, admin, alice, bob } from './homework-backend.mjs';

test('student batch operations reuse permissions and roll back invalid selections', async (t) => {
  const { db, as } = await homeworkBackend();
  t.after(() => db.close());
  const apps = [randomUUID(), randomUUID()];
  await db.query(
    'insert into membership_applications(id,user_id) values($1,$2),($3,$4)',
    [apps[0], alice, apps[1], bob],
  );
  await assert.rejects(
    as(alice, 'select review_memberships($1,true)', [apps]),
    /Administrator/,
  );
  await as(admin, 'select review_memberships($1,true)', [apps]);
  assert.equal(
    (
      await db.query(
        "select count(*)::int n from membership_applications where status='approved'",
      )
    ).rows[0].n,
    2,
  );

  await db.query(
    "update platform_roles set role='super_admin' where user_id=$1",
    [admin],
  );
  const group = randomUUID();
  await db.query(
    "insert into club_groups(id,name,state,teacher_id) values($1,'Batch group','active',$2)",
    [group, admin],
  );
  await assert.rejects(
    as(admin, "select group_change_students($1,1,'assign',$2)", [
      group,
      [alice, randomUUID()],
    ]),
    /active club member/,
  );
  assert.equal(
    (await db.query('select count(*)::int n from group_students')).rows[0].n,
    0,
  );
  await as(admin, "select group_change_students($1,1,'assign',$2)", [
    group,
    [alice, bob],
  ]);
  await as(admin, "select group_change_students($1,3,'promote',$2)", [
    group,
    [alice, bob],
  ]);
  await assert.rejects(
    as(admin, "select group_change_students($1,5,'demote',$2)", [
      group,
      [alice, bob],
    ]),
    /last leader/i,
  );
  assert.equal(
    (await db.query('select count(*)::int n from group_students where leader'))
      .rows[0].n,
    2,
  );

  const session = randomUUID();
  await as(admin, "select attendance_open($1,$2,'Batch attendance',10,3)", [
    session,
    group,
  ]);
  await as(admin, "select attendance_control($1,'close')", [session]);
  const { rows } = await db.query(
    'select student,revision from attendance_private.records where session_id=$1 and not manual order by student',
    [session],
  );
  await assert.rejects(
    as(
      admin,
      "select attendance_correct_students($1,$2,'Late','Roster check')",
      [session, JSON.stringify([rows[0], { ...rows[1], revision: -1 }])],
    ),
    /Record changed/,
  );
  await as(
    admin,
    "select attendance_correct_students($1,$2,'Late','Roster check')",
    [session, JSON.stringify(rows)],
  );
  assert.equal(
    (
      await db.query(
        "select count(*)::int n from attendance_private.records where session_id=$1 and status='Late'",
        [session],
      )
    ).rows[0].n,
    2,
  );

  const task = randomUUID();
  const due = new Date(Date.now() + 86400000).toISOString();
  for (const students of [
    [alice, bob],
    [bob, alice],
  ]) {
    await as(
      admin,
      "select v2_assign_students($1,$2,'Prepare','Read the guide',$3)",
      [task, students, due],
    );
  }
  assert.equal(
    (
      await db.query(
        "select count(*)::int n from club_v2.tasks where title='Prepare'",
      )
    ).rows[0].n,
    2,
  );

  await db.query("update club_groups set state='draft' where id=$1", [group]);
  const { rows: members } = await db.query(
    'select id,version from club_private.roster where id=any($1) order by id',
    [[alice, bob]],
  );
  await assert.rejects(
    as(alice, "select club_change_members($1,'remove',null,null,'Graduated')", [
      JSON.stringify(members),
    ]),
    /Full administrator/,
  );
  await assert.rejects(
    as(admin, "select club_change_members($1,'remove',null,null,'Graduated')", [
      JSON.stringify([members[0], { ...members[1], version: 'stale' }]),
    ]),
    /Record changed/,
  );
  assert.equal(
    (
      await db.query(
        'select count(*)::int n from group_students where group_id=$1',
        [group],
      )
    ).rows[0].n,
    2,
  );
  await as(
    admin,
    "select club_change_members($1,'remove',null,null,'Graduated')",
    [JSON.stringify(members)],
  );
  assert.equal(
    (
      await db.query(
        "select count(*)::int n from memberships where status='inactive'",
      )
    ).rows[0].n,
    2,
  );
  assert.equal(
    (
      await db.query(
        'select count(*)::int n from auth.users where id=any($1)',
        [[alice, bob]],
      )
    ).rows[0].n,
    2,
  );
});
