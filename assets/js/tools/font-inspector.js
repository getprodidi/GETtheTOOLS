import { el } from '../lib/dom.js';
import { fileExt, fileStem, formatBytes } from '../lib/format.js';
import { button, codeBlock, field, fileDrop, notice, slider, stack, stats, textInput } from '../ui.js';

const PANGRAM = 'The quick brown fox jumps over 12 lazy dogs.';

function isFamilyLikelyInstalled(family) {
  const probe = 'mmmmmmmmmmlli1WW';
  const canvas = document.createElement('canvas');
  const ctx2d = canvas.getContext('2d');
  const bases = ['monospace', 'serif', 'sans-serif'];
  return bases.some((base) => {
    ctx2d.font = `72px ${base}`;
    const baseW = ctx2d.measureText(probe).width;
    ctx2d.font = `72px "${family.replace(/"/g, '\\"')}", ${base}`;
    return Math.abs(ctx2d.measureText(probe).width - baseW) > 0.5;
  });
}

export default {
  mount(root, ctx) {
    let activeFace = null;
    let activeFamily = 'Geist';
    let loadedFile = null;
    const state = { size: 32, weight: 400, tracking: 0, sample: PANGRAM };

    const familyIn = textInput(activeFamily, {
      placeholder: 'Installed family, e.g. Georgia or Segoe UI',
      onInput: () => {
        loadedFile = null;
        activeFamily = familyIn.value.trim() || 'Geist';
        updateStatusAndCss();
        paintSpecimen();
      },
    });
    const sizeSlider = slider({ label: 'Specimen size', min: 14, max: 96, step: 2, value: state.size, format: (v) => `${v} px`, onInput: (v) => { state.size = v; paintSpecimen(); } });
    const weightSlider = slider({ label: 'Font weight', min: 100, max: 900, step: 100, value: state.weight, format: (v) => String(v), onInput: (v) => { state.weight = v; paintSpecimen(); } });
    const trackSlider = slider({ label: 'Letter spacing', min: -0.06, max: 0.2, step: 0.01, value: state.tracking, format: (v) => `${v.toFixed(2)} em`, onInput: (v) => { state.tracking = v; paintSpecimen(); } });
    const sampleIn = textInput(state.sample, { placeholder: 'Preview sentence', onInput: () => { state.sample = sampleIn.value || PANGRAM; paintSpecimen(); } });

    const infoSlot = el('div');
    const warnSlot = el('div');
    const specimenBox = el('div', { class: 'panel stack' });
    const cssOut = codeBlock('');

    function measureMetrics(family) {
      const c = document.createElement('canvas');
      const cx = c.getContext('2d');
      cx.font = `${state.weight} 100px "${family.replace(/"/g, '\\"')}", sans-serif`;
      const cap = cx.measureText('H');
      const ex = cx.measureText('x');
      const capPx = cap.actualBoundingBoxAscent || 0;
      const exPx = ex.actualBoundingBoxAscent || 0;
      return {
        capRatio: capPx ? `${Math.round(capPx)}%` : 'Approx. 70%',
        xHeightRatio: exPx ? `${Math.round(exPx)}%` : 'Approx. 52%',
        widthM: `${Math.round(cx.measureText('M').width)} px / 100px`,
      };
    }

    function paintSpecimen() {
      const quoted = `"${activeFamily.replace(/"/g, '\\"')}", system-ui, sans-serif`;
      const baseStyle = {
        fontFamily: quoted,
        fontWeight: String(state.weight),
        letterSpacing: `${state.tracking}em`,
        overflowWrap: 'anywhere',
      };
      specimenBox.replaceChildren(
        el('p', { style: { ...baseStyle, fontSize: `${state.size}px`, lineHeight: '1.2' } }, state.sample),
        el('p', { style: { ...baseStyle, fontSize: '20px', lineHeight: '1.45', color: 'var(--ink-2)' } }, 'ABCDEFGHIJKLMNOPQRSTUVWXYZ abcdefghijklmnopqrstuvwxyz'),
        el('p', { style: { ...baseStyle, fontSize: '20px', lineHeight: '1.45', color: 'var(--ink-2)' } }, '0123456789 !@#$%^&*()-_=+[]{}.,:;?/"\''),
        el('p', { style: { ...baseStyle, fontSize: '16px', lineHeight: '1.6' } }, 'Browser typography stays crisp when headings, controls, and table numbers share predictable proportions across dense workspaces.'),
      );
    }

    function updateStatusAndCss() {
      warnSlot.replaceChildren();
      const metrics = measureMetrics(activeFamily);
      const installed = !loadedFile ? isFamilyLikelyInstalled(activeFamily) : true;
      infoSlot.replaceChildren(stats([
        ['Active family', activeFamily],
        ['Source', loadedFile ? `${formatBytes(loadedFile.size)} local file` : (installed ? 'Detected on device' : 'Fallback likely')],
        ['Est. cap height', metrics.capRatio],
        ['Est. x-height', metrics.xHeightRatio],
      ]));

      if (!loadedFile && !installed && activeFamily.toLowerCase() !== 'geist' && activeFamily.toLowerCase() !== 'geist mono') {
        warnSlot.replaceChildren(notice(`"${activeFamily}" measured identically to fallback system fonts; your device may not have this font installed.`, 'warn'));
      }

      const ext = loadedFile ? fileExt(loadedFile.name) : 'woff2';
      const fmtHint = ext === 'ttf' ? 'truetype' : ext === 'otf' ? 'opentype' : ext === 'woff' ? 'woff' : 'woff2';
      cssOut.pre.textContent = loadedFile
        ? `@font-face {\n  font-family: "${activeFamily}";\n  src: url("./${loadedFile.name}") format("${fmtHint}");\n  font-weight: 100 900;\n  font-display: swap;\n}\n\n.sample {\n  font-family: "${activeFamily}", system-ui, sans-serif;\n  font-size: ${state.size}px;\n  font-weight: ${state.weight};\n}`
        : `.sample {\n  font-family: "${activeFamily}", system-ui, sans-serif;\n  font-size: ${state.size}px;\n  font-weight: ${state.weight};\n  letter-spacing: ${state.tracking}em;\n}`;
    }

    async function loadFontFile(file) {
      warnSlot.replaceChildren();
      try {
        const stem = fileStem(file.name).replace(/[^A-Za-z0-9 _-]/g, ' ').trim() || 'Uploaded Font';
        const family = `GETtheTOOLS_${stem}`;
        const bytes = await file.arrayBuffer();
        const face = new FontFace(family, bytes);
        await face.load();
        if (activeFace) document.fonts.delete(activeFace);
        document.fonts.add(face);
        activeFace = face;
        loadedFile = file;
        activeFamily = family;
        familyIn.value = stem;
        updateStatusAndCss();
        paintSpecimen();
      } catch (err) {
        warnSlot.replaceChildren(notice(`${file.name} could not be loaded as a webfont (${err.message || err.name}).`, 'error'));
      }
    }

    ctx.onCleanup(() => {
      if (activeFace) document.fonts.delete(activeFace);
    });

    const drop = fileDrop({
      accept: '.ttf,.otf,.woff,.woff2,font/*',
      multiple: false,
      label: 'Drop a font file (.ttf, .otf, .woff, .woff2)',
      hint: 'Loads via FontFace API inside this tab only, or type an installed system font below.',
      onFiles: ([file]) => loadFontFile(file),
    });

    root.append(stack(
      drop.el,
      el('div', { class: 'options' },
        el('div', { class: 'grid-2' },
          field('Installed font family or loaded name', familyIn),
          field('Preview sentence', sampleIn)),
        el('div', { class: 'toolbar' },
          ['Geist', 'Geist Mono', 'Georgia', 'Consolas', 'Arial'].map((fam) => button(fam, () => {
            loadedFile = null;
            activeFamily = fam;
            familyIn.value = fam;
            updateStatusAndCss();
            paintSpecimen();
          }, { size: 'sm', class: 'chip' }))),
        sizeSlider,
        el('div', { class: 'grid-2' }, weightSlider, trackSlider)),
      infoSlot,
      warnSlot,
      specimenBox,
      field('@font-face & usage CSS', cssOut.el),
    ));

    updateStatusAndCss();
    paintSpecimen();
    if (ctx.files.length) loadFontFile(ctx.files[0]);
  },
};
