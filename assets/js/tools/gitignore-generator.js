import { el } from '../lib/dom.js';
import { button, checkbox, copyWithToast, downloadText, stack, textarea } from '../ui.js';

const PRESETS = {
  node: { label: 'Node.js / JS / TS', lines: ['node_modules/', 'npm-debug.log*', 'yarn-debug.log*', '.pnpm-debug.log*', 'dist/', 'build/', '.env', '.env.local', 'coverage/'] },
  nextjs: { label: 'Next.js / Vite', lines: ['.next/', 'out/', '.vercel/', '.vite/', '.turbo/'] },
  python: { label: 'Python', lines: ['__pycache__/', '*.py[cod]', '*.egg-info/', '.venv/', 'venv/', '.pytest_cache/', '.mypy_cache/', '.ruff_cache/'] },
  go: { label: 'Go', lines: ['bin/', '*.exe', '*.test', '*.out', 'vendor/'] },
  rust: { label: 'Rust', lines: ['target/', '**/*.rs.bk', 'Cargo.lock'] },
  java: { label: 'Java / Gradle / Maven', lines: ['target/', '*.class', '*.jar', '*.war', '.gradle/', 'build/'] },
  docker: { label: 'Docker & Containers', lines: ['.dockerignore', '*.log', '.env.*'] },
  macos: { label: 'macOS', lines: ['.DS_Store', '.AppleDouble', '.LSOverride', '._*'] },
  windows: { label: 'Windows', lines: ['Thumbs.db', 'ehthumbs.db', 'Desktop.ini', '$RECYCLE.BIN/', '*.lnk'] },
  linux: { label: 'Linux', lines: ['*~', '.directory', '.Trash-*'] },
  vscode: { label: 'VS Code', lines: ['.vscode/*', '!.vscode/extensions.json', '!.vscode/settings.json', '*.code-workspace'] },
  jetbrains: { label: 'JetBrains IDEs', lines: ['.idea/', '*.iml', '*.iws', 'out/'] },
};

export default {
  mount(root) {
    const selected = new Set(['node', 'macos', 'windows', 'vscode']);
    const checksHost = el('div', { class: 'grid-2' });
    const outBox = textarea({ value: '', rows: 14, readOnly: true, mono: true, 'aria-label': 'Generated .gitignore' });

    function rebuild() {
      const blocks = [];
      for (const [key, spec] of Object.entries(PRESETS)) {
        if (!selected.has(key)) continue;
        blocks.push(`# ${spec.label}\n${spec.lines.join('\n')}`);
      }
      outBox.value = blocks.join('\n\n') || '# Select one or more presets above';
    }

    checksHost.append(...Object.entries(PRESETS).map(([key, spec]) => (
      checkbox(spec.label, selected.has(key), (on) => {
        if (on) selected.add(key);
        else selected.delete(key);
        rebuild();
      })
    )));

    root.append(stack(
      el('div', { class: 'options' }, el('h3', { class: 'options__title' }, 'Select frameworks, editors, and OS presets'), checksHost),
      el('div', { class: 'toolbar' },
        button('Download .gitignore', () => downloadText(`${outBox.value}\n`, '.gitignore', 'text/plain;charset=utf-8'), { variant: 'primary', icon: 'download' }),
        button('Copy output', () => copyWithToast(outBox.value, '.gitignore copied'), { size: 'sm' }),
        button('Select all', () => {
          Object.keys(PRESETS).forEach((k) => selected.add(k));
          checksHost.querySelectorAll('input[type="checkbox"]').forEach((c) => { c.checked = true; });
          rebuild();
        }, { size: 'sm' })),
      outBox,
    ));

    rebuild();
  },
};
