import { el } from '../lib/dom.js';
import { createSampleMesh, parseGltfOrGlb, parseObjText, parseStlBuffer } from '../lib/mesh3d.js';
import { button, download, pickFiles, select, stats, toast } from '../ui.js';

function mat4Perspective(fovRad, aspect, near, far) {
  const f = 1 / Math.tan(fovRad / 2);
  const nf = 1 / (near - far);
  return new Float32Array([
    f / aspect, 0, 0, 0,
    0, f, 0, 0,
    0, 0, (far + near) * nf, -1,
    0, 0, (2 * far * near) * nf, 0,
  ]);
}

function mat4Mul(a, b) {
  const out = new Float32Array(16);
  for (let c = 0; c < 4; c++) {
    for (let r = 0; r < 4; r++) {
      out[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
    }
  }
  return out;
}

function mat4LookAt(eye, target, up) {
  let zx = eye[0] - target[0], zy = eye[1] - target[1], zz = eye[2] - target[2];
  let zl = Math.hypot(zx, zy, zz) || 1;
  zx /= zl; zy /= zl; zz /= zl;
  let xx = up[1] * zz - up[2] * zy, xy = up[2] * zx - up[0] * zz, xz = up[0] * zy - up[1] * zx;
  let xl = Math.hypot(xx, xy, xz) || 1;
  xx /= xl; xy /= xl; xz /= xl;
  const yx = zy * xz - zz * xy, yy = zz * xx - zx * xz, yz = zx * xy - zy * xx;
  return new Float32Array([
    xx, yx, zx, 0,
    xy, yy, zy, 0,
    xz, yz, zz, 0,
    -(xx * eye[0] + xy * eye[1] + xz * eye[2]),
    -(yx * eye[0] + yy * eye[1] + yz * eye[2]),
    -(zx * eye[0] + zy * eye[1] + zz * eye[2]),
    1,
  ]);
}

function createGlProgram(gl, vsSrc, fsSrc) {
  const compile = (type, src) => {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh));
    return sh;
  };
  const prog = gl.createProgram();
  gl.attachShader(prog, compile(gl.VERTEX_SHADER, vsSrc));
  gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, fsSrc));
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
  return prog;
}

