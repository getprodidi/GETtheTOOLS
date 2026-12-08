// Pure-JS bulk certificate cohort parser and style templates.

export const SAMPLE_COHORT = `Raka Pratama, Top Speaker, CERT-2026-001
Dina Kusuma, Workshop Graduate, CERT-2026-002
Bima Santoso, Workshop Graduate, CERT-2026-003
Larasati Putri, Mentor, CERT-2026-004`;

export const CERT_SIZES = {
  'a4-land': { label: 'A4 Landscape (297 x 210 mm)', width: 1754, height: 1240, pdfW: 841.89, pdfH: 595.28 },
  'a4-port': { label: 'A4 Portrait (210 x 297 mm)', width: 1240, height: 1754, pdfW: 595.28, pdfH: 841.89 },
  'badge': { label: 'Event Badge (90 x 130 mm)', width: 900, height: 1300, pdfW: 255.12, pdfH: 368.5 },
};

export const CERT_THEMES = {
  obsidian: {
    name: 'Obsidian Chrome',
    bg: '#0c0c10',
    panel: '#14141a',
    ink: '#f4f4f6',
    muted: '#a1a1b0',
    accent: '#e2e4ec',
    border: '#3e3e4a',
  },
  paper: {
    name: 'Classic Ivory',
    bg: '#faf8f2',
    panel: '#ffffff',
    ink: '#171614',
    muted: '#5c584e',
    accent: '#9a6b16',
    border: '#c7b892',
  },
  slate: {
    name: 'Academic Navy',
    bg: '#f7f9fc',
    panel: '#ffffff',
    ink: '#0f172a',
    muted: '#475569',
    accent: '#1d4ed8',
    border: '#93c5fd',
  },
  minimal: {
    name: 'Swiss Mono',
    bg: '#ffffff',
    panel: '#f6f6f8',
    ink: '#0b0b0e',
    muted: '#5c5c66',
    accent: '#111115',
    border: '#8c8c9a',
  },
};

export function parseRecipients(text, prefix = 'CERT-2026') {
  const lines = String(text || '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  const rows = [];
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    if (i === 0 && /^name\s*[,;\t]/i.test(line)) continue;
    const delim = line.includes('\t') ? '\t' : line.includes(';') ? ';' : ',';
    const parts = line.split(delim).map((p) => p.trim().replace(/^["']|["']$/g, ''));
    const name = parts[0];
    if (!name) continue;
    const role = parts[1] || 'Participant';
    const code = parts[2] || `${prefix}-${String(rows.length + 1).padStart(3, '0')}`;
    rows.push({ name, role, code });
  }
  return rows;
}
