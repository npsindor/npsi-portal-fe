import { expect, test } from '@playwright/test';
import { ADMIN, MEMBER, mockApi } from './mock-api.js';

// Admin: every member of every family with all the details the family entered (members added by the head too).
// Admin → Family Members (super admin only) and the member details in Admin → Families.
const lang = (page, code) => page.addInitScript((value) => localStorage.setItem('pss_lang', value), code);
const PHOTO = 'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"/>';
const FAMILIES = [
  { id: 'f1', familyId: 'NPSI-FAM-000001', familyName: 'Patidar', headName: 'Subhash Patidar', village: 'Borawan', status: 'ACTIVE', memberCount: 3, registrationDate: '2026-01-02T00:00:00.000Z' },
  { id: 'f2', familyId: 'NPSI-FAM-000002', familyName: 'Mukati', headName: 'Ramesh Mukati', nativePlace: 'Kasrawad', status: 'ACTIVE', memberCount: 1, registrationDate: '2026-02-03T00:00:00.000Z' },
];
const member = (fields) => ({
  gender: null, dob: null, mobile: null, email: null, education: null, occupation: null, schoolCollege: null, companyName: null, maritalStatus: null,
  address: null, photoUrl: null, status: 'ACTIVE', linkedStudentId: null, createdAt: '2026-11-20T10:00:00.000Z', updatedAt: '2026-11-21T10:00:00.000Z', ...fields,
});
const MEMBERS = [
  member({ id: 'm1', familyId: 'NPSI-FAM-000001', membershipId: 'NPSI-MEB-00000101', name: 'Subhash Patidar', relationship: 'Head', gender: 'Male', dob: '1985-03-08', maritalStatus: 'MARRIED', mobile: '9876500001', email: 'subhash@example.com' }),
  member({
    id: 'm2', familyId: 'NPSI-FAM-000001', membershipId: 'NPSI-MEB-00000102', name: 'Neha Patidar', relationship: 'Daughter', gender: 'Female', dob: '2001-05-06',
    maritalStatus: 'SINGLE', education: 'Graduate', occupation: 'Private Job', schoolCollege: 'DAVV Indore', companyName: 'Infosys', address: '12 MG Road, Indore',
    mobile: '9876500002', photoUrl: PHOTO, createdAt: '2026-11-25T10:00:00.000Z',
  }),
  member({ id: 'm3', familyId: 'NPSI-FAM-000001', membershipId: 'NPSI-MEB-00000103', name: 'Aarav Patidar', relationship: 'Son', gender: 'Male', status: 'PENDING' }),
  member({ id: 'm4', familyId: 'NPSI-FAM-000002', membershipId: 'NPSI-MEB-00000201', name: 'Ramesh Mukati', relationship: 'Head', gender: 'Male', maritalStatus: 'UNMARRIED' }),
];
const routes = { 'GET /auth/me': ADMIN, 'GET /family-members': MEMBERS, 'GET /families': FAMILIES };

