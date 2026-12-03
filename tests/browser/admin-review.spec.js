import { expect, test } from '@playwright/test';
import { ADMIN, MEMBER as MEMBER_ACCOUNT, mockApi } from './mock-api.js';

const application = {
  id: 'app-1',
  applicationId: 'NPSI-APP-2026-000041',
  status: 'PENDING_VERIFICATION',
  familyHeadName: 'Ram Patidar',
  familyName: 'Patidar',
  mobile: '9876500001',
  email: 'ram@example.com',
  city: 'Indore',
  district: 'Indore',
  membersData: [{ name: 'Ram Patidar', relationship: 'Self' }],
  submittedDate: '2026-10-01T10:00:00.000Z',
  createdAt: '2026-10-01T10:00:00.000Z',
  updatedAt: '2026-10-01T10:00:00.000Z',
};

test('approving an application is one review call (no client-side family/member writes)', async ({ page }) => {
  const calls = await mockApi(page, {
    'GET /auth/me': ADMIN,
    'GET /applications': [application],
    'POST /applications/app-1/review': { application: { ...application, status: 'APPROVED' }, family: { familyId: 'NPSI-FAM-000055' }, members: [] },
  });
  await page.goto('/admin/applications');
  await page.getByRole('button', { name: 'Review' }).first().click();
  await page.getByRole('button', { name: 'Approve', exact: true }).click();
  await page.getByRole('button', { name: 'Confirm Approve' }).click();
  await expect.poll(() => calls.filter((c) => c.key === 'POST /applications/app-1/review').length).toBe(1);
  const review = calls.find((c) => c.key === 'POST /applications/app-1/review');
  expect(review.body).toMatchObject({ decision: 'APPROVED', lang: 'en' });
  const writes = calls.filter((c) => !c.key.startsWith('GET ') && c.key !== 'POST /applications/app-1/review');
  expect(writes).toEqual([]);
});

test('admin tables load every row in pages of 500', async ({ page }) => {
  const calls = await mockApi(page, { 'GET /auth/me': ADMIN });
  await page.goto('/admin/applications');
  await expect.poll(() => calls.filter((c) => c.key === 'GET /applications').length).toBeGreaterThan(0);
  const list = calls.find((c) => c.key === 'GET /applications');
  expect(list.query).toContain('limit=500');
  expect(list.query).toContain('offset=0');
});

test('Registrations show mobile, email and village (native place for older ones), searchable and exported', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('pss_lang', 'en'));
  await page.setViewportSize({ width: 1440, height: 900 });
  const older = { ...application, id: 'app-2', applicationId: 'NPSI-APP-2026-000042', familyHeadName: 'Mohan Mukati', familyName: 'Mukati', mobile: '9876500002', email: null, nativePlace: 'Kasrawad' };
  await mockApi(page, { 'GET /auth/me': ADMIN, 'GET /applications': [{ ...application, village: 'Borawan' }, older] });
  await page.goto('/admin/applications');
  const header = page.locator('thead');
  for (const name of ['Mobile', 'Email', 'Village']) await expect(header).toContainText(name);
  const ram = page.getByRole('row', { name: /Ram Patidar/ });
  await expect(ram).toContainText('9876500001');
  await expect(ram).toContainText('ram@example.com');
  await expect(ram).toContainText('Borawan');
  await expect(ram.getByRole('link', { name: '9876500001' })).toHaveAttribute('href', 'tel:9876500001');
  const mohan = page.getByRole('row', { name: /Mohan Mukati/ });
  await expect(mohan).toContainText('Kasrawad');
  await expect(mohan).toContainText('—');
  // Search by village, email and mobile.
  const search = page.getByPlaceholder(/Search by Application ID/);
  await search.fill('kasrawad');
  await expect(page.getByRole('row', { name: /Ram Patidar/ })).toHaveCount(0);
  await expect(mohan).toBeVisible();
  await search.fill('ram@example');
  await expect(page.getByRole('row', { name: /Mohan Mukati/ })).toHaveCount(0);
  await search.fill('');
  await page.getByRole('button', { name: /Export/ }).click();
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('menuitem', { name: /CSV/ }).click()]);
  const csv = Buffer.concat(await (await download.createReadStream()).toArray()).toString('utf8');
  for (const text of ['Mobile', 'Email', 'Village', '9876500002', 'ram@example.com', 'Borawan', 'Kasrawad']) expect(csv).toContain(text);
});

