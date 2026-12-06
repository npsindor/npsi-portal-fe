import { expect, test } from '@playwright/test';
import { ADMIN, MEMBER, mockApi, NOT_LOGGED_IN } from './mock-api.js';

test('anonymous visitors stay on public pages (a 401 from /auth/me is not an error)', async ({ page }) => {
  const calls = await mockApi(page, { 'GET /auth/me': NOT_LOGGED_IN, 'GET /stats': { families: 54, members: 87 } });
  await page.goto('/');
  await page.waitForLoadState('networkidle');
  expect(new URL(page.url()).pathname).toBe('/');
  expect(calls.some((c) => c.key === 'GET /auth/me')).toBe(true);
  await page.goto('/events');
  await page.waitForLoadState('networkidle');
  expect(new URL(page.url()).pathname).toBe('/events');
});

test('protected pages send anonymous visitors to the login page', async ({ page }) => {
  await mockApi(page, { 'GET /auth/me': NOT_LOGGED_IN });
  await page.goto('/portal');
  await expect(page).toHaveURL(/\/login\?returnTo=%2Fportal$/);
});

// Login or Sign up (one screen, as on Flipkart): a phone number, the code, and a new number gives its name.
const codeFlow = async (page, { newAccount, account = { type: 'FAMILY', status: 'ACTIVE' } }) => {
  const sent = {};
  let me = null;
  await page.addInitScript(() => {
    localStorage.setItem('pss_lang', 'en');
    window.grecaptcha = { ready: (callback) => callback(), execute: async () => 'test-recaptcha-token' };
  });
  await mockApi(page);
  await page.route('**/api/v1/auth/**', async (route) => {
    const path = new URL(route.request().url()).pathname;
    const body = ['POST', 'PATCH'].includes(route.request().method()) ? route.request().postDataJSON() : null;
    if (path.endsWith('/auth/login-codes')) { sent.code = body; return route.fulfill({ json: { ok: true, channel: 'SMS', expiresInSeconds: 600 } }); }
    if (path.endsWith('/auth/login-codes/verifications')) {
      sent.verify = body;
      if (newAccount) return route.fulfill({ json: { status: 'NEW_ACCOUNT', verificationToken: 'v-token' } });
      me = { ...MEMBER, account };
      return route.fulfill({ json: { status: 'LOGGED_IN', user: MEMBER, account }, headers: { 'Set-Cookie': 'npsi_session=x; Path=/; HttpOnly; SameSite=Strict' } });
    }
    if (path.endsWith('/auth/signups')) {
      sent.signup = body;
      me = { ...MEMBER, account: { type: 'NONE', status: 'NONE' } };
      const emailCodeSent = body.verifiedWith === 'MOBILE' ? { emailCodeSent: true } : {};
      return route.fulfill({ status: 201, json: { user: MEMBER, account: { type: 'NONE', status: 'NONE' }, ...emailCodeSent } });
    }
    if (path.endsWith('/auth/email-changes/confirmations')) {
      sent.emailConfirm = body;
      if (body.code !== '654321') return route.fulfill({ status: 400, json: { error: 'The code is incorrect.' } });
      return route.fulfill({ json: { ...MEMBER, email: 'new@example.com' } });
    }
    if (path.endsWith('/auth/email-changes')) { sent.emailChange = body; return route.fulfill({ json: { ok: true, expiresInSeconds: 600 } }); }
    if (path.endsWith('/auth/mobile-otps')) { sent.mobileOtp = body; return route.fulfill({ json: { ok: true, channel: 'SMS', expiresInSeconds: 600 } }); }
    if (path.endsWith('/auth/mobile-otps/verifications')) { sent.mobileVerify = body; return route.fulfill({ json: { verificationToken: 'm-token' } }); }
    if (path.endsWith('/auth/me') && route.request().method() === 'PATCH') {
      sent.updateMe = body;
      return route.fulfill({ json: { ...MEMBER, phone: body.phone, phoneVerified: true } });
    }
    if (path.endsWith('/auth/me') || path.endsWith('/auth/sessions/current'))
      return route.fulfill(path.endsWith('/current') ? { json: { user: me } } : me ? { json: me } : { status: 401, json: { error: 'Authentication required.' } });
    return route.fallback();
  });
  return sent;
};

