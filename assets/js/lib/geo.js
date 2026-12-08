// Pure-JS GeoJSON, GPX, KML, and CSV parser, converter, elevation/distance analyzer,
// Douglas-Peucker simplifier, and local vector SVG map renderer (zero external tile requests).

export const SAMPLE_GPX = `<?xml version="1.0" encoding="UTF-8"?>
<gpx version="1.1" creator="GETtheTOOLS">
  <metadata><name>Sembalun Ridge Morning Trek</name></metadata>
  <wpt lat="-8.3742" lon="116.5331"><ele>1180</ele><name>Trailhead Gate</name></wpt>
  <wpt lat="-8.3955" lon="116.4970"><ele>2639</ele><name>Crater Rim Camp</name></wpt>
  <trk><name>Ridge Ascent</name><trkseg>
    <trkpt lat="-8.3742" lon="116.5331"><ele>1180</ele></trkpt>
    <trkpt lat="-8.3775" lon="116.5270"><ele>1310</ele></trkpt>
    <trkpt lat="-8.3810" lon="116.5205"><ele>1495</ele></trkpt>
    <trkpt lat="-8.3848" lon="116.5150"><ele>1720</ele></trkpt>
    <trkpt lat="-8.3882" lon="116.5092"><ele>1980</ele></trkpt>
    <trkpt lat="-8.3910" lon="116.5041"><ele>2240</ele></trkpt>
    <trkpt lat="-8.3935" lon="116.5002"><ele>2470</ele></trkpt>
    <trkpt lat="-8.3955" lon="116.4970"><ele>2639</ele></trkpt>
    <trkpt lat="-8.3988" lon="116.4910"><ele>2585</ele></trkpt>
    <trkpt lat="-8.4021" lon="116.4865"><ele>2790</ele></trkpt>
  </trkseg></trk>
</gpx>`;

export const SAMPLE_GEOJSON = JSON.stringify({
  type: 'FeatureCollection',
  features: [
    {
      type: 'Feature',
      properties: { name: 'Central Corridor Line' },
      geometry: {
        type: 'LineString',
        coordinates: [
          [106.8229, -6.1754, 12],
          [106.8235, -6.1865, 14],
          [106.8219, -6.1995, 16],
          [106.8194, -6.2112, 18],
          [106.8111, -6.2244, 21],
          [106.8024, -6.2358, 25],
          [106.7981, -6.2442, 28],
        ],
      },
    },
    {
      type: 'Feature',
      properties: { name: 'Monument Station' },
      geometry: { type: 'Point', coordinates: [106.8229, -6.1754, 12] },
    },
    {
      type: 'Feature',
      properties: { name: 'South Hub' },
      geometry: { type: 'Point', coordinates: [106.7981, -6.2442, 28] },
    },
  ],
}, null, 2);

