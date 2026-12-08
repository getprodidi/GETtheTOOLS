// Pure-JS local LaTeX document compiler, BibTeX parser, outline extractor, symbol table, and templates.
// Zero DOM dependencies so it runs identically in Node unit tests and browser workers/pages.

export const SYMBOL_GROUPS = [
  {
    name: 'Greek',
    items: [
      ['α', '\\alpha'], ['β', '\\beta'], ['γ', '\\gamma'], ['δ', '\\delta'],
      ['ε', '\\epsilon'], ['θ', '\\theta'], ['λ', '\\lambda'], ['μ', '\\mu'],
      ['π', '\\pi'], ['ρ', '\\rho'], ['σ', '\\sigma'], ['φ', '\\phi'],
      ['ω', '\\omega'], ['Γ', '\\Gamma'], ['Δ', '\\Delta'], ['Θ', '\\Theta'],
      ['Σ', '\\Sigma'], ['Ω', '\\Omega'],
    ],
  },
  {
    name: 'Operators & Relations',
    items: [
      ['±', '\\pm'], ['×', '\\times'], ['÷', '\\div'], ['·', '\\cdot'],
      ['≤', '\\leq'], ['≥', '\\geq'], ['≠', '\\neq'], ['≈', '\\approx'],
      ['≡', '\\equiv'], ['∞', '\\infty'], ['∂', '\\partial'], ['∇', '\\nabla'],
      ['∈', '\\in'], ['∉', '\\notin'], ['⊂', '\\subset'], ['∪', '\\cup'],
      ['∩', '\\cap'], ['∀', '\\forall'], ['∃', '\\exists'], ['→', '\\to'],
      ['⇒', '\\Rightarrow'], ['⇔', '\\Leftrightarrow'],
    ],
  },
  {
    name: 'Structures',
    items: [
      ['x²', '^{2}'], ['xₙ', '_{n}'], ['a/b', '\\frac{a}{b}'],
      ['√x', '\\sqrt{x}'], ['∑', '\\sum_{i=1}^{n}'], ['∫', '\\int_{a}^{b}'],
      ['lim', '\\lim_{x \\to 0}'], ['matrix', '\\begin{pmatrix} a & b \\\\ c & d \\end{pmatrix}'],
    ],
  },
];

const DEFAULT_BIB = `@article{knuth1984literate,
  author = {Knuth, Donald E.},
  title = {Literate Programming},
  journal = {The Computer Journal},
  year = {1984},
  volume = {27},
  number = {2},
  pages = {97--111}
}

@book{lamport1994latex,
  author = {Lamport, Leslie},
  title = {LaTeX: A Document Preparation System},
  publisher = {Addison-Wesley},
  year = {1994},
  edition = {2nd}
}
`;