test('Login or Sign up: a registered number logs straight in with the code', async ({ page }) => {
  const sent = await codeFlow(page, { newAccount: false });
  await page.goto('/login');
  await expect(page.getByRole('heading', { name: 'Login or Sign up' })).toBeVisible();
  await page.locator('#code-login-phone').fill('+91 98765 43210');
  await expect(page.locator('#code-login-phone')).toHaveValue('9876543210');
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByText('Enter the code sent to +91 9876543210.')).toBeVisible();
  expect(sent.code).toEqual({ mobile: '9876543210', recaptchaToken: 'test-recaptcha-token' });
  await page.locator('#code-login-code').fill('123456');
  await page.getByRole('button', { name: 'Verify' }).click();
  await expect(page).toHaveURL(/\/portal$/);
  expect(sent.verify).toEqual({ mobile: '9876543210', code: '123456' });
});

test('Login or Sign up: a new number gives its name and email (both required); the code sent to the email confirms it', async ({ page }) => {
  const sent = await codeFlow(page, { newAccount: true });
  await page.goto('/register-account');
  await expect(page).toHaveURL(/\/login$/);
  await page.locator('#code-login-phone').fill('9876543210');
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.locator('#code-login-code').fill('123456');
  await page.getByRole('button', { name: 'Verify' }).click();
  await expect(page.getByRole('heading', { name: 'Welcome! Create your account' })).toBeVisible();
  await expect(page.getByText('Both your mobile number and email are needed for your account.')).toBeVisible();
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page.getByRole('alert')).toContainText('Enter your full name.');
  await page.locator('#code-login-name').fill('New Member');
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page.getByRole('alert')).toContainText('Enter a valid email address.');
  expect(sent.signup).toBeUndefined();
  await page.locator('#code-login-other-email').fill(' New@Example.com ');
  await page.getByRole('button', { name: 'Create account' }).click();
  // The account exists now; the email gets its own code.
  await expect(page.getByRole('heading', { name: 'Confirm your email' })).toBeVisible();
  expect(sent.signup).toEqual({ mobile: '9876543210', email: 'new@example.com', verifiedWith: 'MOBILE', verificationToken: 'v-token', fullName: 'New Member' });
  await page.locator('#code-login-email-code').fill('111111');
  await page.getByRole('button', { name: 'Confirm email' }).click();
  await expect(page.getByRole('alert')).toContainText('The code is incorrect.');
  await page.locator('#code-login-email-code').fill('654321');
  await page.getByRole('button', { name: 'Confirm email' }).click();
  await expect(page).toHaveURL(/\/join$/);
  expect(sent.emailConfirm).toEqual({ code: '654321' });
});

test('Login or Sign up: a new number can leave the email code for later ("Not now"); the account is still created', async ({ page }) => {
  const sent = await codeFlow(page, { newAccount: true });
  await page.goto('/login');
  await page.locator('#code-login-phone').fill('9876543210');
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.locator('#code-login-code').fill('123456');
  await page.getByRole('button', { name: 'Verify' }).click();
  await page.locator('#code-login-name').fill('New Member');
  await page.locator('#code-login-other-email').fill('new@example.com');
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page.getByRole('heading', { name: 'Confirm your email' })).toBeVisible();
  await page.getByRole('button', { name: 'Not now' }).click();
  await expect(page).toHaveURL(/\/join$/);
  expect(sent.emailConfirm).toBeUndefined();
});

