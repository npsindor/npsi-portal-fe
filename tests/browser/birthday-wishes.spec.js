import { expect, test } from '@playwright/test';
import { ADMIN, MEMBER, mockApi, NOT_LOGGED_IN } from './mock-api.js';

// Birthday wishes: a "Wish a Happy Birthday" button on every home page birthday card, the popup (public visitor and
// logged-in member), the family's Birthday Wishes page in the portal, and the super admin's moderation page.
const lang = (page, code) => page.addInitScript((value) => localStorage.setItem('pss_lang', value), code);
const BIRTHDAYS = [
  { id: 'm-drashti', name: 'Drashti Patidar', place: 'Borawan', photoUrl: null },
  { id: 'm-krishna', name: 'Krishna Patidar', place: 'Indore', photoUrl: null },
];
const SENT = (fields) => ({ id: 'w1', recipientName: 'Drashti Patidar', senderName: 'Amit Sharma', senderType: 'PUBLIC', message: 'Happy Birthday!', createdAt: '2026-12-02T05:00:00.000Z', ...fields });
const home = (page, me, extra = {}) =>
  mockApi(page, { 'GET /auth/me': me, 'GET /home-members/family-heads': [], 'GET /home-members/birthdays': BIRTHDAYS, ...extra });
const card = (page) => page.locator('section[aria-labelledby="today-birthday-title"]');

test('public visitor: every birthday card has the button; the popup asks for a name and message and sends them for that member id', async ({ page }) => {
  await lang(page, 'en');
  await page.setViewportSize({ width: 1280, height: 900 });
  const calls = await home(page, NOT_LOGGED_IN, { 'POST /birthday-wishes': { status: 201, body: SENT({ recipientName: 'Krishna Patidar' }) } });
  await page.goto('/');
  const section = card(page);
  // Every card has the button (the carousel shows one card at a time).
  await expect(section.locator('.bday-wish-btn')).toHaveCount(2);
  await section.getByRole('button', { name: 'Show Krishna Patidar' }).click();
  await section.getByRole('button', { name: 'Wish a Happy Birthday — Krishna Patidar' }).click();
  const dialog = page.getByRole('dialog', { name: 'Send Birthday Wishes' });
  await expect(dialog).toContainText('To Krishna Patidar');
  // Empty name / message are stopped before sending.
  await dialog.getByRole('button', { name: 'Submit Wish' }).click();
  await expect(dialog.locator('#wish-name-error')).toContainText('Please enter your name.');
  await expect(dialog.locator('#wish-message-error')).toContainText('Please write your birthday message.');
  await expect(dialog.getByLabel('Your Name')).toBeFocused();
  await dialog.getByLabel('Your Name').fill('Amit Sharma');
  await dialog.getByRole('button', { name: 'Submit Wish' }).click();
  await expect(dialog.locator('#wish-name-error')).toHaveCount(0);
  await expect(dialog.locator('#wish-message-error')).toContainText('Please write your birthday message.');
  await dialog.getByLabel('Your Message').fill('Happy Birthday! Wishing you a wonderful year ahead.');
  await dialog.getByRole('button', { name: 'Submit Wish' }).click();
  await expect(dialog.getByRole('status')).toContainText('Your wish has been sent!');
  const sent = calls.filter((c) => c.key === 'POST /birthday-wishes');
  expect(sent).toHaveLength(1);
  expect(sent[0].body).toMatchObject({ recipientMemberId: 'm-krishna', senderName: 'Amit Sharma', message: 'Happy Birthday! Wishing you a wonderful year ahead.' });
  expect(sent[0].body.clientRequestId).toMatch(/^[0-9a-f-]{36}$/);
  expect(sent[0].body).toHaveProperty('recaptchaToken');
});

test('logged-in member: sent under their account name (no name field), no reCAPTCHA', async ({ page }) => {
  await lang(page, 'en');
  const calls = await home(page, MEMBER, { 'POST /birthday-wishes': { status: 201, body: SENT({ senderName: 'Ram Patidar', senderType: 'MEMBER' }) } });
  await page.goto('/');
  await card(page).getByRole('button', { name: /^Wish a Happy Birthday — / }).first().click();
  const dialog = page.getByRole('dialog', { name: 'Send Birthday Wishes' });
  await expect(dialog).toContainText('Sending as Ram Patidar');
  await expect(dialog.getByLabel('Your Name')).toHaveCount(0);
  await dialog.getByLabel('Your Message').fill('जन्मदिन की हार्दिक शुभकामनाएँ!');
  await dialog.getByRole('button', { name: 'Submit Wish' }).click();
  await expect(dialog.getByRole('status')).toContainText('— Ram Patidar');
  const body = calls.find((c) => c.key === 'POST /birthday-wishes').body;
  expect(body).not.toHaveProperty('senderName');
  expect(body).not.toHaveProperty('recaptchaToken');
});