export const LATEX_TEMPLATES = [
  {
    id: 'article',
    label: 'Article',
    name: 'Research Article',
    files: {
      'main.tex': `\\documentclass[11pt]{article}
\\usepackage{amsmath, amssymb}

\\title{Notes on Local Mathematical Typesetting}
\\author{Bagus Mega Setiawan}
\\date{\\today}

\\begin{document}
\\maketitle

\\begin{abstract}
A concise summary of key equations, experimental measurements, and citations prepared entirely in the browser without uploading source files.
\\end{abstract}

\\section{Introduction}
Structured scientific notes benefit from crisp mathematical notation and reproducible cross-references. For an identity linking exponential and trigonometric functions, consider Euler's formula:
\\begin{equation}
  e^{i\\theta} = \\cos\\theta + i\\sin\\theta
  \\label{eq:euler}
\\end{equation}

See Equation \\eqref{eq:euler} and foundational typesetting work \\cite{knuth1984literate, lamport1994latex}.

\\section{Core Summary}
\\begin{itemize}
  \\item Inline math such as $\\nabla \\cdot \\mathbf{E} = \\frac{\\rho}{\\varepsilon_0}$ renders seamlessly inside body copy.
  \\item Multi-line alignments and matrices stay aligned inside display blocks.
  \\item BibTeX citations from \\texttt{references.bib} populate the bibliography automatically.
\\end{itemize}

\\begin{table}
\\centering
\\begin{tabular}{|l|c|r|}
\\hline
Operation & Complexity & Notes \\\\
\\hline
Matrix Multiply & $O(n^3)$ & Naive triple loop \\\\
Fast Fourier Transform & $O(n \\log n)$ & Divide and conquer \\\\
Binary Search & $O(\\log n)$ & Sorted array \\\\
\\hline
\\end{tabular}
\\caption{Selected algorithmic complexities.}
\\end{table}

\\bibliography{references}
\\end{document}
`,
      'references.bib': DEFAULT_BIB,
    },
  },
  {
    id: 'homework',
    label: 'Homework',
    name: 'Homework 1',
    files: {
      'main.tex': `\\documentclass[11pt]{article}
\\usepackage[margin=1in]{geometry}
\\usepackage{amsmath, amssymb, amsthm}
\\usepackage{enumitem}

\\title{Homework 1: Analysis and Algebra}
\\author{Your Name}
\\date{\\today}

\\begin{document}
\\maketitle

\\section*{Problem 1}
Prove that $\\sqrt{2}$ is irrational.

\\begin{proof}
Suppose for contradiction that $\\sqrt{2} = p/q$ in lowest terms, with $p, q \\in \\mathbb{Z}$ and $\\gcd(p, q) = 1$. Squaring both sides gives $p^2 = 2q^2$, so $p^2$ is even and therefore $p = 2k$ for some integer $k$. Substituting back yields $4k^2 = 2q^2$, hence $q^2 = 2k^2$, so $q$ is also even, contradicting $\\gcd(p, q) = 1$.
\\end{proof}

\\section*{Problem 2}
\\begin{enumerate}[label=(\\alph*)]
  \\item Compute $\\displaystyle\\lim_{x \\to 0} \\frac{\\sin x}{x}$.
  \\item Solve $x^2 - 5x + 6 = 0$ and verify both roots.
  \\item Evaluate the Gaussian integral $\\int_{-\\infty}^{\\infty} e^{-x^2}\\,dx = \\sqrt{\\pi}$.
\\end{enumerate}

\\end{document}
`,
    },
  },
  {
    id: 'report',
    label: 'Report',
    name: 'Technical Report',
    files: {
      'main.tex': `\\documentclass[11pt]{report}
\\usepackage{amsmath, amssymb}

\\title{Quarterly Systems Performance Report}
\\author{Engineering Team}
\\date{\\today}

\\begin{document}
\\maketitle

\\section{Executive Overview}
This report summarizes latency reductions measured after migrating static delivery to HTTP/2 and enabling strict asset caching.

\\section{Latency Model}
Expected total round-trip response time $T_{\\text{total}}$ is modeled as:
$$T_{\\text{total}} = T_{\\text{TLS}} + T_{\\text{TTFB}} + \\frac{S_{\\text{payload}}}{B_{\\text{eff}}}$$

\\subsection{Measured Benchmarks}
\\begin{tabular}{|l|r|r|}
\\hline
Endpoint & Before (ms) & After (ms) \\\\
\\hline
Home (TTFB) & 216 & 108 \\\\
LCP (Home) & 956 & 832 \\\\
Tool CLS & 1.45 & 0.00 \\\\
\\hline
\\end{tabular}

\\section{Next Quarter Goals}
\\begin{enumerate}
  \\item Keep Cumulative Layout Shift below $0.05$ across all interactive studios.
  \\item Expand offline caching coverage for heavy WASM and font modules.
\\end{enumerate}

\\end{document}
`,
    },
  },
  {
    id: 'presentation',
    label: 'Presentation',
    name: 'Beamer Slides',
    files: {
      'main.tex': `\\documentclass{beamer}
\\usepackage{amsmath, amssymb}

\\title{Browser-Only Computing at Scale}
\\author{GETtheTOOLS Talk}
\\date{\\today}

\\begin{document}

\\begin{frame}{Title Slide}
\\maketitle
\\begin{itemize}
  \\item Zero server uploads for documents, images, and PDFs
  \\item Client-side processing powered by WebAssembly and Web APIs
\\end{itemize}
\\end{frame}

\\begin{frame}{Why Local Execution Matters}
\\begin{itemize}
  \\item Privacy by architecture: sensitive files never touch external storage
  \\item Instant feedback loop: sub-millisecond UI updates without round-trip latency
  \\item Offline reliability via Service Worker caching
\\end{itemize}
\\end{frame}

\\begin{frame}{Key Equation}
Speedup with parallel execution across $p$ Web Workers follows Amdahl's Law:
$$S_{\\text{latency}}(s) = \\frac{1}{(1 - p) + \\frac{p}{s}}$$
where $s$ is the speedup of the parallelizable portion $p$.
\\end{frame}

\\end{document}
`,
    },
  },
  {
    id: 'cv',
    label: 'CV / Resume',
    name: 'Engineering Resume',
    files: {
      'main.tex': `\\documentclass[11pt]{article}
\\usepackage{hyperref}

\\title{Bagus Mega Setiawan}
\\author{Full-Stack Software Engineer | Jakarta, Indonesia}
\\date{github.com/getprodidi}

\\begin{document}
\\maketitle

\\section*{Summary}
Software engineer focused on fast, reliable web applications, client-side tools, and pragmatic Linux infrastructure.

\\section*{Experience}
\\textbf{Lead Builder, GETtheTOOLS} (2025 - Present)
\\begin{itemize}
  \\item Architected and shipped 614 browser-only utilities across 12 categories with zero file uploads.
  \\item Built non-destructive photo, screenshot, SVG, PDF, and LaTeX editors in vanilla ES modules.
  \\item Hardened Nginx HTTP/2 production hosting with CSP, HSTS, Fail2Ban, and real-time analytics.
\\end{itemize}

\\section*{Technical Skills}
\\begin{itemize}
  \\item \\textbf{Languages:} JavaScript (ES2024), TypeScript, HTML/CSS, Python, Bash
  \\item \\textbf{Infrastructure:} Linux, Nginx, Let's Encrypt, Systemd, Docker
\\end{itemize}

\\section*{Education}
\\textbf{B.S. in Computer Science} - Focus on Distributed Systems and Human-Computer Interaction.

\\end{document}
`,
    },
  },
  {
    id: 'letter',
    label: 'Letter',
    name: 'Formal Letter',
    files: {
      'main.tex': `\\documentclass[11pt]{letter}

\\title{Application for Engineering Collaboration}
\\author{Bagus Mega Setiawan}
\\date{\\today}

\\begin{document}
\\maketitle

Dear Hiring Committee,

I am writing to share my recent engineering work on browser-first productivity and privacy tools. Over the past year I designed and deployed \\textbf{GETtheTOOLS}, a zero-upload static suite running locally in the user's browser across desktop and mobile devices.

My focus covers clean accessible interfaces, measurable Core Web Vitals optimization, and disciplined server security without unnecessary runtime complexity.

Thank you for your time and consideration. I would welcome the opportunity to discuss how this experience aligns with your engineering team.

Sincerely,

\\textbf{Bagus Mega Setiawan}

\\end{document}
`,
    },
  },
  {
    id: 'blank',
    label: 'Blank',
    name: 'Untitled Project',
    files: {
      'main.tex': `\\documentclass[11pt]{article}
\\usepackage{amsmath, amssymb}

\\title{Untitled Document}
\\author{Author Name}
\\date{\\today}

\\begin{document}
\\maketitle

\\section{Introduction}
Write your LaTeX content here, for example $E = mc^2$.

\\end{document}
`,
    },
  },
];

/** Extracts braced argument starting at index i (expects '{'). Returns { value, end } or null. */
export function readBraced(str, startIdx) {
  let i = startIdx;
  while (i < str.length && /\s/.test(str[i])) i += 1;
  if (str[i] !== '{') return null;
  let depth = 0;
  let out = '';
  for (let p = i; p < str.length; p += 1) {
    const ch = str[p];
    if (ch === '\\' && p + 1 < str.length) {
      out += ch + str[p + 1];
      p += 1;
      continue;
    }
    if (ch === '{') {
      if (depth > 0) out += ch;
      depth += 1;
    } else if (ch === '}') {
      depth -= 1;
      if (depth === 0) return { value: out, end: p + 1 };
      out += ch;
    } else {
      out += ch;
    }
  }
  return null;
}

/** Extracts optional bracket argument '[...]' at startIdx. */
export function readBracket(str, startIdx) {
  let i = startIdx;
  while (i < str.length && /\s/.test(str[i])) i += 1;
  if (str[i] !== '[') return null;
  let depth = 0;
  let out = '';
  for (let p = i; p < str.length; p += 1) {
    const ch = str[p];
    if (ch === '[') {
      if (depth > 0) out += ch;
      depth += 1;
    } else if (ch === ']') {
      depth -= 1;
      if (depth === 0) return { value: out, end: p + 1 };
      out += ch;
    } else {
      out += ch;
    }
  }
  return null;
}