test('Login or Sign up: "Use Email-ID" sends the email; a new email gives its name and mobile, then verifies the mobile with its code', async ({ page }) => {
  const sent = await codeFlow(page, { newAccount: true });
  await page.goto('/login');
  await page.locator('#code-login-phone').fill('12345');
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByRole('alert')).toContainText('Enter a valid 10-digit mobile number.');
  await page.getByRole('button', { name: 'Use Email-ID' }).click();
  await page.locator('#code-login-email').fill('Member@Example.com');
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByText('Enter the code sent to member@example.com.')).toBeVisible();
  expect(sent.code).toEqual({ email: 'member@example.com', recaptchaToken: 'test-recaptcha-token' });
  await page.locator('#code-login-code').fill('123456');
  await page.getByRole('button', { name: 'Verify' }).click();
  await expect(page.getByText('member@example.com is verified. Tell us your name to finish.')).toBeVisible();
  await page.locator('#code-login-name').fill('Email Member');
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page.getByRole('alert')).toContainText('Enter a valid 10-digit mobile number.');
  await page.locator('#code-login-other-phone').fill('+91 98765 00011');
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page.getByRole('heading', { name: 'Verify your mobile number' })).toBeVisible();
  expect(sent.signup).toEqual({ email: 'member@example.com', mobile: '9876500011', verifiedWith: 'EMAIL', verificationToken: 'v-token', fullName: 'Email Member' });
  await page.getByRole('button', { name: 'Send code' }).click();
  await page.locator('#otp-code').fill('222222');
  await page.getByRole('button', { name: /Verify/ }).last().click();
  await expect(page).toHaveURL(/\/join$/);
  expect(sent.updateMe).toEqual({ phone: '9876500011', phoneVerificationToken: 'm-token' });
});

test('password reset shows a rate-limit message when the API returns 429', async ({ page }) => {
  await mockApi(page, { 'GET /auth/me': NOT_LOGGED_IN });
  await page.addInitScript(() => localStorage.setItem('pss_lang', 'en'));
  await page.route('**/api/v1/auth/mobile-otps', (route) => route.fulfill({ status: 429, json: { error: 'Too many requests, please try again later.' } }));
  await page.goto('/forgot-password');
  await page.getByRole('tab', { name: 'Using mobile' }).click(); // email is the first tab
  await page.locator('#otp-mobile').fill('9926877375');
  await page.getByRole('button', { name: 'Send code' }).click();
  await expect(page.getByRole('alert')).toContainText('Too many attempts were made');
  await expect(page.getByRole('alert')).not.toContainText('could not be reached');
});

test('password reset explains when the login API cannot be reached', async ({ page }) => {
  await mockApi(page, { 'GET /auth/me': NOT_LOGGED_IN });
  await page.addInitScript(() => localStorage.setItem('pss_lang', 'en'));
  await page.route('**/api/v1/auth/mobile-otps', (route) => route.abort('connectionrefused'));
  await page.goto('/forgot-password');
  await page.getByRole('tab', { name: 'Using mobile' }).click(); // email is the first tab
  await page.locator('#otp-mobile').fill('9926877375');
  await page.getByRole('button', { name: 'Send code' }).click();
  await expect(page.getByRole('alert')).toContainText('The login service could not be reached');
});

test('password reset falls back to email when the deployed API lacks mobile OTP routes', async ({ page }) => {
  await mockApi(page, { 'GET /auth/me': NOT_LOGGED_IN });
  await page.addInitScript(() => localStorage.setItem('pss_lang', 'en'));
  await page.route('**/api/v1/auth/mobile-otps', (route) => route.fulfill({ status: 404, json: { error: 'Cannot POST /api/v1/auth/mobile-otps' } }));
  await page.goto('/forgot-password');
  await page.getByRole('tab', { name: 'Using mobile' }).click(); // email is the first tab
  await page.locator('#otp-mobile').fill('9926877375');
  await page.getByRole('button', { name: 'Send code' }).click();
  await expect(page.getByRole('tab', { name: 'Using email' })).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByRole('alert')).toContainText('Enter your registered email');
  await expect(page.locator('#fp-email')).toBeVisible();
});

