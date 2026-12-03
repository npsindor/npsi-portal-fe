import { API } from './endpoints';
import { API_BASE_URL } from './apiBaseUrl';
import { apiFetch } from '@/api/base44Client';

// Admin → Registration Certificates (super admin): list, settings, PDF, email, WhatsApp.
const call = async (path, { method = 'GET', body, as = 'json' } = {}) => {
  const response = await apiFetch(`${API_BASE_URL}${API.certificates}${path}`, {
    method,
    credentials: 'include',
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw Object.assign(new Error(data.error || `HTTP ${response.status}`), { status: response.status });
  }
  return as === 'blob' ? response.blob() : response.json();
};
const one = (row) => `/${encodeURIComponent(row.kind)}/${encodeURIComponent(row.number)}`;

export const certificatesApi = {
  list: () => call(''),
  settings: () => call('/settings'),
  save: (settings) => call('/settings', { method: 'PUT', body: settings }),
  preview: (texts) => call('/previews', { method: 'POST', body: texts, as: 'blob' }),
  pdf: (row) => call(`${one(row)}/pdf`, { as: 'blob' }),
  email: (row) => call(`${one(row)}/emails`, { method: 'POST' }),
  whatsapp: (row, manual = false) => call(`${one(row)}/whatsapp`, { method: 'POST', body: { manual } }),
};

export const certificateFilename = (row, ext) => `NPSI-Registration-Certificate-${row.number}.${ext}`;

// The certificate PDF as a JPG (first page, about 1700 px wide), drawn in the browser with pdf.js.
export async function pdfToJpg(pdfBlob, width = 1700) {
  const [pdfjs, worker] = await Promise.all([import('pdfjs-dist'), import('pdfjs-dist/build/pdf.worker.min.mjs?url')]);
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
  const task = pdfjs.getDocument({ data: new Uint8Array(await pdfBlob.arrayBuffer()) });
  try {
    const pdf = await task.promise;
    const page = await pdf.getPage(1);
    const viewport = page.getViewport({ scale: width / page.getViewport({ scale: 1 }).width });
    const canvas = document.createElement('canvas');
    canvas.width = Math.floor(viewport.width);
    canvas.height = Math.floor(viewport.height);
    const context = canvas.getContext('2d');
    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvasContext: context, viewport }).promise;
    return await new Promise((resolve, reject) => canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('JPG'))), 'image/jpeg', 0.92));
  } finally {
    task.destroy?.();
  }
}
