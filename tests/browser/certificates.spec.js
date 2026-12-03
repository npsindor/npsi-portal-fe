import { expect, test } from '@playwright/test';
import { ADMIN, MEMBER, mockApi } from './mock-api.js';

// Admin → Registration Certificates: list of approved members, view / PDF / JPG, email again, WhatsApp share, settings.
const lang = (page, code) => page.addInitScript((value) => localStorage.setItem('pss_lang', value), code);
// A tiny valid one-page PDF (landscape), enough for pdf.js to render.
const tinyPdf = () => {
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 842 595] /Contents 4 0 R >>',
    '<< /Length 44 >>\nstream\n0.2 0.3 0.6 rg 40 40 760 515 re f\nendstream',
  ];
  let body = '%PDF-1.4\n';
  const offsets = [];
  objects.forEach((obj, i) => { offsets.push(body.length); body += `${i + 1} 0 obj\n${obj}\nendobj\n`; });
  const xref = body.length;
  body += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}`;
  body += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return Buffer.from(body, 'latin1');
};
const ROWS = [
  { kind: 'FAMILY', number: 'NPSI-FAM-000025', name: 'Subhash Patidar', date: '2026-11-29T06:00:00.000Z', email: 'subhash@example.com', mobile: '9876500001', village: 'Borawan', emailedAt: '2026-11-29T06:10:00.000Z', emailedTo: 'subhash@example.com', emailStatus: 'SENT', emailDetail: null, whatsappAt: null },
  { kind: 'STUDENT', number: 'NPSI-STU-000007', name: 'Neha Patidar', date: '2026-11-20T06:00:00.000Z', email: null, mobile: '9876500002', village: null, emailedAt: null, emailedTo: null, emailStatus: 'SKIPPED', emailDetail: 'No email address for this member.', whatsappAt: null },
];
const SETTINGS = {
  autoEmail: true, certifyLine: 'यह प्रमाणित किया जाता है कि श्री / श्रीमती', bodyLine1: 'Line one', bodyLine2: 'Line two', signatoryTitle: 'संयोजक', signatoryName: '',
  defaults: { certifyLine: 'Default first', bodyLine1: 'Default one', bodyLine2: 'Default two', signatoryTitle: 'संयोजक', signatoryName: '' },
  emailConfigured: true, whatsappConfigured: false, whatsappSender: '+91 91798 56878',
};
const routes = async (page, extra = {}) => {
  const calls = await mockApi(page, { 'GET /auth/me': ADMIN, 'GET /certificates': ROWS, 'GET /certificates/settings': SETTINGS, ...extra });
  await page.route('**/api/v1/certificates/*/*/pdf', (route) => route.fulfill({ status: 200, contentType: 'application/pdf', body: tinyPdf() }));
  await page.route('**/api/v1/certificates/previews', (route) => { calls.push({ key: 'POST /certificates/previews', body: JSON.parse(route.request().postData()) }); return route.fulfill({ status: 200, contentType: 'application/pdf', body: tinyPdf() }); });
  return calls;
};

test('super admin: approved members with email status; view, PDF and JPG downloads, email again', async ({ page }) => {
  await lang(page, 'en');
  await page.setViewportSize({ width: 1440, height: 900 });
  const calls = await routes(page, { 'POST /certificates/FAMILY/NPSI-FAM-000025/emails': { sent: true, to: 'subhash@example.com', detail: null } });
  await page.goto('/admin');
  await page.getByRole('link', { name: 'Registration Certificates' }).first().click();
  await expect(page).toHaveURL(/\/admin\/certificates$/);
  await expect(page.getByRole('status')).toHaveText('2 members');
  const table = page.getByRole('table', { name: 'Registration Certificates' });
  await expect(table.getByRole('row', { name: /Subhash Patidar/ })).toContainText('Emailed to subhash@example.com');
  await expect(table.getByRole('row', { name: /Neha Patidar/ })).toContainText('No email address for this member.');
  await expect(table.getByRole('button', { name: 'Email — Neha Patidar' })).toBeDisabled();
  // View: the PDF drawn in the page.
  await table.getByRole('button', { name: 'View — Subhash Patidar' }).click();
  const dialog = page.getByRole('dialog', { name: 'Subhash Patidar · NPSI-FAM-000025' });
  await expect(dialog.locator('canvas')).toHaveCount(1);
  await dialog.getByRole('button', { name: 'Close' }).click();
  // Downloads.
  const [pdf] = await Promise.all([page.waitForEvent('download'), table.getByRole('button', { name: 'PDF — Subhash Patidar' }).click()]);
  expect(pdf.suggestedFilename()).toBe('NPSI-Registration-Certificate-NPSI-FAM-000025.pdf');
  const [jpg] = await Promise.all([page.waitForEvent('download'), table.getByRole('button', { name: 'JPG — Subhash Patidar' }).click()]);
  expect(jpg.suggestedFilename()).toBe('NPSI-Registration-Certificate-NPSI-FAM-000025.jpg');
  const bytes = Buffer.concat(await (await jpg.createReadStream()).toArray());
  expect(bytes.subarray(0, 3).toString('hex')).toBe('ffd8ff');
  // Email again.
  await table.getByRole('button', { name: 'Email — Subhash Patidar' }).click();
  await expect(page.getByText('Certificate emailed to subhash@example.com').first()).toBeVisible();
  expect(calls.some((c) => c.key === 'POST /certificates/FAMILY/NPSI-FAM-000025/emails')).toBe(true);
});

test('WhatsApp without the API: the JPG is downloaded and WhatsApp opens with the message; the share is recorded', async ({ page, context }) => {
  await lang(page, 'en');
  await page.setViewportSize({ width: 1440, height: 900 });
  const calls = await routes(page, { 'POST /certificates/STUDENT/NPSI-STU-000007/whatsapp': { sent: true, detail: null } });
  await page.addInitScript(() => { navigator.canShare = () => false; });
  await context.route('https://api.whatsapp.com/**', (route) => route.fulfill({ status: 200, contentType: 'text/html', body: '<html>WhatsApp</html>' }));
  await page.goto('/admin/certificates');
  await expect(page.getByTestId('certificate-channels')).toContainText('WhatsApp API is not set up');
  await expect(page.getByTestId('certificate-channels')).toContainText("Send it from the Sangathan's WhatsApp +91 91798 56878");
  const table = page.getByRole('table', { name: 'Registration Certificates' });
  const popup = context.waitForEvent('page');
  const [download] = await Promise.all([page.waitForEvent('download'), table.getByRole('button', { name: 'WhatsApp — Neha Patidar' }).click()]);
  expect(download.suggestedFilename()).toBe('NPSI-Registration-Certificate-NPSI-STU-000007.jpg');
  const wa = await popup;
  const url = new URL(wa.url());
  expect(url.hostname).toBe('api.whatsapp.com');
  expect(url.searchParams.get('phone')).toBe('919876500002');
  expect(url.searchParams.get('text')).toMatch(/^🎉 नमस्ते Neha Patidar जी, .*NPSI-STU-000007/);
  await expect.poll(() => calls.find((c) => c.key === 'POST /certificates/STUDENT/NPSI-STU-000007/whatsapp')?.body).toEqual({ manual: true });
});

test('settings: edit the texts, preview with a sample name, save; built-in text restores', async ({ page }) => {
  await lang(page, 'en');
  const calls = await routes(page, { 'PUT /certificates/settings': { ...SETTINGS, signatoryName: 'Ramesh Patidar', autoEmail: false } });
  await page.goto('/admin/certificates');
  await page.getByRole('button', { name: 'Certificate settings' }).click();
  const box = page.getByRole('region', { name: 'Certificate settings' });
  await box.getByLabel('Signatory name (optional)').fill('Ramesh Patidar');
  await box.getByLabel('Email the certificate to every newly approved member').uncheck();
  await box.getByLabel('Sample name').fill('Neha Patidar');
  await box.getByRole('button', { name: 'Preview' }).click();
  await expect(page.getByRole('dialog', { name: 'Preview' }).locator('canvas')).toHaveCount(1);
  expect(calls.find((c) => c.key === 'POST /certificates/previews').body).toMatchObject({ name: 'Neha Patidar', signatoryName: 'Ramesh Patidar' });
  await page.getByRole('dialog', { name: 'Preview' }).getByRole('button', { name: 'Close' }).click();
  await box.getByRole('button', { name: 'Save' }).click();
  await expect.poll(() => calls.find((c) => c.key === 'PUT /certificates/settings')?.body).toMatchObject({ signatoryName: 'Ramesh Patidar', autoEmail: false });
  await box.getByRole('button', { name: 'Built-in text' }).click();
  await expect(box.getByLabel('First line')).toHaveValue('Default first');
});

test('Hindi labels, and a sub-admin cannot open the page', async ({ page }) => {
  await lang(page, 'hi');
  await routes(page);
  await page.goto('/admin/certificates');
  await expect(page.getByRole('heading', { name: /पंजीकरण प्रमाणपत्र/ })).toBeVisible();
  await expect(page.getByRole('status')).toHaveText('2 सदस्य');
  await mockApi(page, { 'GET /auth/me': { ...MEMBER, adminAccess: { areas: ['FAMILIES'], allVillages: true } } });
  await page.goto('/admin/certificates');
  await expect(page).not.toHaveURL(/\/admin\/certificates$/);
});
