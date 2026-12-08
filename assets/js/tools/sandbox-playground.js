import { el } from '../lib/dom.js';
import { randomId } from '../lib/format.js';
import { button, downloadText, field, stack, textarea } from '../ui.js';

const SAMPLE_HTML = `<main class="box">
  <h2>Offline Sandbox</h2>
  <p id="msg">Click the button below to test DOM and console output.</p>
  <button id="btn">Count click</button>
</main>`;

const SAMPLE_CSS = `body { font-family: system-ui, sans-serif; padding: 20px; background: #ffffff; color: #111111; }
.box { border: 1px solid #d4d4d8; border-radius: 8px; padding: 16px; }
button { padding: 8px 14px; border: 1px solid #18181b; background: #18181b; color: #fff; border-radius: 6px; cursor: pointer; }`;

const SAMPLE_JS = `let clicks = 0;
console.log('Sandbox booted');
document.getElementById('btn').addEventListener('click', () => {
  clicks += 1;
  document.getElementById('msg').textContent = 'Clicked ' + clicks + ' times';
  console.log('Button clicked:', clicks);
});`;

export default {
  mount(root) {
    const channelId = randomId();
    const htmlIn = textarea({ value: SAMPLE_HTML, rows: 6, mono: true, 'aria-label': 'HTML code' });
    const cssIn = textarea({ value: SAMPLE_CSS, rows: 5, mono: true, 'aria-label': 'CSS code' });
    const jsIn = textarea({ value: SAMPLE_JS, rows: 6, mono: true, 'aria-label': 'JavaScript code' });

    const preview = el('iframe', {
      title: 'Locked-down HTML/CSS/JS preview',
      style: { width: '100%', height: '260px', border: '1px solid var(--line-strong)', borderRadius: 'var(--r-s)', background: '#ffffff' },
    });
    // Sandbox with scripts allowed for demo code, while disallowing same-origin access to storage/DOM.
    preview.setAttribute('sandbox', 'allow-scripts');

    const consolePre = el('pre', { class: 'output', style: { minHeight: '90px', maxHeight: '180px' } }, 'Console ready.');
    const runBtn = button('Run code', runSandbox, { variant: 'primary', icon: 'play' });

    const onMessage = (event) => {
      if (event.source !== preview.contentWindow || event.data?.channel !== channelId) return;
      const line = `[${event.data.level}] ${event.data.text}`;
      consolePre.textContent = consolePre.textContent === 'Console ready.'
        ? line
        : `${consolePre.textContent}\n${line}`;
    };
    window.addEventListener('message', onMessage);

    function buildDoc(withBridge) {
      const bridge = withBridge
        ? `<script>
(function(){
  const id = ${JSON.stringify(channelId)};
  const send = (level, args) => parent.postMessage({ channel: id, level, text: args.map(a => typeof a === 'object' ? JSON.stringify(a) : String(a)).join(' ') }, '*');
  ['log','warn','error','info'].forEach(k => {
    const orig = console[k].bind(console);
    console[k] = (...args) => { orig(...args); send(k, args); };
  });
  window.addEventListener('error', e => send('error', [e.message]));
})();
<\/script>`
        : '';
      return `<!doctype html><html><head><meta charset="utf-8"><style>${cssIn.value.replace(/<\/style>/gi, '')}</style>${bridge}</head><body>${htmlIn.value}<script>try{\n${jsIn.value.replace(/<\/script>/gi, '')}\n}catch(e){console.error(e.message)}<\/script></body></html>`;
    }

    function runSandbox() {
      consolePre.textContent = 'Console ready.';
      preview.srcdoc = buildDoc(true);
    }

    root.append(stack(
      el('div', { class: 'grid-2' }, field('HTML', htmlIn), field('CSS', cssIn)),
      field('JavaScript', jsIn),
      el('div', { class: 'toolbar' },
        runBtn,
        button('Clear console', () => { consolePre.textContent = 'Console ready.'; }),
        button('Download single .html', () => downloadText(buildDoc(false), 'sandbox.html', 'text/html;charset=utf-8'), { icon: 'download' }),
        button('Reset sample', () => { htmlIn.value = SAMPLE_HTML; cssIn.value = SAMPLE_CSS; jsIn.value = SAMPLE_JS; runSandbox(); })),
      preview,
      el('div', { class: 'stack' }, el('span', { class: 'field__label' }, 'Captured console output'), consolePre),
    ));

    runSandbox();
    return () => window.removeEventListener('message', onMessage);
  },
};