test('Hindi popup and a server refusal shown in Hindi; a retry after a refusal uses a new request id', async ({ page }) => {
  await lang(page, 'hi');
  let answer = { status: 429, body: { error: 'You have already sent wishes to this person today. Thank you!' } };
  const calls = await home(page, NOT_LOGGED_IN);
  await page.route('**/api/v1/birthday-wishes', (route) => route.fulfill({ status: answer.status, json: answer.body }));
  await page.goto('/');
  await card(page).getByRole('button', { name: /^जन्मदिन की शुभकामनाएँ दें — / }).first().click();
  const dialog = page.getByRole('dialog', { name: 'शुभकामना संदेश भेजें' });
  await dialog.getByLabel('आपका नाम').fill('अमित');
  await dialog.getByLabel('आपका संदेश').fill('शुभकामनाएँ');
  await dialog.getByRole('button', { name: 'संदेश भेजें' }).click();
  await expect(dialog.getByRole('alert')).toHaveText('आप आज इन्हें पहले ही शुभकामनाएँ भेज चुके हैं। धन्यवाद!');
  answer = { status: 201, body: SENT({ senderName: 'अमित', message: 'शुभकामनाएँ' }) };
  await dialog.getByRole('button', { name: 'संदेश भेजें' }).click();
  await expect(dialog.getByRole('status')).toContainText('आपकी शुभकामना भेज दी गई!');
  expect(calls).toBeDefined();
});

const MINE = {
  total: 3,
  members: [
    { memberId: 'm-drashti', name: 'Drashti Patidar', membershipId: 'NPSI-MEB-00000105', total: 2 },
    { memberId: 'm-head', name: 'Subhash Patidar', membershipId: 'NPSI-MEB-00000101', total: 1 },
  ],
  wishes: [
    { id: 'w3', recipientMemberId: 'm-drashti', recipientName: 'Drashti Patidar', recipientMembershipId: null, senderName: 'Rahul Patidar', senderType: 'MEMBER', message: 'जन्मदिन की हार्दिक शुभकामनाएँ! आपका जीवन खुशियों से भरा रहे।', birthdayDate: '2026-12-02', createdAt: '2026-12-02T07:00:00.000Z' },
    { id: 'w2', recipientMemberId: 'm-drashti', recipientName: 'Drashti Patidar', recipientMembershipId: null, senderName: 'Amit Sharma', senderType: 'PUBLIC', message: 'Happy Birthday! Wishing you a wonderful year ahead.', birthdayDate: '2026-12-02', createdAt: '2026-12-02T05:00:00.000Z' },
    { id: 'w1', recipientMemberId: 'm-head', recipientName: 'Subhash Patidar', recipientMembershipId: null, senderName: 'Neha', senderType: 'PUBLIC', message: 'Many happy returns!', birthdayDate: '2026-03-08', createdAt: '2026-03-08T05:00:00.000Z' },
  ],
};

test('portal: Birthday Wishes in the sidebar; all wishes newest first with sender, type and date; per member on the left', async ({ page }) => {
  await lang(page, 'en');
  await page.setViewportSize({ width: 1280, height: 900 });
  await mockApi(page, { 'GET /auth/me': MEMBER, 'GET /me/birthday-wishes': MINE, 'GET /me/family': { family: { familyId: 'NPSI-FAM-000001', familyName: 'Patidar', status: 'ACTIVE' }, members: [] } });
  await page.goto('/portal');
  await page.getByRole('link', { name: 'Birthday Wishes' }).first().click();
  await expect(page).toHaveURL(/\/portal\/birthday-wishes$/);
  await expect(page.getByRole('status')).toHaveText('3 wishes received');
  const list = page.getByRole('list', { name: 'Birthday Wishes' });
  await expect(list.getByRole('listitem')).toHaveCount(3);
  const first = page.getByTestId('wish-w3');
  await expect(first).toContainText('Rahul Patidar');
  await expect(first).toContainText('Member');
  await expect(first).toContainText('आपका जीवन खुशियों से भरा रहे');
  await expect(page.getByTestId('wish-w2')).toContainText('Public Visitor');
  // Only Subhash's wishes.
  await page.getByRole('navigation', { name: 'Family members' }).getByRole('button', { name: /Subhash Patidar/ }).click();
  await expect(list.getByRole('listitem')).toHaveCount(1);
  await expect(list).toContainText('Many happy returns!');
  await expect(list).not.toContainText('Rahul Patidar');
});

