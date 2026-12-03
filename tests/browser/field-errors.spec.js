import { expect, test } from '@playwright/test';
import { MEMBER, mockApi } from './mock-api.js';

// Form validation shows each problem under its own field (red border, message), moves the cursor to the first one,
// and the message goes once that field is fixed: Registration and My Family → Add Member.
const lang = (page, code) => page.addInitScript((value) => localStorage.setItem('pss_lang', value), code);
const FAMILY = { id: 'f1', familyId: 'NPSI-FAM-000001', familyName: 'Patidar', headName: 'Subhash Patidar', memberCount: 1, status: 'ACTIVE', registrationDate: '2026-01-02T00:00:00.000Z' };
const HEAD = { id: 'm1', familyId: FAMILY.familyId, name: 'Subhash Patidar', relationship: 'Head', gender: 'Male', status: 'ACTIVE', dob: '1985-03-08' };

test('registration: every empty field of the step gets its own message; the first is focused; fixing clears it', async ({ page }) => {
  await lang(page, 'en');
  await mockApi(page, { 'GET /auth/me': MEMBER, 'GET /me/registrations': { registrations: [], completion: { percent: 50, missing: [] } } });
  await page.goto('/portal/registration');
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  for (const [id, text] of [
    ['reg-first', 'Enter your first name.'],
    ['reg-last', 'Enter your last name (surname).'],
    ['reg-gender', 'Choose your gender.'],
    ['reg-dob', 'Enter your date of birth.'],
    ['reg-marital', 'Choose your marital status.'],
    ['reg-blood', 'Choose your blood group.'],
  ]) {
    await expect(page.locator(`#${id}-error`), id).toContainText(text);
    await expect(page.locator(`#${id}`), id).toHaveAttribute('aria-invalid', 'true');
  }
  await expect(page.locator('#reg-first')).toBeFocused();
  // The red border comes from the field's wrapper.
  // (after the field's short colour transition)
  await expect.poll(() => page.locator('#reg-first').evaluate((el) => getComputedStyle(el).borderColor)).toBe('rgb(197, 32, 32)');
  await page.locator('#reg-first').fill('Kavita');
  await expect(page.locator('#reg-first-error')).toHaveCount(0);
  await expect(page.locator('#reg-last-error')).toBeVisible();
  // Step 2: address fields.
  await page.locator('#reg-last').fill('Choudhary');
  await page.locator('#reg-gender').selectOption('Female');
  await page.locator('#reg-dob').fill('1992-05-06');
  await page.locator('#reg-marital').selectOption('SINGLE');
  await page.locator('#reg-blood').selectOption('O+');
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  for (const id of ['reg-area', 'reg-address', 'reg-pincode', 'reg-village']) await expect(page.locator(`#${id}-error`), id).toBeVisible();
});

test('registration in Hindi: the messages are in Hindi', async ({ page }) => {
  await lang(page, 'hi');
  await mockApi(page, { 'GET /auth/me': MEMBER, 'GET /me/registrations': { registrations: [], completion: { percent: 50, missing: [] } } });
  await page.goto('/portal/registration');
  await page.locator('#reg-first').waitFor();
  await page.getByRole('button', { name: /आगे/ }).click();
  await expect(page.locator('#reg-first-error')).toContainText('अपना पहला नाम लिखें।');
  await expect(page.locator('#reg-blood-error')).toContainText('अपना ब्लड ग्रुप चुनें।');
});

test('My Family → Add Member: name, relationship, mobile and email messages under their fields; nothing is sent', async ({ page }) => {
  await lang(page, 'en');
  const calls = await mockApi(page, { 'GET /auth/me': MEMBER, 'GET /me/family': { family: FAMILY, members: [HEAD] } });
  await page.goto('/portal/family');
  await page.getByRole('button', { name: 'Add Member' }).first().click();
  await page.locator('#member-mobile').fill('98765');
  await page.locator('#member-email').fill('not-an-email');
  await page.locator('.sticky.bottom-0').getByRole('button', { name: 'Add Member' }).click();
  await expect(page.locator('#member-name-error')).toContainText("Enter the member's full name.");
  await expect(page.locator('#member-relationship-error')).toContainText('Choose the relationship.');
  await expect(page.locator('#member-mobile-error')).toContainText('Mobile number must be 10 digits.');
  await expect(page.locator('#member-email-error')).toContainText('Enter a valid email address');
  await expect(page.locator('#member-name')).toBeFocused();
  expect(calls.some((c) => c.key === 'POST /family-members')).toBe(false);
  // A duplicate name is shown under the name.
  await page.locator('#member-name').fill('Subhash Patidar');
  await expect(page.locator('#member-name-error')).toHaveCount(0);
  await page.locator('.sticky.bottom-0').getByRole('button', { name: 'Add Member' }).click();
  await expect(page.locator('#member-name-error')).toContainText('A member with this name already exists');
});
