import { expect, test } from '@playwright/test';
import { MEMBER, mockApi, NOT_LOGGED_IN } from './mock-api.js';

// My Family → Add / Edit Member: a photo for each member (upload, preview, change, remove), shown on the member's
// card, and the same photo on the home page birthday wishes.
const lang = (page, code) => page.addInitScript((value) => localStorage.setItem('pss_lang', value), code);
const svg = (color) => `data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40"><rect width="40" height="40" fill="${color}"/></svg>`;
const PHOTO = svg('orange');
const NEW_PHOTO = svg('teal');
const PNG = { name: 'neha.png', mimeType: 'image/png', buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/l9kAAAAASUVORK5CYII=', 'base64') };
const FAMILY = { id: 'f1', familyId: 'NPSI-FAM-000001', familyName: 'Patidar', headName: 'Subhash Patidar', memberCount: 2, status: 'ACTIVE', registrationDate: '2026-01-02T00:00:00.000Z' };
const member = (fields) => ({ familyId: FAMILY.familyId, gender: 'Male', status: 'ACTIVE', photoUrl: null, ...fields });
const MEMBERS = [
  member({ id: 'm1', name: 'Subhash Patidar', relationship: 'Head', dob: '1985-03-08' }),
  member({ id: 'm2', name: 'Neha Patidar', relationship: 'Daughter', gender: 'Female', dob: '2004-05-06', photoUrl: PHOTO }),
];
const card = (page, name) => page.locator('.premium-card').filter({ has: page.getByText(name, { exact: true }) });
const dialog = (page) => page.locator('.fixed.inset-0').filter({ has: page.locator('#member-photo') });

test('add member: upload a photo, see it, and it is saved with the member', async ({ page }) => {
  await lang(page, 'en');
  const calls = await mockApi(page, {
    'GET /auth/me': MEMBER,
    'GET /me/family': { family: FAMILY, members: MEMBERS },
    'POST /uploads': { status: 201, body: { fileUrl: PHOTO } },
    'POST /family-members': { status: 201, body: member({ id: 'm9', name: 'Abhi Patidar', relationship: 'Son', photoUrl: PHOTO }) },
  });
  await page.goto('/portal/family');
  // A member with a photo shows it on the card; one without keeps the icon.
  await expect(card(page, 'Neha Patidar').getByRole('img', { name: 'Photo of Neha Patidar' })).toBeVisible();
  await expect(card(page, 'Subhash Patidar').getByRole('img', { name: 'Photo of Subhash Patidar' })).toHaveCount(0);

  await page.getByRole('button', { name: 'Add Member' }).first().click();
  const form = dialog(page);
  await expect(form.getByText('This photo is shown on the home page on their birthday')).toBeVisible();
  await expect(form.getByTestId('member-photo-preview')).toHaveCount(0);
  await form.locator('#member-photo').setInputFiles(PNG);
  await expect.poll(() => calls.filter((c) => c.key === 'POST /uploads').length).toBe(1);
  await expect(form.getByTestId('member-photo-preview')).toHaveAttribute('src', PHOTO);
  await expect(form.getByRole('button', { name: 'Change photo' })).toBeVisible();
  await page.getByPlaceholder('Full name').fill('Abhi Patidar');
  await page.locator('#member-relationship').selectOption('Son');
  await page.locator('.sticky.bottom-0').getByRole('button', { name: 'Add Member' }).click();
  await expect.poll(() => calls.find((c) => c.key === 'POST /family-members')?.body).toMatchObject({ name: 'Abhi Patidar', photoUrl: PHOTO });
});

test('edit member: the current photo loads, can be changed or removed', async ({ page }) => {
  await lang(page, 'en');
  const calls = await mockApi(page, {
    'GET /auth/me': MEMBER,
    'GET /me/family': { family: FAMILY, members: MEMBERS },
    'POST /uploads': { status: 201, body: { fileUrl: NEW_PHOTO } },
    'PATCH /family-members/m2': { status: 200, body: member({ id: 'm2', name: 'Neha Patidar', relationship: 'Daughter' }) },
  });
  await page.goto('/portal/family');
  await card(page, 'Neha Patidar').getByRole('button', { name: 'Edit' }).click();
  const form = dialog(page);
  await expect(form.getByTestId('member-photo-preview')).toHaveAttribute('src', PHOTO);
  // Change it.
  await form.locator('#member-photo').setInputFiles(PNG);
  await expect(form.getByTestId('member-photo-preview')).toHaveAttribute('src', NEW_PHOTO);
  // Then remove it: saved as "" (the server clears it).
  await form.getByRole('button', { name: 'Remove photo' }).click();
  await expect(form.getByTestId('member-photo-preview')).toHaveCount(0);
  await expect(form.getByRole('button', { name: 'Upload photo' })).toBeVisible();
  await page.locator('.sticky.bottom-0').getByRole('button', { name: 'Update Member' }).click();
  await expect.poll(() => calls.find((c) => c.key === 'PATCH /family-members/m2')?.body).toMatchObject({ photoUrl: '' });
});

test('editing without touching the photo sends the same photo back', async ({ page }) => {
  await lang(page, 'en');
  const calls = await mockApi(page, {
    'GET /auth/me': MEMBER,
    'GET /me/family': { family: FAMILY, members: MEMBERS },
    'PATCH /family-members/m2': { status: 200, body: member({ id: 'm2', name: 'Neha P', relationship: 'Daughter', photoUrl: PHOTO }) },
  });
  await page.goto('/portal/family');
  await card(page, 'Neha Patidar').getByRole('button', { name: 'Edit' }).click();
  await page.getByPlaceholder('Full name').fill('Neha P');
  await page.locator('.sticky.bottom-0').getByRole('button', { name: 'Update Member' }).click();
  await expect.poll(() => calls.find((c) => c.key === 'PATCH /family-members/m2')?.body).toMatchObject({ name: 'Neha P', photoUrl: PHOTO });
});

test('a failed upload says why (Hindi) and keeps the form usable', async ({ page }) => {
  await lang(page, 'hi');
  await mockApi(page, {
    'GET /auth/me': MEMBER,
    'GET /me/family': { family: FAMILY, members: MEMBERS },
    'POST /uploads': { status: 400, body: { error: 'The photo must be an image uploaded to the portal.' } },
  });
  await page.goto('/portal/family');
  await page.getByRole('button', { name: 'सदस्य जोड़ें' }).first().click();
  const form = dialog(page);
  await expect(form.getByText('यही फ़ोटो उनके जन्मदिन पर होम पेज पर दिखेगी', { exact: false })).toBeVisible();
  await form.locator('#member-photo').setInputFiles(PNG);
  await expect(page.getByText('फ़ोटो अपलोड नहीं हो सकी').first()).toBeVisible();
  await expect(form.getByRole('button', { name: 'फ़ोटो अपलोड करें' })).toBeEnabled();
});

test('home page: the member photo is the one on their birthday wishes', async ({ page }) => {
  await lang(page, 'en');
  await mockApi(page, {
    'GET /auth/me': NOT_LOGGED_IN,
    'GET /home-members/family-heads': [],
    'GET /home-members/birthdays': [{ id: 'm2', name: 'Neha Patidar', place: 'Borawan', photoUrl: PHOTO }],
  });
  await page.goto('/');
  await expect(page.getByRole('img', { name: 'Neha Patidar' }).first()).toHaveAttribute('src', PHOTO);
});