/** Removes LaTeX `%` comments cleanly while preserving escaped `\%` and tracking line numbers. */
export function stripLatexComments(source) {
  const lines = String(source || '').replace(/\r\n?/g, '\n').split('\n');
  return lines.map((line) => {
    for (let i = 0; i < line.length; i += 1) {
      if (line[i] === '\\') {
        i += 1;
        continue;
      }
      if (line[i] === '%') return line.slice(0, i);
    }
    return line;
  }).join('\n');
}

/** Parses BibTeX entries from `.bib` file content. */
export function parseBibEntries(bibSource) {
  const clean = stripLatexComments(bibSource || '');
  const entries = new Map();
  const headRe = /@([a-zA-Z]+)\s*\{\s*([^,\s]+)\s*,/g;
  let match;
  while ((match = headRe.exec(clean)) !== null) {
    const type = match[1].toLowerCase();
    if (type === 'comment' || type === 'preamble' || type === 'string') continue;
    const key = match[2].trim();
    // Walk matching braces from the opening '{' of the entry
    const openBrace = clean.indexOf('{', match.index);
    const block = readBraced(clean, openBrace);
    if (!block) continue;
    const fieldsBody = block.value.slice(block.value.indexOf(',') + 1);
    const fields = {};
    let idx = 0;
    while (idx < fieldsBody.length) {
      while (idx < fieldsBody.length && /[\s,]/.test(fieldsBody[idx])) idx += 1;
      const nameMatch = /^([a-zA-Z_-]+)\s*=\s*/.exec(fieldsBody.slice(idx));
      if (!nameMatch) {
        idx += 1;
        continue;
      }
      const fieldName = nameMatch[1].toLowerCase();
      idx += nameMatch[0].length;
      if (fieldsBody[idx] === '{') {
        const b = readBraced(fieldsBody, idx);
        if (b) {
          fields[fieldName] = b.value.replace(/\s+/g, ' ').trim();
          idx = b.end;
          continue;
        }
      } else if (fieldsBody[idx] === '"') {
        let endQ = idx + 1;
        while (endQ < fieldsBody.length && fieldsBody[endQ] !== '"') endQ += 1;
        fields[fieldName] = fieldsBody.slice(idx + 1, endQ).replace(/\s+/g, ' ').trim();
        idx = endQ + 1;
        continue;
      } else {
        const bare = /^([^,\n}]+)/.exec(fieldsBody.slice(idx));
        if (bare) {
          fields[fieldName] = bare[1].trim();
          idx += bare[0].length;
          continue;
        }
      }
      idx += 1;
    }
    entries.set(key, { key, type, fields });
    headRe.lastIndex = block.end;
  }
  return entries;
}

/** Extracts outline entries (\section, \subsection, \chapter, \begin{frame}) with 1-based lines. */
export function extractOutline(source) {
  const lines = stripLatexComments(source).split('\n');
  const outline = [];
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    const secRe = /\\(part|chapter|section|subsection|subsubsection)\*?\s*\{([^}]*)\}/g;
    let m;
    while ((m = secRe.exec(line)) !== null) {
      const cmd = m[1];
      const level = cmd === 'part' || cmd === 'chapter' ? 1 : cmd === 'section' ? 2 : cmd === 'subsection' ? 3 : 4;
      outline.push({ title: m[2].trim() || '(Untitled)', level, line: i + 1 });
    }
    const frameRe = /\\begin\{frame\}(?:\[[^\]]*\])?(?:\{([^}]*)\})?/g;
    while ((m = frameRe.exec(line)) !== null) {
      outline.push({ title: (m[1] || `Slide (line ${i + 1})`).trim(), level: 2, line: i + 1 });
    }
    const rSecRe = /\\begin\{rSection\}\{([^}]*)\}/g;
    while ((m = rSecRe.exec(line)) !== null) {
      outline.push({ title: m[1].trim() || '(Section)', level: 2, line: i + 1 });
    }
  }
  return outline;
}

/** Collects all \label{...} keys across project files. */
export function extractLabels(files) {
  const labels = [];
  const seen = new Set();
  for (const [name, content] of Object.entries(files || {})) {
    if (!name.endsWith('.tex') || typeof content !== 'string') continue;
    const clean = stripLatexComments(content);
    for (const m of clean.matchAll(/\\label\{([^}]+)\}/g)) {
      const k = m[1].trim();
      if (k && !seen.has(k)) {
        seen.add(k);
        labels.push(k);
      }
    }
  }
  return labels;
}

/** Resolves a file key inside a project map (exact, stripped `./`, extension fallback, or basename). */
export function resolveProjectFileKey(files, rawPath, exts = []) {
  if (!files || !rawPath) return '';
  const clean = String(rawPath).trim().replace(/^\.\//, '');
  if (clean in files) return clean;
  for (const ext of exts) {
    if (`${clean}${ext}` in files) return `${clean}${ext}`;
  }
  const lower = clean.toLowerCase();
  const keys = Object.keys(files);
  const byCase = keys.find((k) => k.toLowerCase() === lower);
  if (byCase) return byCase;
  for (const ext of exts) {
    const withExt = keys.find((k) => k.toLowerCase() === `${lower}${ext}`);
    if (withExt) return withExt;
  }
  const base = lower.split('/').pop();
  const bySuffix = keys.find((k) => k.toLowerCase().endsWith(`/${base}`) || k.toLowerCase() === base);
  if (bySuffix) return bySuffix;
  for (const ext of exts) {
    const sufExt = keys.find((k) => k.toLowerCase().endsWith(`/${base}${ext}`) || k.toLowerCase() === `${base}${ext}`);
    if (sufExt) return sufExt;
  }
  return '';
}

function expandInputs(source, files, visited = new Set()) {
  return source.replace(/\\(?:input|include|subfile)\{([^}]+)\}/g, (full, rawName) => {
    const key = resolveProjectFileKey(files, rawName, ['.tex']);
    if (!key || typeof files[key] !== 'string' || visited.has(key)) return '';
    visited.add(key);
    return expandInputs(stripLatexComments(files[key]), files, visited);
  });
}