test('logging in relies on the session cookie: no token is kept in localStorage', async ({ page }) => {
  let loggedIn = false;
  const calls = await mockApi(page);
  await page.route('**/api/v1/auth/**', async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith('/auth/sessions') && route.request().method() === 'POST') {
      loggedIn = true;
      return route.fulfill({ json: { user: ADMIN, accessToken: 'a'.repeat(64) }, headers: { 'Set-Cookie': 'npsi_session=x; Path=/; HttpOnly; SameSite=Strict' } });
    }
    if (path.endsWith('/auth/me')) return route.fulfill(loggedIn ? { json: ADMIN } : { status: 401, json: { error: 'Authentication required.' } });
    return route.fallback();
  });
  await page.goto('/login?method=password');
  await page.fill('#email', 'admin@example.com');
  await page.fill('#password', 'Secret@123');
  await page.locator('form button[type="submit"]').click();
  await expect(page).toHaveURL(/\/admin$/);
  expect(await page.evaluate(() => localStorage.getItem('base44_access_token'))).toBeNull();
  void calls;
});

// Family Member Login vs Student Login: the page sends the chosen portal and follows the server's decision.
const FAMILY_MSG = 'Your account is registered as an NPS Family Member. Please use Family Member Login to access your account.';
const loginWith = async (page, answer) => {
  const sent = [];
  let me = null;
  await page.addInitScript(() => localStorage.setItem('pss_lang', 'en'));
  await mockApi(page);
  await page.route('**/api/v1/auth/**', async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith('/auth/sessions') && route.request().method() === 'POST') {
      const body = JSON.parse(route.request().postData());
      sent.push(body);
      const reply = answer(body);
      if (reply.status === 200) me = { ...reply.json.user, account: reply.json.account };
      return route.fulfill(reply);
    }
    if (path.endsWith('/auth/me')) return route.fulfill(me ? { json: me } : { status: 401, json: { error: 'Authentication required.' } });
    return route.fallback();
  });
  return sent;
};
const submit = async (page) => {
  await page.fill('#email', 'member@example.com');
  await page.fill('#password', 'Secret@123');
  await page.locator('form button[type="submit"]').click();
};

