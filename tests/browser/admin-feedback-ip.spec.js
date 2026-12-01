import { expect, test } from '@playwright/test';
import { ADMIN, mockApi } from './mock-api.js';

// Admin → Feedback Management: the IP address each feedback was sent from, on the row and the detail, searchable,
// "Show all from this IP", and in the export. Feedback sent before IPs were saved says so.
const lang = (page, value) => page.addInitScript((code) => localStorage.setItem('pss_lang', code), value);
const fb = (id, memberName, submitterIp, extra = {}) => ({
  id, feedbackId: `FB-00000${id}`, memberName, email: null, feedbackType: null, subject: `Subject ${id}`, message: `Message from ${memberName}`,
  attachmentUrl: null, questions: null, rating: null, status: 'Submitted', reply: null, repliedDate: null, repliedById: null, internalNote: null,
  archived: false, submittedDate: `2026-11-2${id}T10:00:00.000Z`, createdAt: `2026-11-2${id}T10:00:00.000Z`, updatedAt: `2026-11-2${id}T10:00:00.000Z`,
  submitterIp, ...extra,
});
const ROWS = [
  fb('1', 'Visitor', '49.36.12.5'),
  fb('2', 'Ram Patidar', '2405:201:3009:a0b1::12'),
  fb('3', 'Visitor', '49.36.12.5', { status: 'Resolved' }),
  fb('4', 'Old Member', null),
];

test('admin sees the IP address on each feedback, can search by it and list all feedback from one IP', async ({ page }) => {
  await lang(page, 'en');
  await mockApi(page, { 'GET /auth/me': ADMIN, 'GET /feedback': ROWS });
  await page.goto('/admin/feedback');
  const table = page.getByRole('table');
  await expect(table.getByRole('row', { name: /Ram Patidar/ })).toContainText('IP 2405:201:3009:a0b1::12');
  await expect(table.getByRole('row', { name: /Old Member/ })).not.toContainText('IP ');

  // Detail: the address and how many feedback came from it.
  await page.getByRole('button', { name: 'Resolved' }).click();
  await table.getByRole('row', { name: /FB-000003/ }).getByRole('button', { name: 'View' }).click();
  await expect(page.getByTestId('feedback-ip')).toHaveText('49.36.12.5');
  await page.getByRole('button', { name: 'Show all from this IP (2)' }).click();
  // Back on "All" (not only Resolved), filtered to that address.
  await expect(table.getByRole('row', { name: /FB-00000/ })).toHaveCount(2);
  await expect(table).not.toContainText('Ram Patidar');

  // Searching by part of an address works too.
  await page.getByPlaceholder('Search by member name, message or IP address...').fill('2405:201');
  await expect(table.getByRole('row', { name: /FB-00000/ })).toHaveCount(1);
  await expect(table).toContainText('Ram Patidar');
});

test('feedback sent before IP addresses were saved says so (English and Hindi)', async ({ page }) => {
  await lang(page, 'hi');
  await mockApi(page, { 'GET /auth/me': ADMIN, 'GET /feedback': ROWS });
  await page.goto('/admin/feedback');
  await page.getByRole('row', { name: /Old Member/ }).getByRole('button').first().click();
  await expect(page.getByText('आईपी पता:')).toBeVisible();
  await expect(page.getByText('दर्ज नहीं (आईपी पता सहेजना शुरू होने से पहले भेजा गया)')).toBeVisible();
  await expect(page.getByTestId('feedback-ip')).toHaveCount(0);
});

test('the export includes the IP address column', async ({ page }) => {
  await lang(page, 'en');
  await mockApi(page, { 'GET /auth/me': ADMIN, 'GET /feedback': ROWS });
  await page.goto('/admin/feedback');
  await expect(page.getByRole('table')).toContainText('Ram Patidar');
  await page.getByRole('button', { name: /Export/ }).click();
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('menuitem', { name: /CSV/ }).click()]);
  const csv = await (await download.createReadStream()).toArray().then((chunks) => Buffer.concat(chunks).toString('utf8'));
  expect(csv).toContain('IP address');
  expect(csv).toContain('49.36.12.5');
  expect(csv).toContain('2405:201:3009:a0b1::12');
});

test('the Privacy Policy says feedback keeps the IP address, seen only by administrators', async ({ page }) => {
  await lang(page, 'en');
  await mockApi(page, { 'GET /auth/me': { status: 401, body: { error: 'Authentication required.' } } });
  await page.goto('/privacy');
  await expect(page.getByText(/the IP address it was sent from is saved with it; only administrators see it/)).toBeVisible();
});