export function haversineKm(lat1, lon1, lat2, lon2) {
  const R = 6371.0088;
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function parseGpx(text) {
  const features = [];
  const wptRe = /<wpt\b[^>]*lat=["']([^"']+)["'][^>]*lon=["']([^"']+)["'][^>]*>([\s\S]*?)<\/wpt>/gi;
  let m;
  while ((m = wptRe.exec(text)) !== null) {
    const lat = Number(m[1]), lon = Number(m[2]);
    const eleM = m[3].match(/<ele>([^<]+)<\/ele>/i);
    const nameM = m[3].match(/<name>([^<]+)<\/name>/i);
    const coords = eleM ? [lon, lat, Number(eleM[1])] : [lon, lat];
    features.push({ type: 'Feature', properties: { name: nameM ? nameM[1].trim() : 'Waypoint' }, geometry: { type: 'Point', coordinates: coords } });
  }

  const segRe = /<trkseg>([\s\S]*?)<\/trkseg>/gi;
  let segIdx = 0;
  while ((m = segRe.exec(text)) !== null) {
    const pts = [];
    const ptRe = /<trkpt\b[^>]*lat=["']([^"']+)["'][^>]*lon=["']([^"']+)["'][^>]*>([\s\S]*?)<\/trkpt>|<trkpt\b[^>]*lat=["']([^"']+)["'][^>]*lon=["']([^"']+)["'][^>]*\/>/gi;
    let pm;
    while ((pm = ptRe.exec(m[1])) !== null) {
      const lat = Number(pm[1] ?? pm[4]);
      const lon = Number(pm[2] ?? pm[5]);
      const body = pm[3] || '';
      const eleM = body.match(/<ele>([^<]+)<\/ele>/i);
      pts.push(eleM ? [lon, lat, Number(eleM[1])] : [lon, lat]);
    }
    if (pts.length >= 2) {
      segIdx++;
      features.push({ type: 'Feature', properties: { name: `Track ${segIdx}` }, geometry: { type: 'LineString', coordinates: pts } });
    }
  }
  return { type: 'FeatureCollection', features };
}

function parseKml(text) {
  const features = [];
  const pmRe = /<Placemark\b[^>]*>([\s\S]*?)<\/Placemark>/gi;
  let m;
  while ((m = pmRe.exec(text)) !== null) {
    const body = m[1];
    const nameM = body.match(/<name>([\s\S]*?)<\/name>/i);
    const name = nameM ? nameM[1].replace(/<!\[CDATA\[|\]\]>/g, '').trim() : 'Feature';
    const coordM = body.match(/<coordinates>([\s\S]*?)<\/coordinates>/i);
    if (!coordM) continue;
    const coords = coordM[1].trim().split(/\s+/).map((tok) => {
      const p = tok.split(',').map(Number);
      return p.length >= 3 && Number.isFinite(p[2]) ? [p[0], p[1], p[2]] : [p[0], p[1]];
    }).filter((c) => Number.isFinite(c[0]) && Number.isFinite(c[1]));
    if (!coords.length) continue;
    if (/<Polygon\b/i.test(body)) {
      features.push({ type: 'Feature', properties: { name }, geometry: { type: 'Polygon', coordinates: [coords] } });
    } else if (coords.length === 1 || /<Point\b/i.test(body)) {
      features.push({ type: 'Feature', properties: { name }, geometry: { type: 'Point', coordinates: coords[0] } });
    } else {
      features.push({ type: 'Feature', properties: { name }, geometry: { type: 'LineString', coordinates: coords } });
    }
  }
  return { type: 'FeatureCollection', features };
}

function parseCsvGeo(text) {
  const lines = text.trim().split(/\r?\n/).filter(Boolean);
  if (lines.length < 2) throw new Error('CSV needs a header row and at least one coordinate row');
  const headers = lines[0].split(',').map((h) => h.trim().toLowerCase());
  const latIdx = headers.findIndex((h) => /^lat/.test(h));
  const lonIdx = headers.findIndex((h) => /^lon|^lng/.test(h));
  const eleIdx = headers.findIndex((h) => /^ele|^alt/.test(h));
  const nameIdx = headers.findIndex((h) => /^name|^label|^title/.test(h));
  if (latIdx === -1 || lonIdx === -1) throw new Error('CSV must include lat and lon/lng columns');
  const pts = [];
  const features = [];
  for (let i = 1; i < lines.length; i++) {
    const cols = lines[i].split(',').map((c) => c.trim());
    const lat = Number(cols[latIdx]);
    const lon = Number(cols[lonIdx]);
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
    const ele = eleIdx !== -1 && cols[eleIdx] !== '' ? Number(cols[eleIdx]) : undefined;
    const coord = Number.isFinite(ele) ? [lon, lat, ele] : [lon, lat];
    pts.push(coord);
    if (nameIdx !== -1 && cols[nameIdx]) {
      features.push({ type: 'Feature', properties: { name: cols[nameIdx] }, geometry: { type: 'Point', coordinates: coord } });
    }
  }
  if (pts.length >= 2) {
    features.unshift({ type: 'Feature', properties: { name: 'CSV Track' }, geometry: { type: 'LineString', coordinates: pts } });
  }
  return { type: 'FeatureCollection', features };
}

export function parseGeoSource(rawText) {
  const text = String(rawText || '').trim();
  if (!text) throw new Error('Input is empty');
  if (text.startsWith('{') || text.startsWith('[')) {
    const parsed = JSON.parse(text);
    if (parsed.type === 'FeatureCollection') return { format: 'geojson', fc: parsed };
    if (parsed.type === 'Feature') return { format: 'geojson', fc: { type: 'FeatureCollection', features: [parsed] } };
    if (parsed.type && parsed.coordinates) {
      return { format: 'geojson', fc: { type: 'FeatureCollection', features: [{ type: 'Feature', properties: {}, geometry: parsed }] } };
    }
    throw new Error('Unrecognized GeoJSON structure');
  }
  if (/<gpx\b/i.test(text)) return { format: 'gpx', fc: parseGpx(text) };
  if (/<kml\b/i.test(text)) return { format: 'kml', fc: parseKml(text) };
  return { format: 'csv', fc: parseCsvGeo(text) };
}

function perpDist(pt, a, b) {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  if (dx === 0 && dy === 0) return Math.hypot(pt[0] - a[0], pt[1] - a[1]);
  const t = Math.max(0, Math.min(1, ((pt[0] - a[0]) * dx + (pt[1] - a[1]) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(pt[0] - (a[0] + t * dx), pt[1] - (a[1] + t * dy));
}

export function simplifyCoords(coords, toleranceDeg = 0) {
  if (!toleranceDeg || coords.length <= 2) return coords;
  let maxD = 0;
  let idx = 0;
  const end = coords.length - 1;
  for (let i = 1; i < end; i++) {
    const d = perpDist(coords[i], coords[0], coords[end]);
    if (d > maxD) { maxD = d; idx = i; }
  }
  if (maxD > toleranceDeg) {
    const left = simplifyCoords(coords.slice(0, idx + 1), toleranceDeg);
    const right = simplifyCoords(coords.slice(idx), toleranceDeg);
    return [...left.slice(0, -1), ...right];
  }
  return [coords[0], coords[end]];
}

export function simplifyFeatureCollection(fc, toleranceDeg = 0) {
  if (!toleranceDeg) return fc;
  return {
    type: 'FeatureCollection',
    features: (fc.features || []).map((f) => {
      if (f.geometry?.type === 'LineString') {
        return { ...f, geometry: { ...f.geometry, coordinates: simplifyCoords(f.geometry.coordinates, toleranceDeg) } };
      }
      if (f.geometry?.type === 'MultiLineString') {
        return { ...f, geometry: { ...f.geometry, coordinates: f.geometry.coordinates.map((c) => simplifyCoords(c, toleranceDeg)) } };
      }
      return f;
    }),
  };
}

export function analyzeGeo(fc) {
  let minLon = Infinity, maxLon = -Infinity, minLat = Infinity, maxLat = -Infinity;
  let totalKm = 0;
  let elevGain = 0;
  let elevLoss = 0;
  let minEle = Infinity;
  let maxEle = -Infinity;
  let pointCount = 0;
  const profile = [];

  const touch = (c) => {
    if (!Array.isArray(c) || c.length < 2) return;
    minLon = Math.min(minLon, c[0]); maxLon = Math.max(maxLon, c[0]);
    minLat = Math.min(minLat, c[1]); maxLat = Math.max(maxLat, c[1]);
    pointCount++;
    if (Number.isFinite(c[2])) {
      minEle = Math.min(minEle, c[2]);
      maxEle = Math.max(maxEle, c[2]);
    }
  };

  const walkLine = (coords) => {
    for (let i = 0; i < coords.length; i++) {
      const c = coords[i];
      touch(c);
      if (i > 0) {
        const prev = coords[i - 1];
        totalKm += haversineKm(prev[1], prev[0], c[1], c[0]);
        if (Number.isFinite(prev[2]) && Number.isFinite(c[2])) {
          const d = c[2] - prev[2];
          if (d > 0) elevGain += d;
          else elevLoss += -d;
        }
      }
      if (Number.isFinite(c[2])) profile.push({ distKm: totalKm, ele: c[2] });
    }
  };

  for (const f of fc.features || []) {
    const g = f.geometry;
    if (!g) continue;
    if (g.type === 'Point') touch(g.coordinates);
    else if (g.type === 'LineString') walkLine(g.coordinates);
    else if (g.type === 'MultiLineString') g.coordinates.forEach(walkLine);
    else if (g.type === 'Polygon') g.coordinates.forEach(walkLine);
    else if (g.type === 'MultiPolygon') g.coordinates.forEach((p) => p.forEach(walkLine));
  }

  return {
    featureCount: (fc.features || []).length,
    pointCount,
    totalKm,
    elevGain,
    elevLoss,
    minEle: Number.isFinite(minEle) ? minEle : null,
    maxEle: Number.isFinite(maxEle) ? maxEle : null,
    bounds: Number.isFinite(minLon) ? { minLon, maxLon, minLat, maxLat } : null,
    profile,
  };
}

function escXml(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

export function exportGeoFormat(fc, target) {
  if (target === 'geojson') return JSON.stringify(fc, null, 2);

  if (target === 'gpx') {
    const wpts = [];
    const trks = [];
    for (const f of fc.features || []) {
      const g = f.geometry;
      const name = escXml(f.properties?.name || 'Feature');
      if (g?.type === 'Point') {
        const [lon, lat, ele] = g.coordinates;
        wpts.push(`  <wpt lat="${lat}" lon="${lon}">${Number.isFinite(ele) ? `<ele>${ele}</ele>` : ''}<name>${name}</name></wpt>`);
      } else if (g?.type === 'LineString') {
        const pts = g.coordinates.map(([lon, lat, ele]) => `      <trkpt lat="${lat}" lon="${lon}">${Number.isFinite(ele) ? `<ele>${ele}</ele>` : ''}</trkpt>`).join('\n');
        trks.push(`  <trk><name>${name}</name><trkseg>\n${pts}\n    </trkseg></trk>`);
      }
    }
    return `<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="GETtheTOOLS">\n${[...wpts, ...trks].join('\n')}\n</gpx>`;
  }

  if (target === 'kml') {
    const pms = [];
    for (const f of fc.features || []) {
      const g = f.geometry;
      const name = escXml(f.properties?.name || 'Feature');
      if (g?.type === 'Point') {
        pms.push(`    <Placemark><name>${name}</name><Point><coordinates>${g.coordinates.join(',')}</coordinates></Point></Placemark>`);
      } else if (g?.type === 'LineString') {
        const str = g.coordinates.map((c) => c.join(',')).join(' ');
        pms.push(`    <Placemark><name>${name}</name><LineString><coordinates>${str}</coordinates></LineString></Placemark>`);
      } else if (g?.type === 'Polygon') {
        const str = (g.coordinates[0] || []).map((c) => c.join(',')).join(' ');
        pms.push(`    <Placemark><name>${name}</name><Polygon><outerBoundaryIs><LinearRing><coordinates>${str}</coordinates></LinearRing></outerBoundaryIs></Polygon></Placemark>`);
      }
    }
    return `<?xml version="1.0" encoding="UTF-8"?>\n<kml xmlns="http://www.opengis.net/kml/2.2">\n  <Document>\n${pms.join('\n')}\n  </Document>\n</kml>`;
  }

  // CSV
  const rows = ['name,lat,lon,elevation'];
  for (const f of fc.features || []) {
    const g = f.geometry;
    const name = String(f.properties?.name || '').replace(/,/g, ' ');
    if (g?.type === 'Point') {
      rows.push(`${name},${g.coordinates[1]},${g.coordinates[0]},${g.coordinates[2] ?? ''}`);
    } else if (g?.type === 'LineString') {
      g.coordinates.forEach((c) => rows.push(`${name},${c[1]},${c[0]},${c[2] ?? ''}`));
    }
  }
  return rows.join('\n');
}