test('password login: no Family / Student tabs; an account of the other kind logs in through its own portal by itself', async ({ page }) => {
  const sent = await loginWith(page, (body) =>
    body.portal === 'STUDENT'
      ? { status: 403, json: { error: FAMILY_MSG } }
      : { status: 200, json: { user: MEMBER, accessToken: 'a'.repeat(64), account: { type: 'FAMILY', status: 'ACTIVE' } } },
  );
  await page.goto('/login?portal=student&method=password');
  await expect(page.getByRole('heading', { name: 'Login with password' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Student Login' })).toHaveCount(0);
  await submit(page);
  await expect(page).toHaveURL(/\/portal$/);
  expect(sent.map((body) => body.portal)).toEqual(['STUDENT', 'FAMILY']);
});

test('a Student account lands on its dashboard and family pages are closed to it', async ({ page }) => {
  await loginWith(page, () => ({ status: 200, json: { user: MEMBER, accessToken: 'a'.repeat(64), account: { type: 'STUDENT', status: 'ACTIVE' } } }));
  await page.goto('/login?portal=student&method=password&returnTo=%2Fportal%2Ffamily');
  await submit(page);
  await expect(page).toHaveURL(/\/portal$/);
  await expect(page.locator('a[href="/portal/family"]')).toHaveCount(0);
  await page.goto('/portal/event-kharcha');
  await expect(page).toHaveURL(/\/portal$/);
});

test('Hindi: Login or Sign up in Hindi, and the switch to the password login', async ({ page }) => {
  await loginWith(page, () => ({ status: 401, json: { error: 'Invalid email/phone or password.' } }));
  await page.addInitScript(() => localStorage.setItem('pss_lang', 'hi'));
  await page.goto('/login');
  await expect(page.getByRole('heading', { name: 'लॉगिन या साइन अप' })).toBeVisible();
  await page.getByRole('button', { name: 'पासवर्ड से लॉगिन करें (प्रशासक भी)' }).click();
  await expect(page.getByRole('heading', { name: 'पासवर्ड से लॉगिन' })).toBeVisible();
});

test('login, password reset by email and by mobile send a reCAPTCHA token', async ({ page }) => {
  const sent = {};
  await page.addInitScript(() => localStorage.setItem('pss_lang', 'en'));
  await mockApi(page, { 'GET /auth/me': NOT_LOGGED_IN });
  for (const [key, glob, reply] of [
    ['login', '**/api/v1/auth/sessions', { status: 401, json: { error: 'Invalid email or password.' } }],
    ['reset', '**/api/v1/auth/password-resets', { json: { ok: true } }],
    ['mobile', '**/api/v1/auth/mobile-otps', { json: { ok: true, channel: 'WHATSAPP', expiresInSeconds: 600 } }],
  ]) await page.route(glob, (route) => { sent[key] = route.request().postDataJSON(); return route.fulfill(reply); });
  await page.goto('/login?method=password');
  await page.fill('#email', 'member@example.com');
  await page.fill('#password', 'Secret@123');
  await page.locator('form button[type="submit"]').click();
  await expect.poll(() => sent.login?.recaptchaToken).toBe('test-recaptcha-token');
  await page.goto('/forgot-password');
  await page.getByRole('tab', { name: 'Using mobile' }).click(); // email is the first tab
  await page.locator('#otp-mobile').fill('9926877375');
  await page.getByRole('button', { name: 'Send code' }).click();
  await expect.poll(() => sent.mobile).toMatchObject({ mobile: '9926877375', purpose: 'RESET', recaptchaToken: 'test-recaptcha-token' });
  await page.getByRole('tab', { name: 'Using email' }).click();
  await page.locator('#fp-email').fill('member@example.com');
  await page.locator('#fp-email').press('Enter');
  await expect.poll(() => sent.reset).toEqual({ email: 'member@example.com', recaptchaToken: 'test-recaptcha-token' });
});

test('the session check uses GET /auth/sessions/current: a visitor gets no 401 in the console, a member is logged in', async ({ page }) => {
  // Checks the desktop sidebar / header links (on phones they sit in the menu).
  await page.setViewportSize({ width: 1280, height: 900 });
  const errors = [];
  page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
  await page.addInitScript(() => localStorage.setItem('pss_lang', 'en'));
  const calls = await mockApi(page, { 'GET /auth/sessions/current': { user: null } });
  await page.goto('/');
  await expect(page.getByRole('link', { name: 'Member Login' }).first()).toBeVisible();
  expect(calls.some((call) => call.key === 'GET /auth/me')).toBe(false);
  expect(errors.filter((text) => /401|Unauthorized/.test(text))).toEqual([]);
  const member = await page.context().newPage();
  await mockApi(member, { 'GET /auth/sessions/current': { user: MEMBER } });
  await member.goto('/portal');
  await expect(member).toHaveURL(/\/portal$/);
});

test('forgot password: "Using email" is the first tab and is selected, "Using mobile" comes second', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('pss_lang', 'en'));
  await mockApi(page, { 'GET /auth/me': NOT_LOGGED_IN });
  await page.goto('/forgot-password');
  await expect(page.getByRole('tab')).toHaveText(['Using email', 'Using mobile']);
  await expect(page.getByRole('tab', { name: 'Using email' })).toHaveAttribute('aria-selected', 'true');
  await expect(page.locator('#fp-email')).toBeVisible();
});
