import { API } from './endpoints';
import { API_BASE_URL } from './apiBaseUrl';
import { apiFetch } from '@/api/base44Client';

// Admin → Birthday Greetings (super admin): the texts, preview, a test email, the day's status, send now.
const call = async (path, { method = 'GET', body } = {}) => {
  const response = await apiFetch(`${API_BASE_URL}${API.birthdayGreetings}${path}`, {
    method,
    credentials: 'include',
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw Object.assign(new Error(data.error || `HTTP ${response.status}`), { status: response.status });
  return data;
};

export const birthdayGreetingsApi = {
  settings: () => call('/settings'),
  save: (settings) => call('/settings', { method: 'PUT', body: settings }),
  preview: (texts) => call('/previews', { method: 'POST', body: texts }),
  test: (texts) => call('/tests', { method: 'POST', body: texts }),
  day: (date) => call(date ? `?date=${encodeURIComponent(date)}` : ''),
  run: () => call('/runs', { method: 'POST' }),
};
