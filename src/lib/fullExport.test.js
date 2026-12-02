import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fieldLabel, fullExport } from './fullExport.js';

test('the page columns come first, then every other field; nested member lists in numbered, grouped columns', () => {
  const rows = [
    {
      applicationId: 'APP-1', familyHeadName: 'Ram', mobile: '9876500001', village: 'Borawan', passwordHash: 'x', clientRequestId: 'y',
      submittedDate: '2026-12-02T05:00:00.000Z', showOnHome: true,
      membersData: JSON.stringify([{ name: 'Sita', relationship: 'Spouse', dob: '1990-01-01' }]),
    },
    { applicationId: 'APP-2', familyHeadName: 'Mohan', mobile: '9876500002', membersData: [{ name: 'A' }, { name: 'B', mobile: '9000000002' }], tags: ['x', 'y'] },
  ];
  const { columns, rows: out } = fullExport([{ key: 'applicationId', label: 'Application ID' }, { key: 'familyHeadName', label: 'Family head' }], rows);
  const labels = columns.map((c) => c.label);
  assert.deepEqual(labels.slice(0, 2), ['Application ID', 'Family head']);
  for (const label of ['Mobile', 'Village', 'Submitted on', 'Shown on home page', 'Member 1 · Name', 'Member 1 · Relationship', 'Member 1 · Date of birth', 'Member 2 · Name', 'Member 2 · Mobile', 'Tags'])
    assert.ok(labels.includes(label), label);
  assert.ok(!labels.some((l) => /password|client request/i.test(l)), 'internal fields left out');
  // All of Member 1 before Member 2.
  assert.ok(labels.indexOf('Member 1 · Date of birth') < labels.indexOf('Member 2 · Name'));
  const value = (row, label) => row[columns.find((c) => c.label === label).key];
  assert.equal(value(out[0], 'Member 1 · Name'), 'Sita');
  assert.equal(value(out[1], 'Member 2 · Mobile'), '9000000002');
  assert.equal(value(out[0], 'Shown on home page'), 'Yes');
  assert.equal(value(out[1], 'Tags'), 'x; y');
  assert.match(value(out[0], 'Submitted on'), /02 Dec 2026/);
});

test('Hindi headings and readable fallbacks', () => {
  assert.equal(fieldLabel('dob', 'hi'), 'जन्म तिथि');
  assert.equal(fieldLabel('preferredTime'), 'Preferred Time');
  const { columns } = fullExport([], [{ maritalStatus: 'SINGLE', active: false }], 'hi');
  assert.deepEqual(columns.map((c) => c.label), ['वैवाहिक स्थिति', 'Active']);
});
