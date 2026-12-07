import { expect, test } from '@playwright/test';
import { MEMBER, mockApi } from './mock-api.js';

// Register as a Family / Student (owner, 2026-12-07): the first registration shows both the mobile number and the
// email, both required. The account's own contact is shown as it is; a missing one is typed on the form (a mobile
// sign-up gives its email, which then gets a confirmation code). Login / Sign up stays as it was: one code and a name.
const lang = (page, code) => page.addInitScript((value) => localStorage.setItem('pss_lang', value), code);
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/l9kAAAAASUVORK5CYII=', 'base64');
const EMPTY = { registrations: [], completion: { percent: 30, missing: [] } };

const setup = async (page, user, { submitted = { applicationId: 'NPSI-APP-TEST-9' } } = {}) =>
  mockApi(page, {
    'GET /auth/me': user,
    'GET /me/registrations': EMPTY,
    'POST /me/payment-screenshots': { fileId: 'shot-1' },
    'POST /me/registrations': submitted,
    'POST /auth/email-changes': { ok: true, expiresInSeconds: 600 },
  });

// Fills the first step's personal details (not the contacts), for a family or a student.
const personal = async (page, { student = false } = {}) => {
  await page.locator('#reg-first').fill('Test');
  await page.locator('#reg-last').fill('Member');
  await page.locator('#reg-gender').selectOption('Female');
  await page.locator('#reg-dob').fill('1995-01-01');
  if (student) await page.locator('#reg-education').fill('B.Com');
  else await page.locator('#reg-marital').selectOption('UNMARRIED');
  await page.locator('#reg-blood').selectOption('O+');
};
// Address → payment → review → submit.
const finish = async (page, calls) => {
  await page.getByRole('button', { name: 'Next' }).click();
  await page.locator('#reg-area').fill('Vijay Nagar');
  await page.locator('#reg-address').fill('100 Test Road');
  await page.locator('#reg-pincode').fill('452010');
  await page.locator('#reg-village').fill('Test Village');
  await page.getByRole('button', { name: 'Next' }).click();
  await page.locator('#reg-screenshot').setInputFiles({ name: 'payment.png', mimeType: 'image/png', buffer: PNG });
  await expect.poll(() => calls.some((call) => call.key === 'POST /me/payment-screenshots')).toBe(true);
  await page.getByRole('button', { name: 'Next' }).click();
};

test('family, mobile sign-up without an email: the email is required on the form, then confirmed with its code', async ({ page }) => {
  await lang(page, 'en');
  const user = { ...MEMBER, email: null, phone: '9876500001', phoneVerified: true };
  const calls = await setup(page, user, { submitted: { applicationId: 'NPSI-APP-TEST-9', emailToConfirm: 'new@example.com', emailCodeSent: true } });
  await page.route('**/api/v1/auth/email-changes/confirmations', (route) =>
    route.request().postDataJSON().code === '654321'
      ? route.fulfill({ json: { ...user, email: 'new@example.com' } })
      : route.fulfill({ status: 400, json: { error: 'Invalid or expired verification code.' } }),
  );
  await page.goto('/portal/registration');
  // Both contacts are on the form: the account's mobile as it is, the email to type.
  await expect(page.locator('#reg-mobile')).toHaveValue('9876500001');
  await expect(page.locator('#reg-mobile')).toHaveAttribute('readonly', '');
  await expect(page.getByText('Your login mobile number.')).toBeVisible();
  await expect(page.locator('#reg-email')).toBeEditable();
  await expect(page.getByText('Email address *')).toBeVisible();
  await personal(page);
  await page.getByRole('button', { name: 'Next' }).click();
  await expect(page.locator('#reg-email-error')).toContainText('Enter a valid email address.');
  await expect(page.locator('#reg-email')).toBeFocused();
  await page.locator('#reg-email').fill('not-an-email');
  await page.getByRole('button', { name: 'Next' }).click();
  await expect(page.locator('#reg-email-error')).toContainText('Enter a valid email address.');
  await page.locator('#reg-email').fill(' New@Example.com ');
  await finish(page, calls);
  // The review lists both contacts.
  const review = page.locator('#registration-wizard dl');
  await expect(review.getByText('new@example.com', { exact: true })).toBeVisible();
  await expect(review.getByText('9876500001', { exact: true })).toBeVisible();
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: 'Submit' }).click();
  await expect(page.getByRole('status')).toContainText('NPSI-APP-TEST-9');
  const sent = calls.find((call) => call.key === 'POST /me/registrations').body;
  expect(sent).toMatchObject({ type: 'FAMILY', email: 'new@example.com' });
  expect(sent).not.toHaveProperty('mobile');
  // The code sent to the email confirms it.
  const box = page.getByTestId('email-confirm');
  await expect(box).toContainText('We sent a 6-digit code to new@example.com');
  await box.getByRole('button', { name: 'Confirm email' }).click();
  await expect(box.getByRole('alert')).toContainText('Enter the 6-digit code.');
  await page.locator('#reg-email-code').fill('111111');
  await box.getByRole('button', { name: 'Confirm email' }).click();
  await expect(box.getByRole('alert')).toContainText(/invalid|expired|code/i);
  await page.locator('#reg-email-code').fill('654321');
  await box.getByRole('button', { name: 'Confirm email' }).click();
  await expect(page.getByTestId('email-confirmed')).toHaveText('Your email is confirmed.');
});

