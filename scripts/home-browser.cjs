const assert = require('node:assert/strict');
const { clock, group, committeeTask } = require('./ux-baseline-fixture.cjs');

// Deliberately oversized responses exercise UI limits independently of SQL.
async function checkHome(page, withGroup = false) {
  const host = 'https://microhub-preview.supabase.co/rest/v1/rpc/';
  const pattern = host + '*';
  let failTasks = true;
  const intercept = async (route) => {
    const method = route.request().url().split('/').at(-1);
    const scope = route.request().postDataJSON()?.p_scope ?? 'all';
    if (method === 'v2_board' && failTasks) {
      failTasks = false;
      return route.fulfill({
        status: 503,
        json: { message: 'Temporarily unavailable' },
      });
    }
    if (method === 'v2_board')
      return route.fulfill({
        json: {
          items: Array.from({ length: 21 }, (_, i) => ({
            id: committeeTask,
            title: 'Owned task ' + (i + 1),
            mine: i === 20,
            due_at: clock,
          })),
        },
      });
    if (method === 'class_announcements' || method === 'announcement_feed')
      return route.fulfill({
        json: {
          groups: withGroup ? [{ id: group, name: 'Falcons' }] : [],
          items: Array.from({ length: 12 }, (_, i) => ({
            id:
              '10000000-0000-4000-8000-0000000000' + String(i).padStart(2, '0'),
            title: scope + ' notice ' + (i + 1),
            published_at: clock,
          })),
        },
      });
    if (method === 'class_events_feed')
      return route.fulfill({
        json: Array.from({ length: 5 }, (_, i) => ({
          id: String(i),
          title: scope + ' event ' + (i + 1),
          cancelled: i === 0,
          starts_at: clock,
        })),
      });
    return route.fallback();
  };
  await page.route(pattern, intercept);
  try {
    await page.reload();
    const work = page.getByTestId('personal-work');
    const updates = page.getByTestId('club-updates');
    const retry = work.getByRole('button', { name: 'Try again', exact: true });
    await retry.waitFor();
    await updates.getByText('all notice 3', { exact: true }).waitFor();
    await retry.click();
    await work.getByText('Owned task 21', { exact: true }).waitFor();
    const first = await work.innerText();
    const selector = updates.getByRole('combobox');
    const groupChoice = selector.locator('option[value="' + group + '"]');
    if (withGroup) await groupChoice.waitFor({ state: 'attached' });
    assert.equal(await groupChoice.count(), withGroup ? 1 : 0);
    for (const scope of ['all', 'big', 'mine', ...(withGroup ? [group] : [])]) {
      await selector.selectOption(scope);
      await updates.getByText(scope + ' notice 3').waitFor();
      await updates.getByText(scope + ' event 4').waitFor();
      assert.equal(
        await updates.getByText(/notice 4|event 1|event 5/).count(),
        0,
      );
      assert.equal(await work.innerText(), first);
    }
    const selected = await selector.inputValue();
    await updates
      .getByRole('link', { name: 'Club announcements', exact: true })
      .click();
    await page.getByText(selected + ' notice 4', { exact: true }).waitFor();
    await page.goBack();
    await updates.getByText(selected + ' notice 1', { exact: true }).waitFor();
    assert.equal(await selector.inputValue(), selected);
  } finally {
    await page.unroute(pattern, intercept);
    await page.reload();
    await page.getByRole('heading', { name: 'Today', exact: true }).waitFor();
  }
}
module.exports = { checkHome };
