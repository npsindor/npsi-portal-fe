import { expect, test } from '@playwright/test';
import { ADMIN, MEMBER, mockApi, NOT_LOGGED_IN } from './mock-api.js';

// Super admin → Profile Completion: every member's percentage (lowest first), what is missing, filters and the
// rule that a profile without an email is never 100%. Plus the three Login / Join buttons at the top of the site.
const lang = (page, code) => page.addInitScript((value) => localStorage.setItem('pss_lang', value), code);
const row = (over) => ({ userId: 'u', name: 'X', email: null, phone: null, phoneVerified: false, accountStatus: 'active', type: 'FAMILY', familyId: null, familyName: null, studentId: null, village: null, percent: 0, missing: [], next: null, createdAt: '2026-11-01T00:00:00.000Z', ...over });
const ROWS = [
  row({ userId: 'u1', name: 'Ramesh Patidar', phone: '9876543210', phoneVerified: true, familyId: 'NPS-0001', familyName: 'Patidar Parivar', village: 'Ghegawa', percent: 90, missing: ['email'], next: 'email' }),
  row({ userId: 'u2', name: 'Sita Patidar', email: 'sita@example.com', phone: '9876500000', phoneVerified: false, familyId: 'NPS-0002', familyName: 'Sita Parivar', village: 'Bagwa', percent: 90, missing: ['mobileVerified'], next: 'mobileVerified' }),
  row({ userId: 'u3', name: 'Mohan Patidar', email: 'mohan@example.com', phone: '9876511111', phoneVerified: true, familyId: 'NPS-0003', familyName: 'Mohan Parivar', village: 'Ghegawa', percent: 100 }),
  row({ userId: 'u4', name: 'Anil Student', email: 'anil@example.com', type: 'STUDENT', studentId: 'STU-01', percent: 45, missing: ['mobileVerified', 'approved'], next: 'approved' }),
];

test('super admin sees every member’s completion, missing steps, filters and search', async ({ page }) => {
  await lang(page, 'en');
  await page.setViewportSize({ width: 1400, height: 900 });
  await mockApi(page, { 'GET /auth/me': ADMIN, 'GET /profile-completions': ROWS });
  await page.goto('/admin/profile-completion');
  await expect(page.getByRole('heading', { name: 'Profile Completion' })).toBeVisible();
  await expect(page.getByRole('status')).toContainText('4 members · 1 of 4 complete · 1 without email');
  const rows = page.getByTestId('completion-row');
  await expect(rows).toHaveCount(4);
  const ramesh = rows.filter({ hasText: 'Ramesh Patidar' });
  await expect(ramesh).toContainText('No email');
  await expect(ramesh.getByTestId('completion-percent')).toHaveText('90%');
  await expect(ramesh).toContainText('Email');
  await expect(rows.filter({ hasText: 'Sita Patidar' })).toContainText('(not verified)');
  await expect(rows.filter({ hasText: 'Mohan Patidar' })).toContainText('All done');

  await page.getByTestId('completion-filter').selectOption('noEmail');
  await expect(rows).toHaveCount(1);
  await expect(rows.first()).toContainText('Ramesh Patidar');
  await page.getByTestId('completion-filter').selectOption('noMobile');
  await expect(rows).toHaveCount(2);
  await page.getByTestId('completion-filter').selectOption('complete');
  await expect(rows).toHaveCount(1);
  await expect(rows.first()).toContainText('Mohan Patidar');
  await page.getByTestId('completion-filter').selectOption('all');
  await page.getByTestId('completion-type').selectOption('STUDENT');
  await expect(rows).toHaveCount(1);
  await expect(rows.first()).toContainText('STU-01');
  await page.getByTestId('completion-type').selectOption('all');
  await page.getByPlaceholder(/Search name/).fill('NPS-0002');
  await expect(rows).toHaveCount(1);
  await expect(rows.first()).toContainText('Sita Patidar');
});

test('Hindi labels, and the admin menu links to the page', async ({ page }) => {
  await lang(page, 'hi');
  await page.setViewportSize({ width: 1400, height: 900 });
  await mockApi(page, { 'GET /auth/me': ADMIN, 'GET /profile-completions': ROWS });
  await page.goto('/admin');
  await page.getByRole('link', { name: 'प्रोफ़ाइल पूर्णता' }).first().click();
  await expect(page).toHaveURL(/\/admin\/profile-completion$/);
  await expect(page.getByRole('heading', { name: 'प्रोफ़ाइल पूर्णता' })).toBeVisible();
  await expect(page.getByTestId('completion-row').filter({ hasText: 'Ramesh Patidar' })).toContainText('ईमेल नहीं');
});

test('a member (not super admin) cannot open the page', async ({ page }) => {
  await lang(page, 'en');
  await mockApi(page, { 'GET /auth/me': MEMBER, 'GET /profile-completions': ROWS });
  await page.goto('/admin/profile-completion');
  await expect(page.getByRole('heading', { name: 'Profile Completion' })).toHaveCount(0);
});

for (const width of [1440, 390]) {
  test(`top Member Login / Student Login / Join buttons are clickable (${width}px)`, async ({ page }) => {
    await lang(page, 'en');
    await page.setViewportSize({ width, height: 850 });
    await mockApi(page, { 'GET /auth/me': NOT_LOGGED_IN });
    const visible = (name) => page.getByRole('link', { name, exact: true }).filter({ visible: true }).first();
    for (const [name, url] of [['Member Login', /\/login/], ['Student Login', /portal=student/], ['Join the Sangathan', /\/join/]]) {
      await page.goto('/');
      const link = visible(name);
      await expect(link).toBeVisible();
      await link.click();
      await expect(page).toHaveURL(url);
    }
  });
}
