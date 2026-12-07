import { expect, test } from '@playwright/test';
import { MEMBER, mockApi } from './mock-api.js';

// Owner, 2026-12-06: the village list shows each village once under its correct name, alphabetically in the language
// shown; Work / occupation offers Farmer and Housewife (for a Father / Mother too), alphabetically.
const lang = (page, code) => page.addInitScript((value) => localStorage.setItem('pss_lang', value), code);
const FAMILY = { id: 'f1', familyId: 'NPSI-FAM-000001', familyName: 'Patidar', headName: 'Subhash Patidar', memberCount: 1, status: 'ACTIVE', registrationDate: '2026-01-02T00:00:00.000Z' };
const HEAD = { id: 'm1', familyId: FAMILY.familyId, name: 'Subhash Patidar', relationship: 'Head', gender: 'Male', status: 'ACTIVE', dob: '1985-03-08' };

const openAddMember = async (page) => {
  await mockApi(page, { 'GET /auth/me': MEMBER, 'GET /me/family': { family: FAMILY, members: [HEAD] } });
  await page.goto('/portal/family');
  await page.getByRole('button', { name: /Add Member|सदस्य जोड़ें/ }).first().click();
};

test('My Family → Add Member: Work / occupation has Farmer and Housewife, alphabetically; a Father can be a Farmer', async ({ page }) => {
  await lang(page, 'en');
  await openAddMember(page);
  const occupation = page.locator('#member-occupation');
  const labels = (await occupation.locator('option').allTextContents()).slice(1);
  expect(labels).toEqual(['Business', 'Doctor', 'Farmer', 'Government Job', 'Housewife', 'Private Job', 'Retired', 'Shopkeeper', 'Student']);
  await page.locator('#member-relationship').selectOption('Father');
  await occupation.selectOption('Farmer');
  await expect(occupation).toHaveValue('Farmer');
  await page.locator('#member-relationship').selectOption('Mother');
  await occupation.selectOption('Housewife');
  await expect(occupation).toHaveValue('Housewife');
});

test('in Hindi: किसान and गृहिणी are offered; the village list is in Hindi alphabetical order with the correct names', async ({ page }) => {
  await lang(page, 'hi');
  await openAddMember(page);
  const labels = (await page.locator('#member-occupation').locator('option').allTextContents()).slice(1);
  expect(labels).toContain('किसान');
  expect(labels).toContain('गृहिणी');

  await mockApi(page, { 'GET /auth/me': MEMBER, 'GET /me/registrations': { registrations: [], completion: { percent: 50, missing: [] } } });
  await page.goto('/portal/registration');
  await page.locator('#reg-first').fill('Kavita');
  await page.locator('#reg-last').fill('Patidar');
  await page.locator('#reg-gender').selectOption('Female');
  await page.locator('#reg-dob').fill('1990-05-06');
  await page.locator('#reg-marital').selectOption('UNMARRIED');
  await page.locator('#reg-blood').selectOption('O+');
  await page.getByRole('button', { name: /आगे/ }).first().click();
  await page.locator('#reg-village').click();
  const names = (await page.getByRole('listbox').last().getByRole('option').allTextContents()).map((text) => text.trim());
  expect(names.length).toBe(63);
  expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b, 'hi', { sensitivity: 'base' })));
  for (const name of ['घेगावा', 'बगवा', 'गवसन']) expect(names, name).toContain(name);
  for (const name of ['घेगांव', 'गांवसन']) expect(names, name).not.toContain(name);
});