export default {
  mount(root, ctx = {}) {
    let mesh = createSampleMesh('torus');
    let shading = 'chrome'; // 'chrome' | 'normals' | 'wireframe'
    let unitScale = 1; // 1 = mm, 0.1 = cm
    let yaw = 0.65;
    let pitch = 0.42;
    let dist = 2.6;
    let dragging = false;
    let lastPtr = null;

    const statusEl = el('div', { class: 'tool-status' }, 'Drag to orbit 3D model, scroll wheel to zoom. Drop .stl, .obj, .glb, or .gltf anytime.');
    const metricsBox = el('div', { class: 'm3d-metrics' });
    const canvas = el('canvas', { class: 'm3d-canvas', width: 960, height: 560, 'aria-label': 'Interactive 3D model viewport' });

    const gl = canvas.getContext('webgl', { preserveDrawingBuffer: true, antialias: true, alpha: true });
    let prog = null;
    let posBuf = null;
    let normBuf = null;
    let wireBuf = null;
    let wireCount = 0;

    if (gl) {
      const vs = `
        attribute vec3 aPos;
        attribute vec3 aNorm;
        uniform mat4 uMvp;
        uniform vec3 uCenter;
        uniform float uNormScale;
        varying vec3 vNorm;
        void main() {
          vec3 p = (aPos - uCenter) * uNormScale;
          vNorm = aNorm;
          gl_Position = uMvp * vec4(p, 1.0);
        }`;
      const fs = `
        precision mediump float;
        varying vec3 vNorm;
        uniform int uMode;
        void main() {
          vec3 n = normalize(vNorm);
          if (uMode == 1) {
            gl_FragColor = vec4(n * 0.5 + 0.5, 1.0);
            return;
          }
          if (uMode == 2) {
            gl_FragColor = vec4(0.86, 0.88, 0.92, 0.92);
            return;
          }
          vec3 l1 = normalize(vec3(0.55, 0.85, 0.72));
          vec3 l2 = normalize(vec3(-0.7, -0.35, -0.5));
          float d1 = max(dot(n, l1), 0.0);
          float d2 = max(dot(n, l2), 0.0) * 0.35;
          float spec = pow(max(dot(reflect(-l1, n), vec3(0.0, 0.0, 1.0)), 0.0), 28.0) * 0.45;
          vec3 base = vec3(0.76, 0.78, 0.83);
          vec3 col = base * (0.20 + d1 * 0.75 + d2) + vec3(spec);
          gl_FragColor = vec4(col, 1.0);
        }`;
      prog = createGlProgram(gl, vs, fs);
      posBuf = gl.createBuffer();
      normBuf = gl.createBuffer();
      wireBuf = gl.createBuffer();
    }

    function uploadMesh() {
      if (gl && prog) {
        gl.bindBuffer(gl.ARRAY_BUFFER, posBuf);
        gl.bufferData(gl.ARRAY_BUFFER, mesh.positions, gl.STATIC_DRAW);
        gl.bindBuffer(gl.ARRAY_BUFFER, normBuf);
        gl.bufferData(gl.ARRAY_BUFFER, mesh.normals, gl.STATIC_DRAW);

        // Build wireframe segments (capped at 40k triangles for instant interactivity).
        const maxTri = Math.min(mesh.triangles, 40000);
        const lines = new Float32Array(maxTri * 18);
        for (let i = 0; i < maxTri; i++) {
          const s = i * 9;
          const d = i * 18;
          lines[d] = mesh.positions[s]; lines[d + 1] = mesh.positions[s + 1]; lines[d + 2] = mesh.positions[s + 2];
          lines[d + 3] = mesh.positions[s + 3]; lines[d + 4] = mesh.positions[s + 4]; lines[d + 5] = mesh.positions[s + 5];
          lines[d + 6] = mesh.positions[s + 3]; lines[d + 7] = mesh.positions[s + 4]; lines[d + 8] = mesh.positions[s + 5];
          lines[d + 9] = mesh.positions[s + 6]; lines[d + 10] = mesh.positions[s + 7]; lines[d + 11] = mesh.positions[s + 8];
          lines[d + 12] = mesh.positions[s + 6]; lines[d + 13] = mesh.positions[s + 7]; lines[d + 14] = mesh.positions[s + 8];
          lines[d + 15] = mesh.positions[s]; lines[d + 16] = mesh.positions[s + 1]; lines[d + 17] = mesh.positions[s + 2];
        }
        wireCount = maxTri * 6;
        gl.bindBuffer(gl.ARRAY_BUFFER, wireBuf);
        gl.bufferData(gl.ARRAY_BUFFER, lines, gl.STATIC_DRAW);
      }
      updateMetrics();
      renderFrame();
    }

    function updateMetrics() {
      const unit = unitScale === 1 ? 'mm' : 'cm';
      const s = mesh.bounds.size.map((v) => (v * unitScale).toFixed(2));
      const volCm3 = (mesh.volume / 1000).toFixed(2);
      const areaCm2 = (mesh.surfaceArea / 100).toFixed(2);
      metricsBox.replaceChildren(stats([
        ['File', mesh.name],
        ['Triangles', mesh.triangles.toLocaleString()],
        ['Vertices', mesh.vertices.toLocaleString()],
        [`Size (${unit})`, `${s[0]} x ${s[1]} x ${s[2]}`],
        ['Est. volume', `${volCm3} cm³`],
        ['Surface area', `${areaCm2} cm²`],
      ]));
    }

    function renderFallback2D() {
      const ctx2 = canvas.getContext('2d');
      if (!ctx2) return;
      const w = canvas.width, h = canvas.height;
      ctx2.clearRect(0, 0, w, h);
      ctx2.fillStyle = '#0b0b0e';
      ctx2.fillRect(0, 0, w, h);
      ctx2.strokeStyle = '#d4d6de';
      ctx2.lineWidth = 1;
      const [cx, cy, cz] = mesh.bounds.center;
      const sc = (Math.min(w, h) * 0.36) / mesh.bounds.radius;
      const cyaw = Math.cos(yaw), syaw = Math.sin(yaw);
      const cp = Math.cos(pitch), sp = Math.sin(pitch);
      const proj = (x, y, z) => {
        const rx = (x - cx) * cyaw - (z - cz) * syaw;
        const rz1 = (x - cx) * syaw + (z - cz) * cyaw;
        const ry = (y - cy) * cp - rz1 * sp;
        return [w / 2 + rx * sc, h / 2 - ry * sc];
      };
      ctx2.beginPath();
      const step = Math.max(1, Math.floor(mesh.triangles / 2500));
      for (let i = 0; i < mesh.triangles; i += step) {
        const o = i * 9;
        const p1 = proj(mesh.positions[o], mesh.positions[o + 1], mesh.positions[o + 2]);
        const p2 = proj(mesh.positions[o + 3], mesh.positions[o + 4], mesh.positions[o + 5]);
        const p3 = proj(mesh.positions[o + 6], mesh.positions[o + 7], mesh.positions[o + 8]);
        ctx2.moveTo(p1[0], p1[1]); ctx2.lineTo(p2[0], p2[1]); ctx2.lineTo(p3[0], p3[1]); ctx2.closePath();
      }
      ctx2.stroke();
    }

    function renderFrame(transparentBg = false) {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const rect = canvas.getBoundingClientRect();
      const w = Math.max(300, Math.round((rect.width || 800) * dpr));
      const h = Math.max(260, Math.round((rect.height || 480) * dpr));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      if (!gl || !prog) { renderFallback2D(); return; }

      gl.viewport(0, 0, w, h);
      const isLight = document.documentElement.dataset.theme === 'light';
      if (transparentBg) gl.clearColor(0, 0, 0, 0);
      else if (isLight) gl.clearColor(0.95, 0.95, 0.97, 1);
      else gl.clearColor(0.043, 0.043, 0.055, 1);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.enable(gl.DEPTH_TEST);

      const eye = [
        dist * Math.cos(pitch) * Math.sin(yaw),
        dist * Math.sin(pitch),
        dist * Math.cos(pitch) * Math.cos(yaw),
      ];
      const proj = mat4Perspective(Math.PI / 4, w / h, 0.05, 50);
      const view = mat4LookAt(eye, [0, 0, 0], [0, 1, 0]);
      const mvp = mat4Mul(proj, view);

      gl.useProgram(prog);
      gl.uniformMatrix4fv(gl.getUniformLocation(prog, 'uMvp'), false, mvp);
      gl.uniform3fv(gl.getUniformLocation(prog, 'uCenter'), mesh.bounds.center);
      gl.uniform1f(gl.getUniformLocation(prog, 'uNormScale'), 1 / mesh.bounds.radius);

      const aPos = gl.getAttribLocation(prog, 'aPos');
      const aNorm = gl.getAttribLocation(prog, 'aNorm');
      const uMode = gl.getUniformLocation(prog, 'uMode');

      if (shading === 'wireframe') {
        gl.uniform1i(uMode, 2);
        gl.bindBuffer(gl.ARRAY_BUFFER, wireBuf);
        gl.enableVertexAttribArray(aPos);
        gl.vertexAttribPointer(aPos, 3, gl.FLOAT, false, 0, 0);
        gl.disableVertexAttribArray(aNorm);
        gl.drawArrays(gl.LINES, 0, wireCount);
      } else {
        gl.uniform1i(uMode, shading === 'normals' ? 1 : 0);
        gl.bindBuffer(gl.ARRAY_BUFFER, posBuf);
        gl.enableVertexAttribArray(aPos);
        gl.vertexAttribPointer(aPos, 3, gl.FLOAT, false, 0, 0);
        gl.bindBuffer(gl.ARRAY_BUFFER, normBuf);
        gl.enableVertexAttribArray(aNorm);
        gl.vertexAttribPointer(aNorm, 3, gl.FLOAT, false, 0, 0);
        gl.drawArrays(gl.TRIANGLES, 0, mesh.vertices);
      }
    }

    async function loadFile(file) {
      if (!file) return;
      try {
        const lower = file.name.toLowerCase();
        const buf = await file.arrayBuffer();
        if (lower.endsWith('.stl')) mesh = parseStlBuffer(buf, file.name);
        else if (lower.endsWith('.obj')) mesh = parseObjText(new TextDecoder().decode(buf), file.name);
        else if (lower.endsWith('.glb') || lower.endsWith('.gltf')) mesh = parseGltfOrGlb(buf, file.name);
        else throw new Error('Unsupported format. Open a .stl, .obj, .glb, or .gltf file.');
        yaw = 0.65; pitch = 0.42; dist = 2.6;
        uploadMesh();
        statusEl.textContent = `Loaded ${file.name} (${mesh.triangles.toLocaleString()} triangles).`;
        statusEl.className = 'tool-status is-ok';
      } catch (err) {
        statusEl.textContent = err.message;
        statusEl.className = 'tool-status is-error';
        toast(err.message, 'error');
      }
    }

    canvas.addEventListener('pointerdown', (e) => {
      dragging = true;
      lastPtr = { x: e.clientX, y: e.clientY };
      canvas.setPointerCapture(e.pointerId);
    });
    canvas.addEventListener('pointermove', (e) => {
      if (!dragging || !lastPtr) return;
      yaw -= (e.clientX - lastPtr.x) * 0.008;
      pitch = Math.max(-1.45, Math.min(1.45, pitch + (e.clientY - lastPtr.y) * 0.008));
      lastPtr = { x: e.clientX, y: e.clientY };
      renderFrame();
    });
    canvas.addEventListener('pointerup', () => { dragging = false; lastPtr = null; });
    canvas.addEventListener('wheel', (e) => {
      e.preventDefault();
      dist = Math.max(1.2, Math.min(8, dist * (e.deltaY > 0 ? 1.1 : 0.91)));
      renderFrame();
    }, { passive: false });

    const topBar = el('div', { class: 'studio__bar' },
      button('Open 3D file', async () => {
        const [f] = await pickFiles({ accept: '.stl,.obj,.glb,.gltf' });
        if (f) loadFile(f);
      }, { variant: 'primary', size: 'sm', icon: 'upload' }),
      select(
        [['torus', 'Sample: Torus knot'], ['gear', 'Sample: Spur gear'], ['cube', 'Sample: 20mm calibration cube']],
        'torus',
        (k) => { mesh = createSampleMesh(k); uploadMesh(); },
        { 'aria-label': 'Sample 3D model' },
      ),
      select(
        [['chrome', 'Shading: Chrome lit'], ['normals', 'Shading: Surface normals'], ['wireframe', 'Shading: Wireframe']],
        shading,
        (val) => { shading = val; renderFrame(); },
        { 'aria-label': '3D shading mode' },
      ),
      select(
        [['1', 'Units: mm'], ['0.1', 'Units: cm']],
        '1',
        (val) => { unitScale = Number(val); updateMetrics(); },
        { 'aria-label': 'Dimension units' },
      ),
      button('Reset camera', () => { yaw = 0.65; pitch = 0.42; dist = 2.6; renderFrame(); }, { size: 'sm' }),
      button('Snapshot PNG', () => {
        renderFrame(true);
        canvas.toBlob((blob) => {
          renderFrame(false);
          if (blob) { download(blob, `${mesh.name.replace(/\.[^.]+$/, '')}-snapshot.png`); toast('Saved transparent PNG snapshot'); }
        }, 'image/png');
      }, { size: 'sm', icon: 'download' }),
    );

    const shell = el('div', { class: 'studio' },
      topBar,
      el('div', { class: 'm3d-stage' }, canvas),
    );
    root.replaceChildren(el('div', { class: 'stack' }, shell, metricsBox, statusEl));

    if (ctx.files?.[0]) loadFile(ctx.files[0]);
    else uploadMesh();

    const onResize = () => renderFrame();
    window.addEventListener('resize', onResize);
    const themeObs = new MutationObserver(() => renderFrame());
    themeObs.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    return () => {
      window.removeEventListener('resize', onResize);
      themeObs.disconnect();
    };
  },
};