test('family: "Later" leaves the email code for Settings; "Send the code again" asks for a new one', async ({ page }) => {
  await lang(page, 'en');
  const user = { ...MEMBER, email: null, phoneVerified: true };
  const calls = await setup(page, user, { submitted: { applicationId: 'NPSI-APP-TEST-8', emailToConfirm: 'later@example.com', emailCodeSent: true } });
  await page.goto('/portal/registration');
  await personal(page);
  await page.locator('#reg-email').fill('later@example.com');
  await finish(page, calls);
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: 'Submit' }).click();
  const box = page.getByTestId('email-confirm');
  await box.getByRole('button', { name: 'Send the code again' }).click();
  await expect.poll(() => calls.find((call) => call.key === 'POST /auth/email-changes')?.body).toEqual({ email: 'later@example.com' });
  await box.getByRole('button', { name: 'Later' }).click();
  await expect(box).toHaveCount(0);
  await expect(page.getByRole('status')).toContainText('NPSI-APP-TEST-8');
});

test('student, email sign-up without a mobile: the mobile is required on the form, the email is the account’s', async ({ page }) => {
  await lang(page, 'en');
  const user = { ...MEMBER, phone: null, phoneVerified: false };
  const calls = await setup(page, user, { submitted: { applicationId: 'NPSI-STU-APP-TEST-1' } });
  await page.goto('/portal/registration?type=student');
  await expect(page.locator('#reg-email')).toHaveValue('ram@example.com');
  await expect(page.locator('#reg-email')).toHaveAttribute('readonly', '');
  await expect(page.getByText('Your login email address.')).toBeVisible();
  await expect(page.locator('#reg-mobile')).toBeEditable();
  await personal(page, { student: true });
  await page.getByRole('button', { name: 'Next' }).click();
  await expect(page.locator('#reg-mobile-error')).toContainText('Enter your 10-digit mobile number.');
  await page.locator('#reg-mobile').fill('98765 00022');
  await finish(page, calls);
  await expect(page.locator('#registration-wizard dl').getByText('ram@example.com', { exact: true })).toBeVisible();
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: 'Submit' }).click();
  await expect(page.getByRole('status')).toContainText('NPSI-STU-APP-TEST-1');
  const sent = calls.find((call) => call.key === 'POST /me/registrations').body;
  expect(sent).toMatchObject({ type: 'STUDENT', mobile: '9876500022' });
  expect(sent).not.toHaveProperty('email');
  await expect(page.getByTestId('email-confirm')).toHaveCount(0);
});