function extractMacros(preamble) {
  const macros = [];
  const re = /\\(?:re)?newcommand\s*\{?(\\[a-zA-Z]+)\}?\s*(?:\[(\d+)\])?\s*\{/g;
  let m;
  while ((m = re.exec(preamble)) !== null) {
    const braceStart = re.lastIndex - 1;
    const body = readBraced(preamble, braceStart);
    if (!body) continue;
    macros.push({ name: m[1], argc: Number(m[2] || 0), body: body.value });
    re.lastIndex = body.end;
  }
  return macros;
}

function applyMacros(text, macros) {
  let out = text;
  for (const macro of macros) {
    const escName = macro.name.replace(/\\/g, '\\\\');
    if (macro.argc === 0) {
      out = out.replace(new RegExp(`${escName}(?![a-zA-Z])`, 'g'), macro.body);
    } else if (macro.argc === 1) {
      let res = '';
      let i = 0;
      while (i < out.length) {
        const hit = out.indexOf(macro.name, i);
        if (hit === -1) { res += out.slice(i); break; }
        res += out.slice(i, hit);
        const after = hit + macro.name.length;
        if (/[a-zA-Z]/.test(out[after] || '')) {
          res += macro.name;
          i = after;
          continue;
        }
        const arg = readBraced(out, after);
        if (arg) {
          res += macro.body.replace(/#1/g, arg.value);
          i = arg.end;
        } else {
          res += macro.name;
          i = after;
        }
      }
      out = res;
    }
  }
  return out;
}

function maskCodeAndUrls(source) {
  return String(source || '')
    .replace(/\\begin\{(verbatim|lstlisting|latexcode|bashcode|minted|tikzpicture)\}[\s\S]*?\\end\{\1\}/g, (m) => m.replace(/[^\n]/g, ' '))
    .replace(/\\(?:url|href)\{[^}]*\}/g, (m) => m.replace(/[^\n]/g, ' '));
}

function checkDiagnostics(cleanSource, bibEntries, files) {
  const errors = [];
  const warnings = [];
  const diagSrc = maskCodeAndUrls(cleanSource);
  const lines = diagSrc.split('\n');

  const envStack = [];
  const beginEndRe = /\\(begin|end)\{([^}]+)\}/g;
  for (let ln = 0; ln < lines.length; ln += 1) {
    const line = lines[ln];
    beginEndRe.lastIndex = 0;
    let m;
    while ((m = beginEndRe.exec(line)) !== null) {
      const kind = m[1];
      const env = m[2].trim();
      if (kind === 'begin') envStack.push({ env, line: ln + 1 });
      else {
        const top = envStack.pop();
        if (!top) errors.push({ line: ln + 1, message: `Unexpected \\end{${env}} with no matching \\begin.` });
        else if (top.env !== env) errors.push({ line: ln + 1, message: `Environment mismatch: opened \\begin{${top.env}} on line ${top.line}, closed \\end{${env}}.` });
      }
    }
    // Check unclosed inline $ per paragraph line (ignoring $$)
    let inlineOpen = false;
    for (let c = 0; c < line.length; c += 1) {
      if (line[c] === '\\') { c += 1; continue; }
      if (line[c] === '$') {
        if (line[c + 1] === '$') { c += 1; continue; }
        inlineOpen = !inlineOpen;
      }
    }
    if (inlineOpen) errors.push({ line: ln + 1, message: 'Unclosed inline math delimiter ($).' });
  }
  for (const unclosed of envStack) {
    errors.push({ line: unclosed.line, message: `Unclosed environment \\begin{${unclosed.env}}.` });
  }

  for (const m of diagSrc.matchAll(/\\cite[pt]?\{([^}]+)\}/g)) {
    for (const rawK of m[1].split(',')) {
      const k = rawK.trim();
      if (k && !bibEntries.has(k)) warnings.push({ line: 1, message: `Undefined citation key "${k}" (not found in .bib files).` });
    }
  }
  for (const m of diagSrc.matchAll(/\\includegraphics(?:\[[^\]]*\])?\{([^}]+)\}/g)) {
    const f = m[1].trim();
    if (f && !resolveProjectFileKey(files, f, ['.png', '.jpg', '.jpeg', '.webp', '.gif', '.svg'])) {
      warnings.push({ line: 1, message: `Image "${f}" not found in project files (upload it in the Files panel).` });
    }
  }
  if (!/\\begin\{document\}/.test(cleanSource)) {
    warnings.push({ line: 1, message: 'Missing \\begin{document}; compiling entire file as body.' });
  }
  return { errors, warnings };
}

