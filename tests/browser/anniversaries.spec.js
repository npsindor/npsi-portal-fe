import { expect, test } from '@playwright/test';
import { ADMIN, MEMBER, mockApi, NOT_LOGGED_IN } from './mock-api.js';

// Marriage anniversaries: "Today Anniversary" on the home page (a couple is one card, wishes carry the occasion), the
// optional anniversary field in Registration (married) and My Family, and the super admin's Anniversaries page.
const lang = (page, code) => page.addInitScript((value) => localStorage.setItem('pss_lang', value), code);
const COUPLES = [
  { id: 'm-ramesh', name: 'ramesh patidar & sita patidar', names: ['ramesh patidar', 'sita patidar'], place: 'borawan', photoUrl: null, partnerPhotoUrl: null },
  { id: 'm-mohan', name: 'Mohan Patidar', names: ['Mohan Patidar'], place: 'Indore', photoUrl: null, partnerPhotoUrl: null },
];
const indiaToday = () => new Date(Date.now() + 5.5 * 3600 * 1000).toISOString().slice(0, 10);
const shiftDays = (iso, days) => new Date(Date.parse(`${iso}T00:00:00Z`) + days * 86400000).toISOString().slice(0, 10);
const section = (page) => page.locator('section[aria-labelledby="today-anniversary-title"]');

test('home: Today Anniversary shows couples (both names, two photos) and sends an ANNIVERSARY wish', async ({ page }) => {
  await lang(page, 'en');
  await page.setViewportSize({ width: 1280, height: 900 });
  const calls = await mockApi(page, {
    'GET /auth/me': NOT_LOGGED_IN,
    'GET /home-members/anniversaries': COUPLES,
    'POST /birthday-wishes': { status: 201, body: { id: 'w1', recipientName: 'Ramesh Patidar & Sita Patidar', occasion: 'ANNIVERSARY', senderName: 'Amit', senderType: 'PUBLIC', message: 'Happy Anniversary!', createdAt: '2026-12-03T05:00:00.000Z' } },
  });
  await page.goto('/');
  const card = section(page);
  await expect(card.getByRole('heading', { name: 'Today Anniversary' })).toBeVisible();
  await expect(card).toContainText('2 anniversaries today');
  await expect(card).toContainText('Ramesh Patidar & Sita Patidar');
  await card.getByRole('button', { name: 'Show Ramesh Patidar & Sita Patidar' }).click();
  await card.getByRole('button', { name: 'Wish a Happy Anniversary — Ramesh Patidar & Sita Patidar' }).click();
  const dialog = page.getByRole('dialog', { name: 'Send Anniversary Wishes' });
  await dialog.getByRole('button', { name: 'Submit Wish' }).click();
  await expect(dialog.locator('#wish-message-error')).toContainText('Please write your anniversary message.');
  await dialog.getByLabel('Your Name').fill('Amit');
  await dialog.getByLabel('Your Message').fill('Happy Anniversary!');
  await dialog.getByRole('button', { name: 'Submit Wish' }).click();
  await expect(dialog.getByRole('status')).toContainText('Your wish has been sent!');
  const sent = calls.find((c) => c.key === 'POST /birthday-wishes').body;
  expect(sent).toMatchObject({ recipientMemberId: 'm-ramesh', occasion: 'ANNIVERSARY', message: 'Happy Anniversary!' });
});

test('home: no anniversaries today shows the empty message (Hindi)', async ({ page }) => {
  await lang(page, 'hi');
  await mockApi(page, { 'GET /auth/me': NOT_LOGGED_IN });
  await page.goto('/');
  await expect(section(page)).toContainText('आज किसी की वैवाहिक वर्षगांठ नहीं है');
});

test('home: Admin → Page visibility can switch Today Anniversary off (Today Birthday stays)', async ({ page }) => {
  await mockApi(page, { 'GET /auth/me': NOT_LOGGED_IN, 'GET /site-visibility': { hidden: ['section:home.anniversaries'] } });
  await page.goto('/');
  await expect(page.locator('section[aria-labelledby="today-birthday-title"]')).toBeVisible();
  await expect(section(page)).toHaveCount(0);
});