test('export: the super admin gets every field (members in numbered columns); a sub-admin only the table columns', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('pss_lang', 'en'));
  await page.setViewportSize({ width: 1440, height: 900 });
  const app = { ...application, village: 'Borawan', gotra: 'Kashyap', pincode: '452001', membersData: [{ name: 'Ram Patidar', relationship: 'Self', dob: '1980-02-03' }, { name: 'Sita Patidar', relationship: 'Spouse', mobile: '9000000002' }] };
  const csvOf = async () => {
    await page.getByRole('button', { name: /Export/ }).click();
    const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('menuitem', { name: /CSV/ }).click()]);
    return { name: download.suggestedFilename(), text: Buffer.concat(await (await download.createReadStream()).toArray()).toString('utf8') };
  };
  await mockApi(page, { 'GET /auth/me': ADMIN, 'GET /applications': [app] });
  await page.goto('/admin/applications');
  await expect(page.getByRole('row', { name: /Ram Patidar/ })).toBeVisible();
  const full = await csvOf();
  expect(full.name).toBe('applications-full.csv');
  const header = full.text.split(/\r?\n/)[0];
  for (const label of ['Application ID', 'Mobile', 'District', 'Gotra', 'PIN code', 'Member 1 · Name', 'Member 1 · Date of birth', 'Member 2 · Name', 'Member 2 · Mobile']) expect(header).toContain(label);
  expect(full.text).toContain('Sita Patidar');

  const staff = { ...MEMBER_ACCOUNT, adminAccess: { areas: ['REGISTRATIONS'], allVillages: true, villages: [] } };
  await mockApi(page, { 'GET /auth/me': staff, 'GET /applications': [app] });
  await page.goto('/admin/applications');
  await expect(page.getByRole('row', { name: /Ram Patidar/ })).toBeVisible();
  const limited = await csvOf();
  expect(limited.name).toBe('applications.csv');
  const staffHeader = limited.text.split(/\r?\n/)[0];
  expect(staffHeader).not.toContain('Member 1');
  expect(staffHeader).not.toContain('Gotra');
});

test('Registrations: Village filter (villages from the rows, spellings grouped, "No village") and Status filter', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('pss_lang', 'en'));
  await page.setViewportSize({ width: 1440, height: 900 });
  const apps = [
    { ...application, id: 'a1', applicationId: 'NPSI-APP-2026-000101', familyHeadName: 'Ram Patidar', village: 'Borawan', status: 'PENDING_VERIFICATION' },
    { ...application, id: 'a2', applicationId: 'NPSI-APP-2026-000102', familyHeadName: 'Shyam Patidar', village: ' borawan ', status: 'APPROVED' },
    { ...application, id: 'a3', applicationId: 'NPSI-APP-2026-000103', familyHeadName: 'Mohan Mukati', village: null, nativePlace: 'Kasrawad', status: 'APPROVED' },
    { ...application, id: 'a4', applicationId: 'NPSI-APP-2026-000104', familyHeadName: 'Sita Choudhary', village: null, nativePlace: null, status: 'REJECTED' },
  ];
  await mockApi(page, { 'GET /auth/me': ADMIN, 'GET /applications': apps });
  await page.goto('/admin/applications');
  const village = page.getByRole('combobox', { name: 'Village', exact: true });
  await expect(village.locator('option')).toHaveCount(4);
  expect(await village.locator('option').evaluateAll((o) => o.map((x) => x.textContent.trim()))).toEqual(['Village: All', 'Borawan (2)', 'Kasrawad (1)', 'No village']);
  const status = page.getByRole('status');
  await expect(status).toHaveText('4 registrations');
  await village.selectOption({ label: 'Borawan (2)' });
  await expect(status).toHaveText('2 registrations');
  await expect(page.getByRole('row', { name: /Mohan Mukati/ })).toHaveCount(0);
  await page.getByRole('combobox', { name: 'Status', exact: true }).selectOption('APPROVED');
  await expect(status).toHaveText('1 registrations');
  await expect(page.getByRole('row', { name: /Shyam Patidar/ })).toBeVisible();
  await village.selectOption('-');
  await page.getByRole('combobox', { name: 'Status', exact: true }).selectOption('');
  await expect(status).toHaveText('1 registrations');
  await expect(page.getByRole('row', { name: /Sita Choudhary/ })).toBeVisible();
  // The export follows the filters.
  await village.selectOption({ label: 'Kasrawad (1)' });
  await page.getByRole('button', { name: /Export/ }).click();
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('menuitem', { name: /CSV/ }).click()]);
  const csv = Buffer.concat(await (await download.createReadStream()).toArray()).toString('utf8');
  expect(csv).toContain('Mohan Mukati');
  expect(csv).toContain('NPSI-APP-2026-000103');
  expect(csv).not.toContain('NPSI-APP-2026-000101');
});
