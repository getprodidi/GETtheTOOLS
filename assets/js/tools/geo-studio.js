import { el } from '../lib/dom.js';
import {
  SAMPLE_GEOJSON, SAMPLE_GPX, analyzeGeo, exportGeoFormat, parseGeoSource, simplifyFeatureCollection,
} from '../lib/geo.js';
import {
  button, copyWithToast, download, downloadText, pickFiles, select, slider, stats, textarea, toast,
} from '../ui.js';

export default {
  mount(root, ctx = {}) {
    let rawSource = ctx.text?.trim() || SAMPLE_GPX;
    let baseFc = null;
    let tolerance = 0;
    let exportFormat = 'geojson';

    const statusEl = el('div', { class: 'tool-status' }, 'Loaded sample GPX track. Drop .gpx, .geojson, .kml, or lat/lon .csv locally.');
    const statsWrap = el('div');
    const mapCanvas = el('canvas', { class: 'geo-canvas', width: 820, height: 390, 'aria-label': 'Local vector map canvas' });
    const elevCanvas = el('canvas', { class: 'geo-elev-canvas', width: 820, height: 150, 'aria-label': 'Elevation profile chart' });
    const outPre = el('pre', { class: 'output', style: 'max-height:13rem;' });

    const editor = textarea({
      value: rawSource,
      rows: 12,
      mono: true,
      placeholder: 'Paste GeoJSON, GPX, KML, or lat,lon CSV...',
      'aria-label': 'Geospatial source text',
      onInput: (e) => { rawSource = e.target.value; processSource(); },
    });
    editor.classList.add('latex-textarea');

    const simpSlider = slider({
      label: 'Douglas-Peucker simplify tolerance',
      min: 0,
      max: 0.01,
      step: 0.0005,
      value: 0,
      format: (v) => (Number(v) === 0 ? 'Off' : `${Number(v).toFixed(4)}°`),
      onInput: (v) => { tolerance = Number(v); renderCurrent(); },
    });

    function drawMap(fc, info) {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const rect = mapCanvas.getBoundingClientRect();
      const w = Math.max(300, Math.round(rect.width || 720));
      const h = Math.max(240, Math.round(rect.height || 360));
      mapCanvas.width = Math.round(w * dpr);
      mapCanvas.height = Math.round(h * dpr);
      const g = mapCanvas.getContext('2d');
      g.setTransform(dpr, 0, 0, dpr, 0, 0);

      const isLight = document.documentElement.dataset.theme === 'light';
      g.fillStyle = isLight ? '#ffffff' : '#0b0b0e';
      g.fillRect(0, 0, w, h);

      // Subtle coordinate graticule.
      g.strokeStyle = isLight ? 'rgba(11,11,14,0.07)' : 'rgba(255,255,255,0.06)';
      g.lineWidth = 1;
      for (let i = 1; i < 6; i++) {
        const x = (w / 6) * i;
        const y = (h / 6) * i;
        g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.moveTo(0, y); g.lineTo(w, y); g.stroke();
      }

      if (!info.bounds) {
        g.fillStyle = isLight ? '#5c5c66' : '#9a9aa8';
        g.font = '13px system-ui, sans-serif';
        g.fillText('No coordinates to project.', 20, 32);
        return;
      }

      const { minLon, maxLon, minLat, maxLat } = info.bounds;
      const midLatRad = (((minLat + maxLat) / 2) * Math.PI) / 180;
      const lonScale = Math.max(0.2, Math.cos(midLatRad));
      const spanX = Math.max(1e-5, (maxLon - minLon) * lonScale);
      const spanY = Math.max(1e-5, maxLat - minLat);
      const pad = 34;
      const scale = Math.min((w - pad * 2) / spanX, (h - pad * 2) / spanY);
      const offX = (w - spanX * scale) / 2;
      const offY = (h - spanY * scale) / 2;

      const proj = ([lon, lat]) => [
        offX + (lon - minLon) * lonScale * scale,
        h - offY - (lat - minLat) * scale,
      ];

      const strokeTrack = isLight ? '#111115' : '#38bdf8';
      const fillPoly = isLight ? 'rgba(17,17,21,0.10)' : 'rgba(56,189,248,0.14)';
      const ptFill = isLight ? '#047857' : '#34d399';
      const txtCol = isLight ? '#111115' : '#f4f4f6';

      const drawPath = (coords, close = false) => {
        if (!coords?.length) return;
        g.beginPath();
        coords.forEach((c, idx) => {
          const [px, py] = proj(c);
          if (idx === 0) g.moveTo(px, py); else g.lineTo(px, py);
        });
        if (close) { g.closePath(); g.fillStyle = fillPoly; g.fill(); }
        g.strokeStyle = strokeTrack;
        g.lineWidth = 2.4;
        g.stroke();
      };

      for (const f of fc.features || []) {
        const geom = f.geometry;
        if (!geom) continue;
        if (geom.type === 'LineString') drawPath(geom.coordinates, false);
        else if (geom.type === 'MultiLineString') geom.coordinates.forEach((c) => drawPath(c, false));
        else if (geom.type === 'Polygon') geom.coordinates.forEach((c) => drawPath(c, true));
        else if (geom.type === 'MultiPolygon') geom.coordinates.forEach((p) => p.forEach((c) => drawPath(c, true)));
      }

      for (const f of fc.features || []) {
        if (f.geometry?.type !== 'Point') continue;
        const [px, py] = proj(f.geometry.coordinates);
        g.beginPath();
        g.arc(px, py, 5, 0, Math.PI * 2);
        g.fillStyle = ptFill;
        g.fill();
        g.strokeStyle = isLight ? '#ffffff' : '#0b0b0e';
        g.lineWidth = 1.5;
        g.stroke();
        if (f.properties?.name) {
          g.fillStyle = txtCol;
          g.font = '600 11.5px system-ui, sans-serif';
          g.fillText(f.properties.name, px + 8, py + 4);
        }
      }
    }

    function drawElevation(profile) {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const rect = elevCanvas.getBoundingClientRect();
      const w = Math.max(300, Math.round(rect.width || 720));
      const h = Math.max(120, Math.round(rect.height || 140));
      elevCanvas.width = Math.round(w * dpr);
      elevCanvas.height = Math.round(h * dpr);
      const g = elevCanvas.getContext('2d');
      g.setTransform(dpr, 0, 0, dpr, 0, 0);

      const isLight = document.documentElement.dataset.theme === 'light';
      g.fillStyle = isLight ? '#f6f6f8' : '#111115';
      g.fillRect(0, 0, w, h);

      if (profile.length < 2) {
        g.fillStyle = isLight ? '#5c5c66' : '#9a9aa8';
        g.font = '12px ui-monospace, monospace';
        g.fillText('No elevation (z / <ele>) values found in this track.', 16, h / 2 + 4);
        return;
      }

      const maxD = Math.max(1e-4, profile[profile.length - 1].distKm);
      const eles = profile.map((p) => p.ele);
      const minE = Math.min(...eles);
      const maxE = Math.max(...eles);
      const spanE = Math.max(1, maxE - minE);
      const padL = 48, padR = 16, padT = 18, padB = 24;
      const toX = (d) => padL + (d / maxD) * (w - padL - padR);
      const toY = (e) => h - padB - ((e - minE) / spanE) * (h - padT - padB);

      g.beginPath();
      profile.forEach((p, idx) => {
        const x = toX(p.distKm);
        const y = toY(p.ele);
        if (idx === 0) g.moveTo(x, y); else g.lineTo(x, y);
      });
      g.lineTo(toX(maxD), h - padB);
      g.lineTo(padL, h - padB);
      g.closePath();
      g.fillStyle = isLight ? 'rgba(17,17,21,0.12)' : 'rgba(52,211,153,0.16)';
      g.fill();

      g.beginPath();
      profile.forEach((p, idx) => {
        const x = toX(p.distKm);
        const y = toY(p.ele);
        if (idx === 0) g.moveTo(x, y); else g.lineTo(x, y);
      });
      g.strokeStyle = isLight ? '#111115' : '#34d399';
      g.lineWidth = 2;
      g.stroke();

      g.fillStyle = isLight ? '#5c5c66' : '#9a9aa8';
      g.font = '11px ui-monospace, monospace';
      g.fillText(`${Math.round(maxE)}m`, 6, padT + 4);
      g.fillText(`${Math.round(minE)}m`, 6, h - padB);
      g.fillText(`0 km`, padL, h - 6);
      g.fillText(`${maxD.toFixed(2)} km`, w - padR - 54, h - 6);
    }

    function renderCurrent() {
      if (!baseFc) return;
      const fc = simplifyFeatureCollection(baseFc, tolerance);
      const info = analyzeGeo(fc);
      drawMap(fc, info);
      drawElevation(info.profile);
      statsWrap.replaceChildren(stats([
        ['Features', String(info.featureCount)],
        ['Points', info.pointCount.toLocaleString()],
        ['Distance', `${info.totalKm.toFixed(2)} km`],
        ['Elev. gain', `+${Math.round(info.elevGain)} m`],
        ['Elev. loss', `-${Math.round(info.elevLoss)} m`],
        ['Peak / Min', info.maxEle !== null ? `${Math.round(info.maxEle)} / ${Math.round(info.minEle)} m` : 'n/a'],
      ]));
      outPre.textContent = exportGeoFormat(fc, exportFormat);
    }

    function processSource() {
      try {
        const { format, fc } = parseGeoSource(rawSource);
        baseFc = fc;
        renderCurrent();
        statusEl.textContent = `Parsed ${format.toUpperCase()} (${fc.features.length} features). Zero external map tiles used.`;
        statusEl.className = 'tool-status is-ok';
      } catch (err) {
        statusEl.textContent = err.message;
        statusEl.className = 'tool-status is-error';
      }
    }

    const topBar = el('div', { class: 'studio__bar' },
      button('Open file', async () => {
        const [f] = await pickFiles({ accept: '.gpx,.geojson,.json,.kml,.csv,text/*' });
        if (!f) return;
        rawSource = await f.text();
        editor.value = rawSource;
        processSource();
      }, { variant: 'primary', size: 'sm', icon: 'upload' }),
      button('Sample GPX', () => { rawSource = SAMPLE_GPX; editor.value = rawSource; processSource(); }, { size: 'sm' }),
      button('Sample GeoJSON', () => { rawSource = SAMPLE_GEOJSON; editor.value = rawSource; processSource(); }, { size: 'sm' }),
      select(
        [['geojson', 'Convert: GeoJSON'], ['gpx', 'Convert: GPX'], ['kml', 'Convert: KML'], ['csv', 'Convert: CSV']],
        exportFormat,
        (v) => { exportFormat = v; renderCurrent(); },
        { 'aria-label': 'Export format' },
      ),
      button('Copy output', () => copyWithToast(outPre.textContent), { size: 'sm', icon: 'copy' }),
      button('Download converted', () => {
        const ext = exportFormat;
        downloadText(outPre.textContent, `track.${ext}`);
        toast(`Downloaded track.${ext}`);
      }, { size: 'sm', icon: 'download' }),
      button('Save map PNG', () => {
        mapCanvas.toBlob((blob) => { if (blob) { download(blob, 'vector-map.png'); toast('Saved PNG map'); } }, 'image/png');
      }, { size: 'sm', icon: 'download' }),
    );

    const grid = el('div', { class: 'mmd-ide' },
      el('div', { class: 'latex-editor-pane' },
        el('div', { class: 'latex-editor-head' }, el('span', { class: 'latex-editor__file' }, 'Source (GPX / GeoJSON / KML / CSV)')),
        el('div', { class: 'latex-editor-body' }, editor),
        el('div', { style: 'padding:10px 12px;border-top:1px solid var(--line);' }, simpSlider),
      ),
      el('div', { class: 'latex-preview-pane', style: 'padding:12px;gap:10px;' },
        mapCanvas,
        elevCanvas,
        outPre,
      ),
    );

    const shell = el('div', { class: 'studio' }, topBar, grid);
    root.replaceChildren(el('div', { class: 'stack' }, shell, statsWrap, statusEl));

    if (ctx.files?.[0]) {
      ctx.files[0].text().then((t) => { rawSource = t; editor.value = t; processSource(); });
    } else {
      processSource();
    }

    const onResize = () => renderCurrent();
    window.addEventListener('resize', onResize);
    const themeObs = new MutationObserver(renderCurrent);
    themeObs.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    return () => {
      window.removeEventListener('resize', onResize);
      themeObs.disconnect();
    };
  },
};