test('registration: the anniversary field appears only for Married, is optional, checked and sent', async ({ page }) => {
  await lang(page, 'en');
  await mockApi(page, { 'GET /auth/me': MEMBER, 'GET /me/registrations': { registrations: [], completion: { percent: 50, missing: [] } } });
  await page.goto('/portal/registration');
  await page.locator('#reg-first').waitFor();
  await expect(page.locator('#reg-anniversary')).toHaveCount(0);
  await page.locator('#reg-marital').selectOption('MARRIED');
  await expect(page.locator('#reg-anniversary')).toBeVisible();
  await page.locator('#reg-dob').fill('1990-05-06');
  await page.locator('#reg-anniversary').fill('1985-01-01');
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  await expect(page.locator('#reg-anniversary-error')).toContainText("can't be before the date of birth");
  await page.locator('#reg-marital').selectOption('SINGLE');
  await expect(page.locator('#reg-anniversary')).toHaveCount(0);
});

test('My Family: a spouse gets the anniversary field and it is saved', async ({ page }) => {
  await lang(page, 'en');
  const FAMILY = { id: 'f1', familyId: 'NPSI-FAM-000001', familyName: 'Patidar', headName: 'Subhash Patidar', memberCount: 1, status: 'ACTIVE', registrationDate: '2026-01-02T00:00:00.000Z' };
  const HEAD = { id: 'm1', familyId: FAMILY.familyId, name: 'Subhash Patidar', relationship: 'Head', gender: 'Male', status: 'ACTIVE', dob: '1985-03-08' };
  const calls = await mockApi(page, {
    'GET /auth/me': MEMBER,
    'GET /me/family': { family: FAMILY, members: [HEAD] },
    'POST /family-members': { status: 201, body: { ...HEAD, id: 'm2', name: 'Sita Patidar', relationship: 'Wife' } },
  });
  await page.goto('/portal/family');
  await page.getByRole('button', { name: 'Add Member' }).first().click();
  await page.locator('#member-name').fill('Sita Patidar');
  await page.locator('#member-relationship').selectOption('Spouse');
  await page.locator('#member-dob').fill('1988-02-10');
  await page.locator('#member-anniversary').fill('2010-11-20');
  await page.locator('.sticky.bottom-0').getByRole('button', { name: 'Add Member' }).click();
  await expect.poll(() => calls.some((c) => c.key === 'POST /family-members')).toBe(true);
  expect(calls.find((c) => c.key === 'POST /family-members').body).toMatchObject({ anniversaryDate: '2010-11-20', maritalStatus: 'MARRIED' });
});

test('admin Anniversaries: couples grouped, today first, range and village filters', async ({ page }) => {
  await lang(page, 'en');
  const today = indiaToday();
  const thisYear = (iso, year) => `${year}${iso.slice(4)}`;
  const member = (id, name, familyId, relationship, date, extra = {}) => ({ id, name, familyId, relationship, anniversaryDate: date, status: 'ACTIVE', ...extra });
  await mockApi(page, {
    'GET /auth/me': ADMIN,
    'GET /family-members': [
      member('a1', 'Ramesh Patidar', 'NPSI-FAM-000001', 'Head', thisYear(today, 2001), { mobile: '9876543210' }),
      member('a2', 'Sita Patidar', 'NPSI-FAM-000001', 'Wife', thisYear(today, 2001)),
      member('b1', 'Mohan Patidar', 'NPSI-FAM-000002', 'Head', thisYear(shiftDays(today, 10), 1995)),
      member('c1', 'Gopal Patidar', 'NPSI-FAM-000003', 'Head', thisYear(shiftDays(today, 60), 1999)),
      member('d1', 'No Date', 'NPSI-FAM-000003', 'Wife', null),
    ],
    'GET /families': [
      { id: 'f1', familyId: 'NPSI-FAM-000001', familyName: 'Patidar', village: 'Borawan' },
      { id: 'f2', familyId: 'NPSI-FAM-000002', familyName: 'Patidar', village: 'Indore' },
      { id: 'f3', familyId: 'NPSI-FAM-000003', familyName: 'Patidar', village: 'Borawan' },
    ],
  });
  await page.goto('/admin/anniversaries');
  const table = page.getByRole('table', { name: 'Anniversaries' });
  const rows = table.locator('tbody tr');
  await expect(rows).toHaveCount(2);
  await expect(rows.nth(0)).toContainText('Ramesh Patidar & Sita Patidar');
  await expect(rows.nth(0)).toContainText('Today');
  await expect(rows.nth(1)).toContainText('In 10 days');
  await page.getByRole('combobox', { name: 'Show' }).selectOption('all');
  await expect(rows).toHaveCount(3);
  await page.getByRole('combobox', { name: 'Village', exact: true }).selectOption({ label: 'Borawan (2)' });
  await expect(rows).toHaveCount(2);
  // In the admin menu (closed on phones, so only present).
  await expect(page.locator('a[href="/admin/anniversaries"]').first()).toBeAttached();
});

