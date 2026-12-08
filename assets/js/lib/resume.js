// Pure-JS ATS resume data model, readiness analyzer, and LaTeX exporter.
// Zero DOM dependencies so it runs in Node unit tests and browser pages.

export function createDefaultResume() {
  return {
    template: 'classic', // classic | modern | compact
    accent: '#1d4ed8',
    name: 'Nadia Pratama',
    headline: 'Senior Product & Full-Stack Engineer',
    email: 'nadia.pratama@example.com',
    phone: '+62 812-3456-7890',
    location: 'Jakarta, Indonesia',
    website: 'nadiapratama.dev',
    linkedin: 'linkedin.com/in/nadiapratama',
    summary: 'Full-stack engineer with 6+ years of experience building fast, accessible web platforms, client-side productivity suites, and resilient cloud services. Focused on measurable performance improvements, clean system architecture, and pragmatic product delivery.',
    experience: [
      {
        role: 'Lead Full-Stack Engineer',
        company: 'LokalWorks Studio',
        location: 'Jakarta (Remote)',
        dates: '2023 - Present',
        bullets: [
          'Architected a browser-only utility platform serving 120,000+ monthly sessions with zero server file uploads.',
          'Reduced Largest Contentful Paint by 42% and eliminated layout shift (CLS 0.00) across 600+ static routes.',
          'Mentored 4 engineers on automated Playwright regression testing, CI hygiene, and Linux production hardening.',
        ],
      },
      {
        role: 'Software Engineer',
        company: 'Nusantara Commerce',
        location: 'Bandung, Indonesia',
        dates: '2020 - 2023',
        bullets: [
          'Built high-throughput checkout and invoice APIs handling 35,000+ daily orders at 99.96% uptime.',
          'Automated SQL reporting pipelines, cutting weekly finance reconciliation time from 6 hours to 15 minutes.',
        ],
      },
    ],
    education: [
      {
        degree: 'B.S. in Computer Science',
        school: 'Institut Teknologi Bandung',
        location: 'Bandung, Indonesia',
        dates: '2016 - 2020',
        details: 'GPA 3.84/4.00 · Focus on Distributed Systems and Human-Computer Interaction',
      },
    ],
    projects: [
      {
        name: 'GETtheTOOLS Local Suite',
        link: 'gettools.my.id',
        dates: '2025 - 2026',
        details: 'Built 600+ zero-upload browser tools for PDFs, images, SQLite, LaTeX, Mermaid diagrams, and local OCR.',
      },
    ],
    skills: [
      { group: 'Languages', items: 'JavaScript (ES2024), TypeScript, Python, SQL, HTML5, CSS3' },
      { group: 'Frontend & Tools', items: 'WebAssembly, Canvas API, Playwright, Accessibility (WCAG), KaTeX' },
      { group: 'Infrastructure', items: 'Linux, Nginx HTTP/2, Docker, PostgreSQL, SQLite, GitHub Actions' },
    ],
  };
}

const ACTION_VERBS = /\b(?:architected|automated|built|created|cut|delivered|designed|developed|drove|eliminated|engineered|grew|implemented|improved|launched|led|mentored|migrated|optimized|reduced|refactored|scaled|shipped|streamlined)\b/i;
const METRIC_RE = /\b\d+(?:[.,]\d+)?(?:\+|%|x|k|m|ms|s|gb|mb)?\b/i;

/** Evaluates ATS compatibility and returns a 0-100 score plus concrete checklist items. */
export function analyzeAtsReadiness(data) {
  const checks = [];
  const hasContact = Boolean(data.name?.trim() && data.email?.trim() && (data.phone?.trim() || data.location?.trim()));
  checks.push({ ok: hasContact, label: 'Complete contact details (name, email, phone/location)', weight: 20 });

  const sumWords = String(data.summary || '').trim().split(/\s+/).filter(Boolean).length;
  const goodSummary = sumWords >= 18 && sumWords <= 85;
  checks.push({ ok: goodSummary, label: `Concise summary (${sumWords} words; aim for 20-80)`, weight: 15 });

  const allBullets = (data.experience || []).flatMap((e) => (e.bullets || []).map((b) => String(b).trim()).filter(Boolean));
  checks.push({ ok: allBullets.length >= 3, label: `At least 3 experience bullet points (${allBullets.length} found)`, weight: 20 });

  const metricBullets = allBullets.filter((b) => METRIC_RE.test(b)).length;
  checks.push({ ok: metricBullets >= 2, label: `Quantified achievements with numbers/metrics (${metricBullets} bullets)`, weight: 20 });

  const verbBullets = allBullets.filter((b) => ACTION_VERBS.test(b)).length;
  checks.push({ ok: verbBullets >= 2, label: `Strong action verbs in experience bullets (${verbBullets} bullets)`, weight: 15 });

  const hasEduAndSkills = (data.education || []).some((e) => e.school?.trim()) && (data.skills || []).some((s) => s.items?.trim());
  checks.push({ ok: hasEduAndSkills, label: 'Education and Skills sections populated', weight: 10 });

  const score = checks.reduce((sum, c) => sum + (c.ok ? c.weight : 0), 0);
  return { score, checks };
}