test('super admin: the menu has Family Members; every member of every family with family, contact and marital status', async ({ page }) => {
  await lang(page, 'en');
  await page.setViewportSize({ width: 1440, height: 900 });
  await mockApi(page, routes);
  await page.goto('/admin');
  await page.getByRole('link', { name: 'Family Members (all)' }).first().click();
  await expect(page).toHaveURL(/\/admin\/family-members$/);
  await expect(page.getByRole('status')).toHaveText('4 members');
  const table = page.getByRole('table', { name: 'Family Members' });
  const neha = table.getByRole('row', { name: /Neha Patidar/ });
  await expect(neha).toContainText('NPSI-MEB-00000102');
  await expect(neha).toContainText('NPSI-FAM-000001 · Borawan');
  await expect(neha).toContainText('Daughter · Female');
  await expect(neha).toContainText('9876500002');
  await expect(neha).toContainText('Single');
  await expect(table.getByRole('row', { name: /Ramesh Mukati/ })).toContainText('Kasrawad');

  // Details: everything the family entered, plus the family.
  await neha.getByRole('button', { name: 'View' }).click();
  const dialog = page.getByRole('dialog', { name: 'Member details' });
  for (const text of ['DAVV Indore', 'Infosys', '12 MG Road, Indore', 'Graduate', 'Private Job', 'Single', 'NPSI-FAM-000001', 'Family head: Subhash Patidar'])
    await expect(dialog).toContainText(text);
  await expect(dialog.getByRole('img', { name: 'Neha Patidar' })).toHaveAttribute('src', PHOTO);
  await expect(dialog.getByRole('link', { name: /Open in Families/ })).toHaveAttribute('href', '/admin/families?q=NPSI-FAM-000001');
  await dialog.getByRole('button', { name: 'Close' }).click();

  // Filters and search.
  await page.getByRole('combobox', { name: 'Status', exact: true }).selectOption('PENDING');
  await expect(page.getByRole('status')).toHaveText('1 members');
  await expect(table).toContainText('Aarav Patidar');
  await page.getByRole('combobox', { name: 'Status', exact: true }).selectOption('');
  await page.getByRole('combobox', { name: 'Marital status' }).selectOption('SINGLE');
  await expect(page.getByRole('status')).toHaveText('1 members');
  await page.getByRole('combobox', { name: 'Marital status' }).selectOption('');
  await page.getByPlaceholder(/Search name, member/).fill('mukati');
  await expect(page.getByRole('status')).toHaveText('1 members');
});

test('the export has every member field', async ({ page }) => {
  await lang(page, 'en');
  await mockApi(page, routes);
  await page.goto('/admin/family-members');
  await expect(page.getByRole('status')).toHaveText('4 members');
  await page.getByRole('button', { name: /Export/ }).click();
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('menuitem', { name: /CSV/ }).click()]);
  const csv = Buffer.concat(await (await download.createReadStream()).toArray()).toString('utf8');
  for (const header of ['Member ID', 'Family ID', 'Family head', 'Village', 'Date of birth', 'Marital status', 'Education', 'School / College', 'Company', 'Address', 'Added on'])
    expect(csv).toContain(header);
  for (const value of ['DAVV Indore', 'Infosys', 'NPSI-MEB-00000201', 'Single']) expect(csv).toContain(value);
});

test('a sub-admin has no Family Members page (menu or address)', async ({ page }) => {
  await lang(page, 'en');
  const staff = { ...MEMBER, adminAccess: { areas: ['FAMILIES'], allVillages: true } };
  await mockApi(page, { ...routes, 'GET /auth/me': staff });
  await page.goto('/admin/families');
  await expect(page.getByRole('link', { name: 'Family Members (all)' })).toHaveCount(0);
  await page.goto('/admin/family-members');
  await expect(page).not.toHaveURL(/\/admin\/family-members$/);
});

test("Admin → Families: a family's members show everything the family entered (Hindi)", async ({ page }) => {
  await lang(page, 'hi');
  await page.setViewportSize({ width: 1440, height: 900 });
  await mockApi(page, { 'GET /auth/me': ADMIN, 'GET /families': FAMILIES, 'GET /family-members': MEMBERS.filter((m) => m.familyId === 'NPSI-FAM-000001') });
  await page.goto('/admin/families');
  await page.getByRole('row', { name: /NPSI-FAM-000001/ }).getByRole('button').first().click();
  const neha = page.getByTestId('member-details-m2');
  for (const text of ['DAVV Indore', 'Infosys', '12 MG Road, Indore', 'सिंगल (एकल)', 'स्कूल / कॉलेज', 'जन्म तिथि']) await expect(neha).toContainText(text);
  // A missing field is shown as "—", and pending members can still be approved here.
  await expect(page.getByTestId('member-details-m3')).toContainText('—');
  await expect(page.getByRole('button', { name: 'स्वीकृत करें' })).toBeVisible();
});