test('My Family: a registered head without a marital status gets "Add marriage anniversary"; saving it marks them Married', async ({ page }) => {
  await lang(page, 'en');
  const FAMILY = { id: 'f1', familyId: 'NPSI-FAM-000001', familyName: 'Patidar', headName: 'Subhash Patidar', memberCount: 1, status: 'ACTIVE', registrationDate: '2026-01-02T00:00:00.000Z' };
  const HEAD = { id: 'm1', familyId: FAMILY.familyId, name: 'Subhash Patidar', relationship: 'Head', gender: 'Male', status: 'ACTIVE', dob: '1985-03-08', maritalStatus: null, anniversaryDate: null };
  const calls = await mockApi(page, {
    'GET /auth/me': MEMBER,
    'GET /me/family': { family: FAMILY, members: [HEAD] },
    'PATCH /family-members/m1': { status: 200, body: { ...HEAD, maritalStatus: 'MARRIED', anniversaryDate: '2010-11-20' } },
  });
  await page.goto('/portal/family');
  await page.getByRole('button', { name: 'Add marriage anniversary' }).click();
  await page.locator('#member-anniversary').fill('2010-11-20');
  await page.locator('.sticky.bottom-0').getByRole('button', { name: /Update Member|Save/ }).click();
  await expect.poll(() => calls.find((c) => c.key === 'PATCH /family-members/m1')?.body).toMatchObject({ anniversaryDate: '2010-11-20', maritalStatus: 'MARRIED' });
});

test('home counters: Families, Students and Family Members (no Shagun Bandhan count)', async ({ page }) => {
  await lang(page, 'en');
  await mockApi(page, { 'GET /auth/me': NOT_LOGGED_IN, 'GET /stats': { families: 54, members: 187, students: 12, sagunProfiles: 9 } });
  await page.goto('/');
  const strip = page.locator('section[aria-labelledby="community-counters-heading"]');
  await expect(strip).toContainText('Family Members');
  await expect(strip).toContainText('187');
  await expect(strip).not.toContainText('Shagun Bandhan');
});

test('My Family: a save made right after the page opens shows the saved data (the shared family read is refreshed)', async ({ page }) => {
  await lang(page, 'en');
  const FAMILY = { id: 'f1', familyId: 'NPSI-FAM-000001', familyName: 'Patidar', headName: 'Subhash Patidar', memberCount: 1, status: 'ACTIVE', registrationDate: '2026-01-02T00:00:00.000Z' };
  const HEAD = { id: 'm1', familyId: FAMILY.familyId, name: 'Subhash Patidar', relationship: 'Head', gender: 'Male', status: 'ACTIVE', dob: '1985-03-08', maritalStatus: null, anniversaryDate: null };
  let saved = false;
  await mockApi(page, {
    'GET /auth/me': MEMBER,
    'PATCH /family-members/m1': { status: 200, body: { ...HEAD, maritalStatus: 'MARRIED', anniversaryDate: '2010-11-20' } },
  });
  await page.route('**/api/v1/me/family', (route) => route.fulfill({ json: { family: FAMILY, members: [saved ? { ...HEAD, maritalStatus: 'MARRIED', anniversaryDate: '2010-11-20' } : HEAD] } }));
  await page.route('**/api/v1/family-members/m1', (route) => {
    saved = true;
    return route.fulfill({ json: { ...HEAD, maritalStatus: 'MARRIED', anniversaryDate: '2010-11-20' } });
  });
  await page.goto('/portal/family');
  await page.getByRole('button', { name: 'Add marriage anniversary' }).click();
  await page.locator('#member-anniversary').fill('2010-11-20');
  await page.locator('.sticky.bottom-0').getByRole('button', { name: /Update Member/ }).click();
  await expect(page.getByText('Marriage Anniversary:')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Add marriage anniversary' })).toHaveCount(0);
});
