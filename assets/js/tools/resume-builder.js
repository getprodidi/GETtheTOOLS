import { go, href } from '../app/nav.js';
import { state as appState } from '../app/state.js';
import { el } from '../lib/dom.js';
import { fileStem } from '../lib/format.js';
import { getPdfLib } from '../lib/pdf.js';
import { analyzeAtsReadiness, createDefaultResume, resumeToLatex } from '../lib/resume.js';
import {
  button, colorInput, download, downloadText, field, pickFiles, select, stack, textInput, textarea, toast,
} from '../ui.js';

const STORAGE_KEY = 'getthetools:ats-resume:v1';

function loadResume() {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
    if (raw && typeof raw === 'object' && Array.isArray(raw.experience)) return raw;
  } catch { /* ignore */ }
  return createDefaultResume();
}

function saveResume(data) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch { /* ignore */ }
}

function hexToRgb01(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || '').trim());
  if (!m) return [0.11, 0.31, 0.85];
  const n = parseInt(m[1], 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

function winAnsiSafe(str) {
  return String(str || '')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/\u2022/g, '*')
    .replace(/\u00B7/g, '|')
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, '');
}

export default {
  mount(root) {
    let data = loadResume();
    let activeTab = 'profile'; // profile | experience | education | projects | skills
    let mobilePane = 'form';
    let showChecklist = false;

    const formHost = el('div', { class: 'cv-form-host' });
    const previewSheet = el('article', { class: 'cv-sheet' });
    const atsBadge = el('button', {
      type: 'button',
      class: 'btn btn--sm cv-ats-btn',
      onClick: () => {
        showChecklist = !showChecklist;
        atsDrawer.hidden = !showChecklist;
      },
    });
    const atsDrawer = el('div', { class: 'cv-ats-drawer', hidden: true });
    const statusLeft = el('span', { class: 'studio__foot-status' }, 'Saved locally');
    const statusRight = el('span', null, 'ATS-clean selectable PDF · zero uploads');

    const tplSel = select(
      [
        ['classic', 'Layout: Classic Academic'],
        ['modern', 'Layout: Modern Clean'],
        ['compact', 'Layout: Compact Tech'],
      ],
      data.template || 'classic',
      (val) => {
        data.template = val;
        onUpdate();
      },
      { 'aria-label': 'Resume layout template' },
    );

    const accentPicker = colorInput(data.accent || '#1d4ed8', (val) => {
      data.accent = val;
      onUpdate();
    });

    function onUpdate() {
      saveResume(data);
      renderPreview();
      renderAts();
    }

    function renderAts() {
      const { score, checks } = analyzeAtsReadiness(data);
      atsBadge.textContent = `ATS Score: ${score}/100`;
      atsBadge.classList.toggle('is-good', score >= 80);
      atsDrawer.replaceChildren(
        el('strong', null, 'ATS Readiness Checklist'),
        el('ul', { class: 'cv-ats-list' }, ...checks.map((c) => el('li', { class: c.ok ? 'is-ok' : 'is-miss' },
          `${c.ok ? '[PASS]' : '[TIP]'} ${c.label}`))),
      );
      statusLeft.textContent = `ATS Score ${score}/100 · ${(data.experience || []).length} roles · saved locally`;
    }

    function renderPreview() {
      previewSheet.dataset.tpl = data.template || 'classic';
      previewSheet.style.setProperty('--cv-accent', data.accent || '#1d4ed8');
      const contacts = [data.location, data.email, data.phone, data.website, data.linkedin]
        .map((x) => String(x || '').trim())
        .filter(Boolean);

      const sections = [];
      if (data.summary?.trim()) {
        sections.push(el('section', { class: 'cv-sec' },
          el('h2', null, 'Summary'),
          el('p', null, data.summary.trim())));
      }

      const exps = (data.experience || []).filter((e) => e.role?.trim() || e.company?.trim());
      if (exps.length) {
        sections.push(el('section', { class: 'cv-sec' },
          el('h2', null, 'Experience'),
          ...exps.map((exp) => {
            const bullets = (exp.bullets || []).map((b) => String(b).trim()).filter(Boolean);
            return el('div', { class: 'cv-entry' },
              el('div', { class: 'cv-entry__top' },
                el('strong', null, exp.role || 'Role'),
                el('span', { class: 'cv-entry__dates' }, exp.dates || '')),
              el('div', { class: 'cv-entry__sub' },
                el('span', null, exp.company || ''),
                el('span', null, exp.location || '')),
              bullets.length ? el('ul', { class: 'cv-bullets' }, ...bullets.map((b) => el('li', null, b))) : null);
          })));
      }

      const projs = (data.projects || []).filter((p) => p.name?.trim());
      if (projs.length) {
        sections.push(el('section', { class: 'cv-sec' },
          el('h2', null, 'Projects'),
          ...projs.map((p) => el('div', { class: 'cv-entry' },
            el('div', { class: 'cv-entry__top' },
              el('strong', null, p.name, p.link ? el('span', { class: 'cv-entry__link' }, ` · ${p.link}`) : null),
              el('span', { class: 'cv-entry__dates' }, p.dates || '')),
            p.details && el('p', null, p.details)))));
      }

      const edus = (data.education || []).filter((e) => e.school?.trim() || e.degree?.trim());
      if (edus.length) {
        sections.push(el('section', { class: 'cv-sec' },
          el('h2', null, 'Education'),
          ...edus.map((ed) => el('div', { class: 'cv-entry' },
            el('div', { class: 'cv-entry__top' },
              el('strong', null, ed.degree || 'Degree'),
              el('span', { class: 'cv-entry__dates' }, ed.dates || '')),
            el('div', { class: 'cv-entry__sub' },
              el('span', null, ed.school || ''),
              el('span', null, ed.location || '')),
            ed.details && el('p', null, ed.details)))));
      }

      const skills = (data.skills || []).filter((s) => s.items?.trim());
      if (skills.length) {
        sections.push(el('section', { class: 'cv-sec' },
          el('h2', null, 'Skills'),
          el('ul', { class: 'cv-skills-list' }, ...skills.map((s) => el('li', null,
            s.group ? el('strong', null, `${s.group}: `) : null,
            s.items)))));
      }

      previewSheet.replaceChildren(
        el('header', { class: 'cv-head' },
          el('div', { class: 'cv-name' }, data.name || 'Your Name'),
          data.headline && el('p', { class: 'cv-headline' }, data.headline),
          contacts.length ? el('p', { class: 'cv-contact' }, contacts.join('  ·  ')) : null),
        ...sections,
      );
    }

    function moveItem(arr, idx, delta) {
      const next = idx + delta;
      if (next < 0 || next >= arr.length) return;
      const [item] = arr.splice(idx, 1);
      arr.splice(next, 0, item);
      renderForm();
      onUpdate();
    }

    function renderForm() {
      const tabDefs = [
        ['profile', 'Profile'],
        ['experience', `Experience (${data.experience.length})`],
        ['education', `Education (${data.education.length})`],
        ['projects', `Projects (${data.projects.length})`],
        ['skills', `Skills (${data.skills.length})`],
      ];
      const nav = el('div', { class: 'cv-tabs', role: 'tablist' },
        ...tabDefs.map(([id, lbl]) => el('button', {
          type: 'button',
          role: 'tab',
          'aria-selected': String(activeTab === id),
          class: `btn btn--sm${activeTab === id ? ' btn--primary' : ''}`,
          onClick: () => { activeTab = id; renderForm(); },
        }, lbl)));

      const body = el('div', { class: 'cv-form-body stack' });

      if (activeTab === 'profile') {
        body.append(
          el('div', { class: 'cv-two-col' },
            field('Full name', textInput(data.name, { onInput: (v) => { data.name = v; onUpdate(); } })),
            field('Headline / Target role', textInput(data.headline, { onInput: (v) => { data.headline = v; onUpdate(); } }))),
          el('div', { class: 'cv-two-col' },
            field('Email', textInput(data.email, { onInput: (v) => { data.email = v; onUpdate(); } })),
            field('Phone', textInput(data.phone, { onInput: (v) => { data.phone = v; onUpdate(); } }))),
          el('div', { class: 'cv-two-col' },
            field('Location', textInput(data.location, { onInput: (v) => { data.location = v; onUpdate(); } })),
            field('Website / Portfolio', textInput(data.website, { onInput: (v) => { data.website = v; onUpdate(); } }))),
          field('LinkedIn / GitHub', textInput(data.linkedin, { onInput: (v) => { data.linkedin = v; onUpdate(); } })),
          field('Professional summary', textarea({
            value: data.summary,
            rows: 4,
            onInput: (v) => { data.summary = v; onUpdate(); },
          })),
        );
      } else if (activeTab === 'experience') {
        data.experience.forEach((exp, idx) => {
          body.append(el('div', { class: 'cv-card stack' },
            el('div', { class: 'cv-card__head' },
              el('strong', null, exp.role || `Role #${idx + 1}`),
              el('div', { class: 'row' },
                button('', () => moveItem(data.experience, idx, -1), { size: 'sm', icon: 'arrowUp', 'aria-label': 'Move up', disabled: idx === 0 }),
                button('', () => moveItem(data.experience, idx, 1), { size: 'sm', icon: 'arrowDown', 'aria-label': 'Move down', disabled: idx === data.experience.length - 1 }),
                button('', () => { data.experience.splice(idx, 1); renderForm(); onUpdate(); }, { size: 'sm', icon: 'trash', 'aria-label': 'Remove experience' }))),
            el('div', { class: 'cv-two-col' },
              field('Job title', textInput(exp.role, { onInput: (v) => { exp.role = v; onUpdate(); } })),
              field('Company', textInput(exp.company, { onInput: (v) => { exp.company = v; onUpdate(); } }))),
            el('div', { class: 'cv-two-col' },
              field('Location', textInput(exp.location, { onInput: (v) => { exp.location = v; onUpdate(); } })),
              field('Dates', textInput(exp.dates, { onInput: (v) => { exp.dates = v; onUpdate(); } }))),
            field('Achievement bullets (one per line)', textarea({
              value: (exp.bullets || []).join('\n'),
              rows: 4,
              onInput: (v) => { exp.bullets = v.split('\n'); onUpdate(); },
            }))));
        });
        body.append(button('Add experience', () => {
          data.experience.push({ role: '', company: '', location: '', dates: '', bullets: [''] });
          renderForm();
          onUpdate();
        }, { size: 'sm', icon: 'plus' }));
      } else if (activeTab === 'education') {
        data.education.forEach((ed, idx) => {
          body.append(el('div', { class: 'cv-card stack' },
            el('div', { class: 'cv-card__head' },
              el('strong', null, ed.school || `Education #${idx + 1}`),
              button('', () => { data.education.splice(idx, 1); renderForm(); onUpdate(); }, { size: 'sm', icon: 'trash', 'aria-label': 'Remove education' })),
            el('div', { class: 'cv-two-col' },
              field('Degree / Program', textInput(ed.degree, { onInput: (v) => { ed.degree = v; onUpdate(); } })),
              field('School / University', textInput(ed.school, { onInput: (v) => { ed.school = v; onUpdate(); } }))),
            el('div', { class: 'cv-two-col' },
              field('Location', textInput(ed.location, { onInput: (v) => { ed.location = v; onUpdate(); } })),
              field('Dates', textInput(ed.dates, { onInput: (v) => { ed.dates = v; onUpdate(); } }))),
            field('Details (GPA, coursework, honors)', textInput(ed.details, { onInput: (v) => { ed.details = v; onUpdate(); } }))));
        });
        body.append(button('Add education', () => {
          data.education.push({ degree: '', school: '', location: '', dates: '', details: '' });
          renderForm();
          onUpdate();
        }, { size: 'sm', icon: 'plus' }));
      } else if (activeTab === 'projects') {
        data.projects.forEach((p, idx) => {
          body.append(el('div', { class: 'cv-card stack' },
            el('div', { class: 'cv-card__head' },
              el('strong', null, p.name || `Project #${idx + 1}`),
              button('', () => { data.projects.splice(idx, 1); renderForm(); onUpdate(); }, { size: 'sm', icon: 'trash', 'aria-label': 'Remove project' })),
            el('div', { class: 'cv-two-col' },
              field('Project name', textInput(p.name, { onInput: (v) => { p.name = v; onUpdate(); } })),
              field('Link', textInput(p.link, { onInput: (v) => { p.link = v; onUpdate(); } }))),
            field('Dates', textInput(p.dates, { onInput: (v) => { p.dates = v; onUpdate(); } })),
            field('Impact & stack', textarea({ value: p.details, rows: 3, onInput: (v) => { p.details = v; onUpdate(); } }))));
        });
        body.append(button('Add project', () => {
          data.projects.push({ name: '', link: '', dates: '', details: '' });
          renderForm();
          onUpdate();
        }, { size: 'sm', icon: 'plus' }));
      } else if (activeTab === 'skills') {
        data.skills.forEach((s, idx) => {
          body.append(el('div', { class: 'cv-card stack' },
            el('div', { class: 'cv-card__head' },
              el('strong', null, s.group || `Skill Group #${idx + 1}`),
              button('', () => { data.skills.splice(idx, 1); renderForm(); onUpdate(); }, { size: 'sm', icon: 'trash', 'aria-label': 'Remove skill group' })),
            field('Category', textInput(s.group, { onInput: (v) => { s.group = v; onUpdate(); } })),
            field('Skills (comma separated)', textInput(s.items, { onInput: (v) => { s.items = v; onUpdate(); } }))));
        });
        body.append(button('Add skill group', () => {
          data.skills.push({ group: '', items: '' });
          renderForm();
          onUpdate();
        }, { size: 'sm', icon: 'plus' }));
      }

      formHost.replaceChildren(nav, body);
    }

    async function downloadPdf() {
      const { PDFDocument, StandardFonts, rgb } = await getPdfLib();
      const pdfDoc = await PDFDocument.create();
      const useSerif = data.template === 'classic';
      const fRegular = await pdfDoc.embedFont(useSerif ? StandardFonts.TimesRoman : StandardFonts.Helvetica);
      const fBold = await pdfDoc.embedFont(useSerif ? StandardFonts.TimesRomanBold : StandardFonts.HelveticaBold);
      const fItalic = await pdfDoc.embedFont(useSerif ? StandardFonts.TimesRomanItalic : StandardFonts.HelveticaOblique);

      const pageW = 595.28;
      const pageH = 841.89;
      const marginX = data.template === 'compact' ? 42 : 52;
      const marginY = data.template === 'compact' ? 40 : 48;
      const contentW = pageW - marginX * 2;
      const [ar, ag, ab] = hexToRgb01(data.accent);
      const accentCol = data.template === 'classic' ? rgb(0.1, 0.1, 0.1) : rgb(ar, ag, ab);
      const ink = rgb(0.08, 0.08, 0.08);
      const muted = rgb(0.38, 0.38, 0.38);
      const ruleCol = rgb(0.8, 0.8, 0.8);

      let page = pdfDoc.addPage([pageW, pageH]);
      let y = pageH - marginY;
      const ensure = (h) => {
        if (y - h < marginY) {
          page = pdfDoc.addPage([pageW, pageH]);
          y = pageH - marginY;
        }
      };

      const drawWrap = (text, { font = fRegular, size = 10, lineH = 14, x = marginX, maxW = contentW, color = ink, align = 'left' } = {}) => {
        const words = winAnsiSafe(text).trim().split(/\s+/).filter(Boolean);
        if (!words.length) return;
        let cur = '';
        const lines = [];
        for (const w of words) {
          const t = cur ? `${cur} ${w}` : w;
          if (font.widthOfTextAtSize(t, size) > maxW && cur) {
            lines.push(cur);
            cur = w;
          } else cur = t;
        }
        if (cur) lines.push(cur);
        for (const ln of lines) {
          ensure(lineH);
          const lw = font.widthOfTextAtSize(ln, size);
          const dx = align === 'center' ? x + (maxW - lw) / 2 : x;
          page.drawText(ln, { x: dx, y: y - size, size, font, color });
          y -= lineH;
        }
      };

      const drawSectionHead = (title) => {
        y -= 6;
        ensure(22);
        const label = winAnsiSafe(title).toUpperCase();
        page.drawText(label, { x: marginX, y: y - 10.5, size: 10.5, font: fBold, color: accentCol });
        y -= 14;
        page.drawLine({ start: { x: marginX, y }, end: { x: pageW - marginX, y }, thickness: 0.75, color: data.template === 'modern' ? accentCol : ruleCol });
        y -= 8;
      };

      const drawSplitLine = (left, right, { fontL = fBold, fontR = fRegular, size = 10, colorL = ink, colorR = muted } = {}) => {
        ensure(15);
        const lText = winAnsiSafe(left);
        const rText = winAnsiSafe(right);
        const rw = fontR.widthOfTextAtSize(rText, size);
        page.drawText(lText, { x: marginX, y: y - size, size, font: fontL, color: colorL });
        if (rText) page.drawText(rText, { x: pageW - marginX - rw, y: y - size, size, font: fontR, color: colorR });
        y -= 14;
      };

      // Header
      const headerAlign = data.template === 'classic' ? 'center' : 'left';
      drawWrap(data.name || 'Your Name', { font: fBold, size: 19, lineH: 23, color: ink, align: headerAlign });
      if (data.headline) drawWrap(data.headline, { font: fRegular, size: 11, lineH: 15, color: accentCol, align: headerAlign });
      const contacts = [data.location, data.email, data.phone, data.website, data.linkedin].map((x) => String(x || '').trim()).filter(Boolean);
      if (contacts.length) drawWrap(contacts.join('  |  '), { size: 9, lineH: 13, color: muted, align: headerAlign });
      y -= 4;

      if (data.summary?.trim()) {
        drawSectionHead('Summary');
        drawWrap(data.summary, { size: 9.8, lineH: 14 });
      }

      const exps = (data.experience || []).filter((e) => e.role?.trim() || e.company?.trim());
      if (exps.length) {
        drawSectionHead('Experience');
        for (const exp of exps) {
          drawSplitLine(exp.role || '', exp.dates || '');
          drawSplitLine(exp.company || '', exp.location || '', { fontL: fItalic, size: 9.5, colorL: muted });
          for (const b of (exp.bullets || []).map((x) => String(x).trim()).filter(Boolean)) {
            drawWrap(`- ${b}`, { x: marginX + 10, maxW: contentW - 10, size: 9.6, lineH: 13.8 });
          }
          y -= 5;
        }
      }

      const projs = (data.projects || []).filter((p) => p.name?.trim());
      if (projs.length) {
        drawSectionHead('Projects');
        for (const p of projs) {
          drawSplitLine(`${p.name}${p.link ? ` (${p.link})` : ''}`, p.dates || '');
          if (p.details) drawWrap(p.details, { size: 9.6, lineH: 13.8 });
          y -= 4;
        }
      }

      const edus = (data.education || []).filter((e) => e.school?.trim() || e.degree?.trim());
      if (edus.length) {
        drawSectionHead('Education');
        for (const ed of edus) {
          drawSplitLine(ed.degree || '', ed.dates || '');
          drawSplitLine(ed.school || '', ed.location || '', { fontL: fItalic, size: 9.5, colorL: muted });
          if (ed.details) drawWrap(ed.details, { size: 9.5, lineH: 13.5 });
          y -= 4;
        }
      }

      const skills = (data.skills || []).filter((s) => s.items?.trim());
      if (skills.length) {
        drawSectionHead('Skills');
        for (const s of skills) {
          drawWrap(`${s.group ? `${s.group}: ` : ''}${s.items}`, { size: 9.6, lineH: 13.8 });
        }
      }

      const bytes = await pdfDoc.save();
      download(new Blob([bytes], { type: 'application/pdf' }), `${fileStem(data.name || 'resume')}.pdf`);
      toast('ATS PDF downloaded');
    }

    const paneSwitch = el('div', { class: 'segmented mmd-pane-switch', role: 'tablist', 'aria-label': 'Resume view' },
      [['form', 'Edit Details'], ['preview', 'Live Preview']].map(([id, lbl]) => el('label', null,
        el('input', {
          type: 'radio',
          name: 'cv-pane',
          value: id,
          checked: id === mobilePane,
          onChange: () => {
            mobilePane = id;
            ideGrid.dataset.mobilePane = id;
          },
        }),
        el('span', null, lbl))));

    const topBar = el('div', { class: 'studio__bar' },
      tplSel,
      accentPicker,
      atsBadge,
      el('span', { class: 'toolbar__spacer' }),
      button('Import JSON', async () => {
        const fs = await pickFiles({ accept: '.json,application/json' });
        if (!fs.length) return;
        try {
          const parsed = JSON.parse(await fs[0].text());
          if (!parsed || typeof parsed !== 'object') throw new Error('Invalid JSON');
          data = { ...createDefaultResume(), ...parsed };
          tplSel.value = data.template || 'classic';
          renderForm();
          onUpdate();
          toast('Resume imported');
        } catch (err) {
          toast(`Import failed: ${err.message}`, 'error');
        }
      }, { size: 'sm', icon: 'upload' }),
      button('Backup JSON', () => downloadText(JSON.stringify(data, null, 2), `${fileStem(data.name || 'resume')}.json`, 'application/json'), { size: 'sm', icon: 'download' }),
      button('Open in LaTeX', () => {
        appState.setText(resumeToLatex(data));
        go(href('tools/latex-editor/'));
      }, { size: 'sm', icon: 'code' }),
      button('Print', () => window.print(), { size: 'sm', icon: 'printer' }),
      button('Download PDF', downloadPdf, { size: 'sm', variant: 'primary', icon: 'download' }),
    );

    const ideGrid = el('div', { class: 'cv-ide', 'data-mobile-pane': mobilePane },
      el('section', { class: 'cv-form-pane', 'aria-label': 'Resume editor form' }, formHost),
      el('section', { class: 'cv-preview-pane', 'aria-label': 'Resume preview' }, atsDrawer, el('div', { class: 'latex-stage' }, previewSheet)));

    const shell = el('div', { class: 'studio cv-studio' },
      topBar,
      paneSwitch,
      ideGrid,
      el('div', { class: 'studio__foot' }, statusLeft, statusRight));

    root.append(stack(shell));
    renderForm();
    onUpdate();
  },
};