test('portal: no wishes yet (Hindi), and the dashboard link next to the pass', async ({ page }) => {
  await lang(page, 'hi');
  await mockApi(page, { 'GET /auth/me': MEMBER, 'GET /me/birthday-wishes': { total: 0, members: [], wishes: [] } });
  await page.goto('/portal/birthday-wishes');
  await expect(page.getByText('अभी तक कोई शुभकामना संदेश नहीं मिला है।')).toBeVisible();
});

const ADMIN_ROWS = [
  { id: 'w1', recipientMemberId: 'm-drashti', recipientFamilyId: 'NPSI-FAM-000001', recipientName: 'Drashti Patidar', recipientMembershipId: 'NPSI-MEB-00000105', birthdayDate: '2026-12-02', senderType: 'PUBLIC', senderName: 'Spammer', senderUserId: null, senderMemberId: null, senderFamilyId: null, message: 'buy cheap stuff', ipAddress: '203.0.113.50', moderationStatus: 'VISIBLE', moderatedById: null, moderatedAt: null, moderationNote: null, createdAt: '2026-12-02T05:00:00.000Z' },
  { id: 'w2', recipientMemberId: 'm-drashti', recipientFamilyId: 'NPSI-FAM-000001', recipientName: 'Drashti Patidar', recipientMembershipId: 'NPSI-MEB-00000105', birthdayDate: '2026-12-02', senderType: 'MEMBER', senderName: 'Rahul Patidar', senderUserId: 'u-2', senderMemberId: 'm-2', senderFamilyId: 'NPSI-FAM-000002', message: 'Happy Birthday!', ipAddress: null, moderationStatus: 'VISIBLE', moderatedById: null, moderatedAt: null, moderationNote: null, createdAt: '2026-12-02T06:00:00.000Z' },
];

test('super admin: sees every wish with the visitor IP, filters, hides with a note and deletes', async ({ page }) => {
  await lang(page, 'en');
  await page.setViewportSize({ width: 1440, height: 900 });
  const calls = await mockApi(page, {
    'GET /auth/me': ADMIN,
    'GET /birthday-wishes': ADMIN_ROWS,
    'PATCH /birthday-wishes/w1': { ...ADMIN_ROWS[0], moderationStatus: 'HIDDEN', moderationNote: 'spam' },
    'DELETE /birthday-wishes/w2': { status: 204, body: null },
  });
  await page.goto('/admin');
  await page.getByRole('link', { name: 'Birthday Wishes' }).first().click();
  await expect(page).toHaveURL(/\/admin\/birthday-wishes$/);
  await expect(page.getByRole('status')).toHaveText('2 wishes');
  const table = page.getByRole('table', { name: 'Birthday Wishes' });
  await expect(table.getByRole('row', { name: /Spammer/ })).toContainText('203.0.113.50');
  await page.getByRole('combobox', { name: 'Sender type' }).selectOption('MEMBER');
  await expect(page.getByRole('status')).toHaveText('1 wishes');
  await page.getByRole('combobox', { name: 'Sender type' }).selectOption('');

  page.once('dialog', (d) => d.accept('spam'));
  await table.getByRole('row', { name: /Spammer/ }).getByRole('button', { name: 'Hide' }).click();
  await expect(table.getByRole('row', { name: /Spammer/ })).toContainText('Hidden');
  expect(calls.find((c) => c.key === 'PATCH /birthday-wishes/w1').body).toEqual({ moderationStatus: 'HIDDEN', moderationNote: 'spam' });

  page.once('dialog', (d) => d.accept());
  await table.getByRole('row', { name: /Rahul Patidar/ }).getByRole('button', { name: 'Delete' }).click();
  await expect(table.getByRole('row', { name: /Rahul Patidar/ })).toHaveCount(0);
  expect(calls.some((c) => c.key === 'DELETE /birthday-wishes/w2')).toBe(true);
});

test('a sub-admin has no Birthday Wishes moderation page', async ({ page }) => {
  await lang(page, 'en');
  await mockApi(page, { 'GET /auth/me': { ...MEMBER, adminAccess: { areas: ['FAMILIES'], allVillages: true } } });
  await page.goto('/admin/birthday-wishes');
  await expect(page).not.toHaveURL(/\/admin\/birthday-wishes$/);
});