function unescapeLatexText(s) {
  return s
    .replace(/\\today(?![a-zA-Z])/g, new Date().toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' }))
    .replace(/\\LaTeX(?![a-zA-Z])/g, 'LaTeX')
    .replace(/\\TeX(?![a-zA-Z])/g, 'TeX')
    .replace(/\\ldots(?![a-zA-Z])/g, '...')
    .replace(/\\dots(?![a-zA-Z])/g, '...')
    .replace(/---/g, ' - ')
    .replace(/--/g, '-')
    .replace(/``/g, '"')
    .replace(/''/g, '"')
    .replace(/~/g, ' ')
    .replace(/\\,/g, ' ')
    .replace(/\\([%$&#_{}])/g, '$1')
    .replace(/\\([a-zA-Z]+)\{\}/g, '');
}

/** Tokenizes inline LaTeX text including $...$, \(...\), formatting macros, links, refs, and citations. */
export function parseInlineTokens(raw, ctx = {}) {
  const tokens = [];
  const src = String(raw || '');
  let i = 0;
  let buf = '';
  const flush = () => {
    if (buf) {
      tokens.push({ type: 'text', text: unescapeLatexText(buf) });
      buf = '';
    }
  };

  while (i < src.length) {
    // Escaped char
    if (src[i] === '\\' && i + 1 < src.length) {
      const next = src[i + 1];
      if (next === '\\') {
        flush();
        tokens.push({ type: 'break' });
        i += 2;
        if (src[i] === '[') {
          const opt = readBracket(src, i);
          if (opt) i = opt.end;
        }
        continue;
      }
      if (next === '(') {
        const end = src.indexOf('\\)', i + 2);
        if (end !== -1) {
          flush();
          tokens.push({ type: 'mathInline', tex: src.slice(i + 2, end).trim() });
          i = end + 2;
          continue;
        }
      }
      if (next === '$') {
        buf += '$';
        i += 2;
        continue;
      }
      if ('%&#_{}'.includes(next)) {
        buf += src.slice(i, i + 2);
        i += 2;
        continue;
      }
      const cmdM = /^\\([a-zA-Z]+)\*?/.exec(src.slice(i));
      if (cmdM) {
        const cmd = cmdM[1];
        const after = i + cmdM[0].length;
        if (cmd === 'textbf' || cmd === 'textit' || cmd === 'emph' || cmd === 'texttt' || cmd === 'underline' || cmd === 'textsc' || cmd === 'textrm' || cmd === 'textsf') {
          const arg = readBraced(src, after);
          if (arg) {
            flush();
            const styleType = cmd === 'textbf' ? 'bold'
              : (cmd === 'textit' || cmd === 'emph') ? 'italic'
                : cmd === 'texttt' ? 'mono'
                  : cmd === 'underline' ? 'underline' : 'text';
            tokens.push({ type: styleType, children: parseInlineTokens(arg.value, ctx) });
            i = arg.end;
            continue;
          }
        }
        if (cmd === 'href') {
          const u = readBraced(src, after);
          const l = u ? readBraced(src, u.end) : null;
          if (u && l) {
            flush();
            tokens.push({ type: 'link', url: u.value.trim(), children: parseInlineTokens(l.value, ctx) });
            i = l.end;
            continue;
          }
        }
        if (cmd === 'url') {
          const u = readBraced(src, after);
          if (u) {
            flush();
            tokens.push({ type: 'link', url: u.value.trim(), children: [{ type: 'text', text: u.value.trim() }] });
            i = u.end;
            continue;
          }
        }
        if (cmd === 'cite' || cmd === 'citep' || cmd === 'citet') {
          const arg = readBraced(src, after);
          if (arg) {
            flush();
            tokens.push({ type: 'cite', keys: arg.value.split(',').map((k) => k.trim()).filter(Boolean) });
            i = arg.end;
            continue;
          }
        }
        if (cmd === 'ref' || cmd === 'eqref') {
          const arg = readBraced(src, after);
          if (arg) {
            flush();
            tokens.push({ type: 'ref', key: arg.value.trim(), eq: cmd === 'eqref' });
            i = arg.end;
            continue;
          }
        }
        if (cmd === 'footnote') {
          const arg = readBraced(src, after);
          if (arg) {
            flush();
            tokens.push({ type: 'footnote', children: parseInlineTokens(arg.value, ctx) });
            i = arg.end;
            continue;
          }
        }
        if (cmd === 'label') {
          const arg = readBraced(src, after);
          if (arg) {
            ctx.registerLabel?.(arg.value.trim(), ctx.currentSection || '1');
            i = arg.end;
            continue;
          }
        }
        if (cmd === 'newline') {
          flush();
          tokens.push({ type: 'break' });
          i = after;
          continue;
        }
        if (cmd === 'today' || cmd === 'LaTeX' || cmd === 'TeX' || cmd === 'ldots' || cmd === 'dots') {
          buf += cmdM[0];
          i = after;
          continue;
        }
        // Fallback unknown inline macro: preserve braced argument or skip macro
        const arg = readBraced(src, after);
        if (arg) {
          flush();
          tokens.push(...parseInlineTokens(arg.value, ctx));
          i = arg.end;
          continue;
        }
        i = after;
        continue;
      }
    }

    // Inline math $...$ (single dollar; $$ is handled at block level or skipped cleanly)
    if (src[i] === '$' && src[i + 1] !== '$') {
      let end = i + 1;
      let found = -1;
      while (end < src.length) {
        if (src[end] === '\\') { end += 2; continue; }
        if (src[end] === '$' && src[end + 1] !== '$') { found = end; break; }
        end += 1;
      }
      if (found !== -1) {
        flush();
        tokens.push({ type: 'mathInline', tex: src.slice(i + 1, found).trim() });
        i = found + 1;
        continue;
      }
    }

    buf += src[i];
    i += 1;
  }
  flush();
  return tokens;
}

function parseTabular(body, colSpec, ctx) {
  // Split rows on \\ ignoring \hline / \toprule / \midrule / \bottomrule / \cline{...}
  const rows = [];
  const rawRows = body.split(/\\\\(?:\s*\[[^\]]*\])?/);
  for (const rawRow of rawRows) {
    const cleaned = rawRow
      .replace(/\\(?:hline|toprule|midrule|bottomrule|centering)/g, '')
      .replace(/\\cline\{[^}]*\}/g, '')
      .trim();
    if (!cleaned) continue;
    const cells = [];
    let cur = '';
    let mathDepth = false;
    let braceDepth = 0;
    for (let i = 0; i < cleaned.length; i += 1) {
      const ch = cleaned[i];
      if (ch === '\\' && i + 1 < cleaned.length) { cur += ch + cleaned[i + 1]; i += 1; continue; }
      if (ch === '$') mathDepth = !mathDepth;
      else if (ch === '{') braceDepth += 1;
      else if (ch === '}' && braceDepth > 0) braceDepth -= 1;
      if (ch === '&' && !mathDepth && braceDepth === 0) {
        cells.push(parseInlineTokens(cur.trim(), ctx));
        cur = '';
      } else {
        cur += ch;
      }
    }
    cells.push(parseInlineTokens(cur.trim(), ctx));
    rows.push(cells);
  }
  const aligns = (colSpec || '').replace(/[^lcr]/g, '').split('').map((c) => (c === 'c' ? 'center' : c === 'r' ? 'right' : 'left'));
  return { rows, aligns, bordered: (colSpec || '').includes('|') };
}

function parseBlockChunk(bodySrc, ctx) {
  const blocks = [];
  let i = 0;

  const isBlockBoundaryAt = (pos) => {
    const rest = bodySrc.slice(pos);
    return /^(?:\\(?:part|chapter|section|subsection|subsubsection)\*?\s*\{|\\begin\{(?:equation\*?|align\*?|gather\*?|multline\*?|itemize|enumerate|description|proof|quote|quotation|verbatim|lstlisting|latexcode|bashcode|minted|tabular|tabularx|tabular\*|longtable|table|figure|tikzpicture|center|theorem|lemma|definition|proposition|corollary|remark|solution|answer|problem|rSection|rSubsection|block|alertblock|exampleblock|thebibliography)\}|\\\[\s*|\\maketitle(?![a-zA-Z])|\\newpage(?![a-zA-Z])|\\clearpage(?![a-zA-Z])|\\pagebreak(?![a-zA-Z])|\\hrule(?![a-zA-Z])|\\(?:bibliography\{|printbibliography(?![a-zA-Z])|cvitem\{|cventry\{)|\$\$)/.test(rest);
  };

  while (i < bodySrc.length) {
    while (i < bodySrc.length && /\s/.test(bodySrc[i])) i += 1;
    if (i >= bodySrc.length) break;

    // \maketitle
    if (/^\\maketitle(?![a-zA-Z])/.test(bodySrc.slice(i))) {
      blocks.push({ type: 'maketitle' });
      i += 10;
      continue;
    }

    // Horizontal rule
    if (/^\\hrule(?![a-zA-Z])/.test(bodySrc.slice(i))) {
      blocks.push({ type: 'hr' });
      i += 6;
      continue;
    }

    // Explicit page breaks
    const pgMatch = /^\\(?:newpage|clearpage|pagebreak)(?![a-zA-Z])/.exec(bodySrc.slice(i));
    if (pgMatch) {
      blocks.push({ type: 'pagebreak' });
      i += pgMatch[0].length;
      continue;
    }

    // Strip layout helper commands and metadata commands already shown in \maketitle
    const skipCmd = /^\\(?:centering|noindent|raggedright|tableofcontents|listoffigures|listoftables|bibliographystyle\{[^}]*\}|usepackage(?:\[[^\]]*\])?\{[^}]*\}|vspace\*?\{[^}]*\}|hspace\*?\{[^}]*\}|pagestyle\{[^}]*\}|thispagestyle\{[^}]*\})(?![a-zA-Z])/.exec(bodySrc.slice(i));
    if (skipCmd) {
      i += skipCmd[0].length;
      continue;
    }
    const metaSkip = /^\\(?:title|author|date|subtitle|institute|name|address)(?:\[[^\]]*\])?(?![a-zA-Z])/.exec(bodySrc.slice(i));
    if (metaSkip) {
      const mArg = readBraced(bodySrc, i + metaSkip[0].length);
      if (mArg) {
        i = mArg.end;
        continue;
      }
    }

    // \bibliography{file} or \printbibliography
    const bibCmd = /^\\(?:bibliography\{([^}]*)\}|printbibliography(?:\[[^\]]*\])?(?![a-zA-Z]))/.exec(bodySrc.slice(i));
    if (bibCmd) {
      blocks.push({ type: 'references' });
      i += bibCmd[0].length;
      continue;
    }

    // \cvitem{label}{value} / \cventry{year}{title}{org}{loc}{grade}{desc}
    const cvCmd = /^\\(cvitem|cventry)(?![a-zA-Z])/.exec(bodySrc.slice(i));
    if (cvCmd) {
      let pos = i + cvCmd[0].length;
      const opt = readBracket(bodySrc, pos);
      if (opt) pos = opt.end;
      const args = [];
      const need = cvCmd[1] === 'cvitem' ? 2 : 6;
      for (let k = 0; k < need; k += 1) {
        const a = readBraced(bodySrc, pos);
        if (!a) break;
        args.push(a.value.trim());
        pos = a.end;
      }
      if (args.length) {
        const lineText = cvCmd[1] === 'cvitem'
          ? `\\textbf{${args[0] || ''}} ${args[1] || ''}`.trim()
          : [`\\textbf{${args[1] || ''}}`, args[2] ? `(${args[2]})` : '', args[0] ? `[${args[0]}]` : '', args[3], args[4], args[5]].filter(Boolean).join(' · ');
        if (lineText) blocks.push({ type: 'paragraph', tokens: parseInlineTokens(lineText, ctx) });
        i = pos;
        continue;
      }
    }

    // Headings
    const headMatch = /^\\(part|chapter|section|subsection|subsubsection)(\*?)/.exec(bodySrc.slice(i));
    if (headMatch) {
      const arg = readBraced(bodySrc, i + headMatch[0].length);
      if (arg) {
        const starred = headMatch[2] === '*';
        const kind = headMatch[1];
        let num = '';
        if (!starred) {
          if (kind === 'section' || kind === 'chapter') {
            ctx.secNum += 1;
            ctx.subNum = 0;
            num = `${ctx.secNum}`;
          } else if (kind === 'subsection') {
            ctx.subNum += 1;
            num = `${ctx.secNum || 1}.${ctx.subNum}`;
          }
          if (num) ctx.currentSection = num;
        }
        const level = kind === 'part' || kind === 'chapter' ? 1 : kind === 'section' ? 2 : kind === 'subsection' ? 3 : 4;
        blocks.push({ type: 'heading', level, num, tokens: parseInlineTokens(arg.value, ctx) });
        i = arg.end;
        continue;
      }
    }

    // Display math $$...$$
    if (bodySrc.startsWith('$$', i)) {
      const end = bodySrc.indexOf('$$', i + 2);
      if (end !== -1) {
        blocks.push({ type: 'mathBlock', tex: bodySrc.slice(i + 2, end).trim() });
        i = end + 2;
        continue;
      }
    }

    // Display math \[...\]
    if (bodySrc.startsWith('\\[', i)) {
      const end = bodySrc.indexOf('\\]', i + 2);
      if (end !== -1) {
        blocks.push({ type: 'mathBlock', tex: bodySrc.slice(i + 2, end).trim() });
        i = end + 2;
        continue;
      }
    }

    // Environments \begin{env}...\end{env}
    const envStart = /^\\begin\{([^}]+)\}/.exec(bodySrc.slice(i));
    if (envStart) {
      const env = envStart[1].trim();
      const endTag = `\\end{${env}}`;
      const endPos = bodySrc.indexOf(endTag, i + envStart[0].length);
      const innerRaw = endPos === -1 ? bodySrc.slice(i + envStart[0].length) : bodySrc.slice(i + envStart[0].length, endPos);
      i = endPos === -1 ? bodySrc.length : endPos + endTag.length;

      if (env === 'abstract') {
        blocks.push({ type: 'abstract', blocks: parseBlockChunk(innerRaw, ctx) });
        continue;
      }

      if (/^(?:equation|align|gather|multline)\*?$/.test(env)) {
        const numbered = !env.endsWith('*');
        let tex = innerRaw;
        for (const lm of tex.matchAll(/\\label\{([^}]+)\}/g)) {
          if (numbered) ctx.registerLabel?.(lm[1].trim(), String(ctx.eqNum + 1));
        }
        tex = tex.replace(/\\label\{[^}]*\}/g, '').trim();
        let eqLabel = '';
        if (numbered) {
          ctx.eqNum += 1;
          eqLabel = `(${ctx.eqNum})`;
        }
        if (/^(?:align|gather|multline)/.test(env)) {
          const base = env.replace(/\*$/, '');
          const katexEnv = base === 'align' ? 'aligned' : base === 'gather' ? 'gathered' : base;
          tex = `\\begin{${katexEnv}}\n${tex}\n\\end{${katexEnv}}`;
        }
        blocks.push({ type: 'mathBlock', tex, number: eqLabel });
        continue;
      }

      if (env === 'itemize' || env === 'enumerate' || env === 'description') {
        let rest = innerRaw;
        const opt = readBracket(rest, 0);
        let style = 'decimal';
        if (opt) {
          if (opt.value.includes('alph')) style = 'lower-alpha';
          else if (opt.value.includes('roman')) style = 'lower-roman';
          rest = rest.slice(opt.end);
        }
        const parts = rest.split(/\\item(?:\s*\[([^\]]*)\])?\s*/);
        const items = [];
        for (let k = 1; k < parts.length; k += 2) {
          const labelOpt = parts[k] || '';
          const bodyText = (parts[k + 1] || '').trim();
          if (bodyText || labelOpt) items.push({ label: labelOpt, tokens: parseInlineTokens(bodyText, ctx) });
        }
        blocks.push({ type: 'list', ordered: env === 'enumerate', style, items });
        continue;
      }

      if (env === 'proof' || /^(?:theorem|lemma|definition|proposition|corollary|remark|solution|answer|problem)$/.test(env)) {
        const title = env[0].toUpperCase() + env.slice(1);
        blocks.push({ type: env === 'proof' ? 'proof' : 'theorem', title, blocks: parseBlockChunk(innerRaw, ctx) });
        continue;
      }

      if (env === 'block' || env === 'alertblock' || env === 'exampleblock') {
        const blkTitle = readBraced(innerRaw, 0);
        const title = blkTitle ? blkTitle.value.trim() : env[0].toUpperCase() + env.slice(1);
        const rest = blkTitle ? innerRaw.slice(blkTitle.end) : innerRaw;
        blocks.push({ type: 'theorem', title: title || 'Note', blocks: parseBlockChunk(rest, ctx) });
        continue;
      }

      if (env === 'rSection') {
        const secArg = readBraced(innerRaw, 0);
        if (secArg) {
          blocks.push({ type: 'heading', level: 2, num: '', tokens: parseInlineTokens(secArg.value, ctx) });
          blocks.push(...parseBlockChunk(innerRaw.slice(secArg.end), ctx));
        } else {
          blocks.push(...parseBlockChunk(innerRaw, ctx));
        }
        continue;
      }

      if (env === 'rSubsection') {
        let p = 0;
        const parts = [];
        for (let k = 0; k < 4; k += 1) {
          const a = readBraced(innerRaw, p);
          if (!a) break;
          parts.push(a.value.trim());
          p = a.end;
        }
        const headline = [parts[0] ? `\\textbf{${parts[0]}}` : '', parts[2] ? `\\textit{${parts[2]}}` : '', parts[1], parts[3]].filter(Boolean).join(' · ');
        if (headline) blocks.push({ type: 'paragraph', tokens: parseInlineTokens(headline, ctx) });
        blocks.push(...parseBlockChunk(innerRaw.slice(p), ctx));
        continue;
      }

      if (env === 'quote' || env === 'quotation') {
        blocks.push({ type: 'quote', blocks: parseBlockChunk(innerRaw, ctx) });
        continue;
      }

      if (env === 'verbatim' || env === 'lstlisting' || env === 'latexcode' || env === 'bashcode' || env === 'minted') {
        const cleanedVerb = env === 'minted' ? innerRaw.replace(/^\s*(?:\[[^\]]*\])?\s*\{[^}]*\}\s*/, '') : innerRaw;
        blocks.push({ type: 'verbatim', text: cleanedVerb.replace(/^\n+|\n+$/g, '') });
        continue;
      }

      if (env === 'tabular' || env === 'tabularx' || env === 'tabular*' || env === 'longtable') {
        let p = 0;
        const leadOpt = readBracket(innerRaw, p);
        if (leadOpt) p = leadOpt.end;
        if (env === 'tabularx' || env === 'tabular*') {
          const wArg = readBraced(innerRaw, p);
          if (wArg) p = wArg.end;
        }
        const spec = readBraced(innerRaw, p);
        const tblBody = spec ? innerRaw.slice(spec.end) : innerRaw.slice(p);
        blocks.push({ type: 'table', ...parseTabular(tblBody, spec ? spec.value : '', ctx) });
        continue;
      }

      if (env === 'tikzpicture') {
        ctx.figNum += 1;
        blocks.push({ type: 'figure', num: ctx.figNum, srcName: 'TikZ vector diagram', caption: null });
        continue;
      }

      if (env === 'thebibliography') {
        blocks.push({ type: 'references' });
        continue;
      }

      if (env === 'minipage' || env === 'column' || env === 'adjustbox' || env === 'multicols' || env === 'subfigure') {
        let p = 0;
        const opt = readBracket(innerRaw, p);
        if (opt) p = opt.end;
        const arg = readBraced(innerRaw, p);
        if (arg) p = arg.end;
        blocks.push(...parseBlockChunk(innerRaw.slice(p), ctx));
        continue;
      }

      if (env === 'table' || env === 'figure') {
        let work = innerRaw.replace(/^\s*\[[^\]]*\]/, '');
        let captionTokens = null;
        const capM = /\\caption\{/.exec(work);
        if (capM) {
          const capArg = readBraced(work, capM.index + 8);
          if (capArg) {
            captionTokens = parseInlineTokens(capArg.value, ctx);
            work = work.slice(0, capM.index) + work.slice(capArg.end);
          }
        }
        if (env === 'figure') {
          ctx.figNum += 1;
          for (const lm of work.matchAll(/\\label\{([^}]+)\}/g)) ctx.registerLabel?.(lm[1].trim(), String(ctx.figNum));
          const imgM = /\\includegraphics(?:\[[^\]]*\])?\{([^}]+)\}/.exec(work);
          blocks.push({ type: 'figure', num: ctx.figNum, srcName: imgM ? imgM[1].trim() : '', caption: captionTokens });
        } else {
          ctx.tabNum += 1;
          for (const lm of work.matchAll(/\\label\{([^}]+)\}/g)) ctx.registerLabel?.(lm[1].trim(), String(ctx.tabNum));
          const innerBlocks = parseBlockChunk(work, ctx);
          blocks.push({ type: 'tableWrap', num: ctx.tabNum, caption: captionTokens, blocks: innerBlocks });
        }
        continue;
      }

      if (env === 'center') {
        blocks.push({ type: 'center', blocks: parseBlockChunk(innerRaw, ctx) });
        continue;
      }

      // Generic env fallback
      blocks.push(...parseBlockChunk(innerRaw, ctx));
      continue;
    }

    // \includegraphics standalone
    const inlineImg = /^\\includegraphics(?:\[[^\]]*\])?\{([^}]+)\}/.exec(bodySrc.slice(i));
    if (inlineImg) {
      ctx.figNum += 1;
      blocks.push({ type: 'figure', num: ctx.figNum, srcName: inlineImg[1].trim(), caption: null });
      i += inlineImg[0].length;
      continue;
    }

    // Paragraph until blank line or block boundary
    let end = i;
    while (end < bodySrc.length) {
      if (bodySrc[end] === '\n' && bodySrc[end + 1] === '\n') break;
      if (end > i && bodySrc[end] === '\\' && isBlockBoundaryAt(end)) break;
      if (end > i && bodySrc[end] === '$' && bodySrc[end + 1] === '$') break;
      end += 1;
    }
    const para = bodySrc.slice(i, end).trim();
    i = end;
    if (para) blocks.push({ type: 'paragraph', tokens: parseInlineTokens(para, ctx) });
  }
  return blocks;
}