export function escapeLatex(str) {
  return String(str || '')
    .replace(/\\/g, '\\textbackslash{}')
    .replace(/([%$&#_{}])/g, '\\$1')
    .replace(/~/g, '\\textasciitilde{}')
    .replace(/\^/g, '\\textasciicircum{}');
}

/** Converts structured resume JSON into a clean, single-file ATS LaTeX document. */
export function resumeToLatex(data) {
  const contactParts = [data.location, data.email, data.phone, data.website, data.linkedin]
    .map((x) => String(x || '').trim())
    .filter(Boolean)
    .map(escapeLatex);

  const lines = [
    '\\documentclass[11pt]{article}',
    '\\usepackage[margin=0.75in]{geometry}',
    '\\usepackage{enumitem}',
    '\\usepackage{hyperref}',
    '',
    `\\title{${escapeLatex(data.name || 'Your Name')}}`,
    `\\author{${escapeLatex(data.headline || '')}}`,
    `\\date{${contactParts.join(' | ')}}`,
    '',
    '\\begin{document}',
    '\\maketitle',
    '',
  ];

  if (data.summary?.trim()) {
    lines.push('\\section*{Summary}', escapeLatex(data.summary.trim()), '');
  }

  const exps = (data.experience || []).filter((e) => e.role?.trim() || e.company?.trim());
  if (exps.length) {
    lines.push('\\section*{Experience}');
    for (const exp of exps) {
      const head = [
        exp.role ? `\\textbf{${escapeLatex(exp.role)}}` : '',
        exp.company ? escapeLatex(exp.company) : '',
        exp.location ? `\\textit{${escapeLatex(exp.location)}}` : '',
        exp.dates ? `(${escapeLatex(exp.dates)})` : '',
      ].filter(Boolean).join(' - ');
      lines.push(head);
      const bullets = (exp.bullets || []).map((b) => String(b).trim()).filter(Boolean);
      if (bullets.length) {
        lines.push('\\begin{itemize}');
        for (const b of bullets) lines.push(`  \\item ${escapeLatex(b)}`);
        lines.push('\\end{itemize}');
      }
      lines.push('');
    }
  }

  const projs = (data.projects || []).filter((p) => p.name?.trim());
  if (projs.length) {
    lines.push('\\section*{Projects}');
    lines.push('\\begin{itemize}');
    for (const p of projs) {
      const meta = [p.link, p.dates].filter(Boolean).map(escapeLatex).join(' | ');
      lines.push(`  \\item \\textbf{${escapeLatex(p.name)}}${meta ? ` (${meta})` : ''}: ${escapeLatex(p.details || '')}`);
    }
    lines.push('\\end{itemize}', '');
  }

  const edus = (data.education || []).filter((e) => e.school?.trim() || e.degree?.trim());
  if (edus.length) {
    lines.push('\\section*{Education}');
    for (const ed of edus) {
      const head = [
        ed.degree ? `\\textbf{${escapeLatex(ed.degree)}}` : '',
        ed.school ? escapeLatex(ed.school) : '',
        ed.dates ? `(${escapeLatex(ed.dates)})` : '',
      ].filter(Boolean).join(' - ');
      lines.push(head);
      if (ed.details?.trim()) lines.push('', escapeLatex(ed.details.trim()));
      lines.push('');
    }
  }

  const skills = (data.skills || []).filter((s) => s.items?.trim());
  if (skills.length) {
    lines.push('\\section*{Skills}');
    lines.push('\\begin{itemize}');
    for (const s of skills) {
      lines.push(`  \\item ${s.group ? `\\textbf{${escapeLatex(s.group)}:} ` : ''}${escapeLatex(s.items)}`);
    }
    lines.push('\\end{itemize}', '');
  }

  lines.push('\\end{document}', '');
  return lines.join('\n');
}
