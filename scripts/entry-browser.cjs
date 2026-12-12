const assert = require('node:assert/strict');

// Run only inside visual-check's intercepted test origin.
async function checkEntry(page) {
  const requests = [];
  const track = (request) => {
    if (request.url().includes('/auth/v1/')) requests.push(request.method());
  };
  page.on('request', track);
  const button = (name) => page.getByRole('button', { name, exact: true });
  const field = (name) =>
    page.getByLabel(name, { exact: true }).filter({ visible: true });
  const title = async (name) =>
    page.waitForFunction(
      (value) => document.title === value + ' · MicroHub',
      name,
    );
  await title('Sign in');
  for (const email of ['', 'student@example.org']) {
    await field('School email').fill(email);
    await button('Sign in').click();
    await page.waitForFunction(
      () => document.activeElement?.getAttribute('aria-invalid') === 'true',
    );
    assert(
      await field('School email').evaluate(
        (el) =>
          el === document.activeElement &&
          el
            .getAttribute('aria-describedby')
            .split(' ')
            .some((id) =>
              document.getElementById(id)?.querySelector('[role=alert]'),
            ),
      ),
    );
    assert.equal(await page.getByRole('alert').count(), 1);
  }
  await field('School email').fill(' officer@foonyewsa.edu.my ');
  assert.equal(await field('School email').inputValue(), 'officer');
  await button('Sign in').click();
  await page.waitForFunction(
    () => document.activeElement?.getAttribute('aria-label') === 'Password',
  );
  await page.getByRole('link', { name: 'Reset password' }).click();
  await title('Reset password');
  await page.goBack();
  await title('Sign in');
  await page.getByRole('link', { name: 'Create a school account' }).click();
  await title('Create a school account');
  await button('I have a code').click();
  assert.equal(await field('Password').count(), 0);
  await field('School email').fill('officer');
  await button('Continue to verification').click();
  await field('Verification code').waitFor();
  assert.deepEqual(requests, []);
  page.off('request', track);
  await page.goBack();
  await title('Sign in');
  await field('School email').fill('');
}
module.exports = { checkEntry };