/** Compiles a multi-file LaTeX project into metadata, pages, bibliography, outline, and diagnostics. */
export function compileLatexProject(files, mainName = 'main.tex') {
  const source = typeof files?.[mainName] === 'string' ? files[mainName] : '';
  const clean = stripLatexComments(expandInputs(source, files || {}, new Set([mainName])));

  const bibEntries = new Map();
  for (const [fname, content] of Object.entries(files || {})) {
    if (fname.endsWith('.bib') && typeof content === 'string') {
      for (const [k, v] of parseBibEntries(content)) bibEntries.set(k, v);
    }
  }
  const bibItemRe = /\\bibitem(?:\[[^\]]*\])?\{([^}]+)\}([\s\S]*?)(?=\\bibitem|\\end\{thebibliography\}|$)/g;
  let bi;
  while ((bi = bibItemRe.exec(clean)) !== null) {
    const key = bi[1].trim();
    const raw = unescapeLatexText(bi[2].replace(/\s+/g, ' ').trim());
    if (key && !bibEntries.has(key)) {
      bibEntries.set(key, { key, type: 'misc', fields: { title: raw } });
    }
  }

  const diagnostics = checkDiagnostics(clean, bibEntries, files || {});

  const docStart = clean.indexOf('\\begin{document}');
  const docEnd = clean.lastIndexOf('\\end{document}');
  const preamble = docStart !== -1 ? clean.slice(0, docStart) : clean;
  let body = docStart !== -1
    ? clean.slice(docStart + '\\begin{document}'.length, docEnd > docStart ? docEnd : clean.length)
    : clean;

  const docClassM = /\\documentclass(?:\[[^\]]*\])?\{([^}]+)\}/.exec(preamble);
  const docClass = docClassM ? docClassM[1].trim() : 'article';
  const isBeamer = docClass === 'beamer';

  const readMeta = (cmd) => {
    const m = new RegExp(`\\\\${cmd}(?:\\[[^\\]]*\\])?\\s*\\{`).exec(clean);
    if (!m) return '';
    const arg = readBraced(clean, m.index + m[0].length - 1);
    return arg ? unescapeLatexText(arg.value.replace(/\s+/g, ' ').trim()) : '';
  };

  const macros = extractMacros(preamble);
  if (macros.length) body = applyMacros(body, macros);

  const meta = {
    docClass,
    isBeamer,
    title: readMeta('title') || readMeta('name'),
    author: readMeta('author') || readMeta('address'),
    date: readMeta('date') || readMeta('institute'),
  };

  const labels = new Map();
  const citedOrder = [];
  const ctx = {
    secNum: 0,
    subNum: 0,
    eqNum: 0,
    figNum: 0,
    tabNum: 0,
    currentSection: '1',
    registerLabel: (k, val) => labels.set(k, val),
  };

  let pages = [];
  if (isBeamer) {
    const frameRe = /\\begin\{frame\}(?:\[[^\]]*\])?(?:\{([^}]*)\})?([\s\S]*?)\\end\{frame\}/g;
    let fm;
    while ((fm = frameRe.exec(body)) !== null) {
      let frameBody = fm[2] || '';
      let slideTitle = unescapeLatexText((fm[1] || '').trim());
      if (!slideTitle) {
        const ftM = /\\frametitle\{/.exec(frameBody);
        if (ftM) {
          const ftArg = readBraced(frameBody, ftM.index + 10);
          if (ftArg) {
            slideTitle = unescapeLatexText(ftArg.value.trim());
            frameBody = frameBody.slice(0, ftM.index) + frameBody.slice(ftArg.end);
          }
        }
      }
      const slideBlocks = parseBlockChunk(frameBody, ctx);
      if (slideTitle) slideBlocks.unshift({ type: 'heading', level: 2, num: '', tokens: [{ type: 'text', text: slideTitle }] });
      pages.push(slideBlocks);
    }
    if (!pages.length) pages.push(parseBlockChunk(body, ctx));
  } else {
    const allBlocks = parseBlockChunk(body, ctx);
    let current = [];
    for (const b of allBlocks) {
      if (b.type === 'pagebreak') {
        pages.push(current);
        current = [];
      } else {
        current.push(b);
      }
    }
    if (current.length || !pages.length) pages.push(current);
  }

  // Collect cited keys in order of appearance
  const scanTokens = (toks) => {
    for (const tok of toks || []) {
      if (tok.type === 'cite') {
        for (const k of tok.keys) {
          if (!citedOrder.includes(k)) citedOrder.push(k);
        }
      } else if (tok.children) scanTokens(tok.children);
    }
  };
  const scanBlocks = (blks) => {
    for (const b of blks) {
      if (b.tokens) scanTokens(b.tokens);
      if (b.caption) scanTokens(b.caption);
      if (b.items) b.items.forEach((it) => scanTokens(it.tokens));
      if (b.rows) b.rows.forEach((r) => r.forEach(scanTokens));
      if (b.blocks) scanBlocks(b.blocks);
    }
  };
  pages.forEach(scanBlocks);

  const bibList = citedOrder.map((k, idx) => ({
    index: idx + 1,
    key: k,
    entry: bibEntries.get(k) || null,
  }));
  const citeMap = new Map(bibList.map((item) => [item.key, item.index]));

  const words = body
    .replace(/\\[a-zA-Z]+\*?/g, ' ')
    .replace(/[{}$\\]/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;

  return {
    meta,
    pages,
    labels,
    citeMap,
    bibList,
    outline: extractOutline(source),
    words,
    diagnostics,
  };
}