test('an account with both contacts sees both on the form, filled in and not editable (Hindi)', async ({ page }) => {
  await lang(page, 'hi');
  await setup(page, { ...MEMBER, phoneVerified: true });
  await page.goto('/portal/registration');
  await expect(page.locator('#reg-mobile')).toHaveValue('9876500001');
  await expect(page.locator('#reg-email')).toHaveValue('ram@example.com');
  await expect(page.locator('#reg-mobile')).toHaveAttribute('readonly', '');
  await expect(page.locator('#reg-email')).toHaveAttribute('readonly', '');
  await expect(page.getByText('ईमेल पता *')).toBeVisible();
  await expect(page.getByText('आपका लॉगिन ईमेल पता।')).toBeVisible();
});

test('Hindi: a missing email shows the Hindi error', async ({ page }) => {
  await lang(page, 'hi');
  await setup(page, { ...MEMBER, email: null, phoneVerified: true });
  await page.goto('/portal/registration');
  await personal(page);
  await page.getByRole('button', { name: 'आगे', exact: true }).click();
  await expect(page.locator('#reg-email-error')).toContainText('सही ईमेल पता दर्ज करें।');
});

test('Login / Sign up is as before: one field (phone or Use Email-ID), a new number gives only its name', async ({ page }) => {
  await lang(page, 'en');
  await mockApi(page, {
    'GET /auth/me': { status: 401, body: { error: 'Authentication required.' } },
    'POST /auth/login-codes': { ok: true, channel: 'SMS', expiresInSeconds: 600 },
    'POST /auth/login-codes/verifications': { status: 200, body: { status: 'NEW_ACCOUNT', verificationToken: 'v-token' } },
  });
  await page.goto('/login');
  await expect(page.locator('#code-login-email')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Use Email-ID' })).toBeVisible();
  await page.locator('#code-login-phone').fill('9876543210');
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.locator('#code-login-code').fill('123456');
  await page.getByRole('button', { name: 'Verify' }).click();
  await expect(page.locator('#code-login-name')).toBeVisible();
  await expect(page.locator('#code-login-other-email')).toHaveCount(0);
  await expect(page.locator('#code-login-other-phone')).toHaveCount(0);
});

for (const width of [1280, 390]) {
  test(`mobile and email are shown together in one Contact details box, right after the name (${width}px)`, async ({ page }) => {
    await lang(page, 'en');
    await page.setViewportSize({ width, height: 900 });
    await setup(page, { ...MEMBER, email: null, phoneVerified: true });
    await page.goto(width === 390 ? '/portal/registration?type=student' : '/portal/registration');
    const box = page.getByTestId('reg-contacts');
    await expect(box.getByText('Contact details (mobile number and email)')).toBeVisible();
    await expect(box.locator('#reg-mobile')).toBeVisible();
    await expect(box.locator('#reg-email')).toBeVisible();
    const [last, mobile, email, gender] = await Promise.all(['#reg-last', '#reg-mobile', '#reg-email', '#reg-gender'].map((id) => page.locator(id).boundingBox()));
    expect(mobile.y).toBeGreaterThan(last.y);
    expect(gender.y).toBeGreaterThan(Math.max(mobile.y, email.y));
    if (width >= 640) expect(Math.abs(mobile.y - email.y)).toBeLessThan(2); // side by side
    else expect(email.y).toBeGreaterThan(mobile.y); // one under the other on a phone
    await page.screenshot({ path: `test-results/reg-contacts-${width}.png` });
  });
}

// Join the Sangathan → Register as a Family / Student, not logged in: the login screen asks for the mobile number and
// the email together (owner, 2026-12-07). A code goes to each; either one goes on. The email reaches the form.
const registerLogin = async (page, { verifiedWith }) => {
  let user = null;
  const calls = await mockApi(page, {
    'POST /auth/login-codes': { ok: true, channel: 'SMS', expiresInSeconds: 600, sentTo: ['MOBILE', 'EMAIL'] },
    'GET /me/registrations': EMPTY,
  });
  await page.route('**/api/v1/auth/me', (route) =>
    user ? route.fulfill({ json: user }) : route.fulfill({ status: 401, json: { error: 'Authentication required.' } }),
  );
  // The mobile's code is 111111, the email's 222222.
  await page.route('**/api/v1/auth/login-codes/verifications', (route) => {
    const { code } = route.request().postDataJSON();
    calls.push({ key: 'POST /auth/login-codes/verifications', body: route.request().postDataJSON() });
    if (code === '111111') return route.fulfill({ json: { status: 'NEW_ACCOUNT', verificationToken: 'm-token', verifiedWith: 'MOBILE' } });
    if (code === '222222') return route.fulfill({ json: { status: 'NEW_ACCOUNT', verificationToken: 'e-token', verifiedWith: 'EMAIL' } });
    return route.fulfill({ status: 400, json: { error: 'Invalid or expired verification code.' } });
  });
  await page.route('**/api/v1/auth/signups', (route) => {
    calls.push({ key: 'POST /auth/signups', body: route.request().postDataJSON() });
    user =
      verifiedWith === 'EMAIL'
        ? { ...MEMBER, email: 'reg@example.com', phone: '9876543210', phoneVerified: false }
        : { ...MEMBER, email: null, phone: '9876543210', phoneVerified: true };
    return route.fulfill({ json: { user, account: {} } });
  });
  return calls;
};

for (const [card, form, verifiedWith] of [
  ['Family', '/portal/registration', 'MOBILE'],
  ['Student', '/portal/registration?type=student', 'EMAIL'],
]) {
  test(`Register as a ${card}: mobile and email together, a code to both, the ${verifiedWith.toLowerCase()} code goes on`, async ({ page }) => {
    await lang(page, 'en');
    const calls = await registerLogin(page, { verifiedWith });
    await page.goto(`/login?returnTo=${encodeURIComponent(form)}`);
    await expect(page.locator('#code-login-phone')).toBeVisible();
    await expect(page.locator('#code-login-email')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Use Email-ID' })).toHaveCount(0);
    const [phoneBox, emailBox] = await Promise.all([page.locator('#code-login-phone').boundingBox(), page.locator('#code-login-email').boundingBox()]);
    expect(emailBox.y).toBeGreaterThan(phoneBox.y);
    // Both are required.
    await page.locator('#code-login-phone').fill('9876543210');
    await page.getByRole('button', { name: 'Continue' }).click();
    await expect(page.getByRole('alert')).toContainText('Enter a valid email address.');
    await page.locator('#code-login-phone').fill('');
    await page.locator('#code-login-email').fill('Reg@Example.com');
    await page.getByRole('button', { name: 'Continue' }).click();
    await expect(page.getByRole('alert')).toContainText('Enter a valid 10-digit mobile number.');
    await page.locator('#code-login-phone').fill('9876543210');
    await page.getByRole('button', { name: 'Continue' }).click();
    // One request: a code to each.
    await expect(page.getByText('We sent a code to +91 9876543210 and another to reg@example.com. Enter either one.')).toBeVisible();
    expect(calls.filter((call) => call.key === 'POST /auth/login-codes').map((call) => call.body)).toEqual([
      expect.objectContaining({ mobile: '9876543210', email: 'reg@example.com' }),
    ]);
    await page.locator('#code-login-code').fill('000000');
    await page.getByRole('button', { name: 'Verify' }).click();
    await expect(page.getByRole('alert')).toContainText(/invalid|expired/i);
    await page.locator('#code-login-code').fill(verifiedWith === 'EMAIL' ? '222222' : '111111');
    await page.getByRole('button', { name: 'Verify' }).click();
    expect(calls.findLast((call) => call.key === 'POST /auth/login-codes/verifications').body).toMatchObject({ mobile: '9876543210', email: 'reg@example.com' });
    await expect(page.getByText(verifiedWith === 'EMAIL' ? 'reg@example.com is verified.' : '+91 9876543210 is verified.', { exact: false })).toBeVisible();
    await page.locator('#code-login-name').fill('Test Member');
    await page.getByRole('button', { name: 'Create account' }).click();
    await page.waitForURL((url) => url.pathname === '/portal/registration');
    const signUp = calls.find((call) => call.key === 'POST /auth/signups').body;
    if (verifiedWith === 'EMAIL')
      expect(signUp).toEqual({ email: 'reg@example.com', mobile: '9876543210', verifiedWith: 'EMAIL', verificationToken: 'e-token', fullName: 'Test Member' });
    else expect(signUp).toEqual({ mobile: '9876543210', verifiedWith: 'MOBILE', verificationToken: 'm-token', fullName: 'Test Member' });
    // The form shows both contacts.
    await expect(page.locator('#reg-mobile')).toHaveValue('9876543210');
    await expect(page.locator('#reg-email')).toHaveValue('reg@example.com');
  });
}

for (const [what, message, label] of [
  ['mobile', 'This mobile number is already registered. Log in with it to continue.', 'Log in with this Phone number'],
  ['email', 'This email address is already registered. Log in with it to continue.', 'Log in with this Email ID'],
]) {
  test(`Register: an already registered ${what} is told on the first Continue, with a way to log in`, async ({ page }) => {
    await lang(page, 'en');
    const calls = await mockApi(page, { 'GET /auth/me': { status: 401, body: { error: 'Authentication required.' } } });
    let asked = 0;
    await page.route('**/api/v1/auth/login-codes', (route) => {
      asked += 1;
      const body = route.request().postDataJSON();
      calls.push({ key: 'POST /auth/login-codes', body });
      return asked === 1
        ? route.fulfill({ status: 409, json: { error: message } })
        : route.fulfill({ json: { ok: true, channel: 'SMS', expiresInSeconds: 600 } });
    });
    await page.goto(`/login?returnTo=${encodeURIComponent('/portal/registration')}`);
    await page.locator('#code-login-phone').fill('9876543210');
    await page.locator('#code-login-email').fill('taken@example.com');
    await page.getByRole('button', { name: 'Continue' }).click();
    await expect(page.getByRole('alert')).toContainText(message);
    await expect(page.locator('#code-login-code')).toHaveCount(0);
    // "Log in with this …": the plain login with that contact, then its code.
    await page.getByRole('button', { name: label }).click();
    await expect(page.getByRole('alert')).toHaveCount(0);
    await expect(page.locator(what === 'mobile' ? '#code-login-email' : '#code-login-phone')).toHaveCount(0);
    await expect(page.locator(what === 'mobile' ? '#code-login-phone' : '#code-login-email')).toHaveValue(what === 'mobile' ? '9876543210' : 'taken@example.com');
    await page.getByRole('button', { name: 'Continue' }).click();
    await expect(page.locator('#code-login-code')).toBeVisible();
    const second = calls.filter((call) => call.key === 'POST /auth/login-codes')[1].body;
    if (what === 'mobile') expect(second).not.toHaveProperty('email');
    else expect(second).not.toHaveProperty('mobile');
  });
}

test('Register: the already-registered message in Hindi', async ({ page }) => {
  await lang(page, 'hi');
  await mockApi(page, {
    'GET /auth/me': { status: 401, body: { error: 'Authentication required.' } },
    'POST /auth/login-codes': { status: 409, body: { error: 'This mobile number is already registered. Log in with it to continue.' } },
  });
  await page.goto(`/login?returnTo=${encodeURIComponent('/portal/registration')}`);
  await page.locator('#code-login-phone').fill('9876543210');
  await page.locator('#code-login-email').fill('taken@example.com');
  await page.getByRole('button', { name: 'जारी रखें' }).click();
  await expect(page.getByRole('alert')).toContainText('यह मोबाइल नंबर पहले से पंजीकृत है। आगे बढ़ने के लिए इसी से लॉगिन करें।');
  await expect(page.getByRole('button', { name: 'इसी मोबाइल नंबर से लॉगिन करें' })).toBeVisible();
});

test('Register → login in Hindi: both fields with Hindi labels', async ({ page }) => {
  await lang(page, 'hi');
  await mockApi(page, { 'GET /auth/me': { status: 401, body: { error: 'Authentication required.' } } });
  await page.goto(`/login?returnTo=${encodeURIComponent('/portal/registration')}`);
  await expect(page.getByText('पंजीकरण के लिए अपना मोबाइल नंबर और ईमेल आईडी दर्ज करें।')).toBeVisible();
  await expect(page.locator('#code-login-phone')).toBeVisible();
  await expect(page.locator('#code-login-email')).toBeVisible();
  await expect(page.getByText('ईमेल आईडी *')).toBeVisible();
});
