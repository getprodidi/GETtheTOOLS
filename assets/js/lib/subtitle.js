// Pure-JS SRT, WebVTT, LRC, and TXT subtitle parser, formatter, timing shifter, and validator.

export const SAMPLE_SRT = `1
00:00:01,000 --> 00:00:04,200
Welcome to the GETtheTOOLS Subtitle Studio.

2
00:00:04,600 --> 00:00:08,500
Edit SRT or WebVTT captions locally in your browser without uploading video files.

3
00:00:09,000 --> 00:00:13,100
You can shift timings in bulk, convert frame rates, and export clean transcripts.`;

export function parseTimestampMs(raw) {
  const s = String(raw || '').trim().replace(',', '.');
  const m = s.match(/^(?:(\d+):)?(\d{1,2}):(\d{1,2})(?:\.(\d{1,3}))?$/);
  if (!m) throw new Error(`Invalid timestamp "${raw}"`);
  const hours = m[1] ? Number(m[1]) : 0;
  const mins = Number(m[2]);
  const secs = Number(m[3]);
  const msStr = (m[4] || '0').padEnd(3, '0').slice(0, 3);
  return Math.max(0, Math.round(((hours * 3600 + mins * 60 + secs) * 1000) + Number(msStr)));
}

export function formatTimestampMs(ms, sep = ',') {
  const safe = Math.max(0, Math.round(Number(ms) || 0));
  const hours = Math.floor(safe / 3600000);
  const mins = Math.floor((safe % 3600000) / 60000);
  const secs = Math.floor((safe % 60000) / 1000);
  const rem = safe % 1000;
  return `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}${sep}${String(rem).padStart(3, '0')}`;
}

export function parseSubtitles(rawText) {
  const norm = String(rawText || '').replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').trim();
  if (!norm) return { format: 'srt', cues: [] };

  // Detect LRC lyric format ([mm:ss.xx] line)
  if (/^\[\d{1,2}:\d{2}(?:\.\d{1,3})?\]/m.test(norm) && !norm.includes('-->')) {
    const rawLines = [];
    for (const line of norm.split('\n')) {
      const m = line.match(/^\[(\d{1,2}:\d{2}(?:\.\d{1,3})?)\](.*)$/);
      if (!m) continue;
      rawLines.push({ startMs: parseTimestampMs(`00:${m[1]}`), text: m[2].trim() });
    }
    const cues = rawLines.map((item, idx) => ({
      id: idx + 1,
      startMs: item.startMs,
      endMs: idx + 1 < rawLines.length ? Math.max(item.startMs + 500, rawLines[idx + 1].startMs) : item.startMs + 3500,
      text: item.text || '...',
    }));
    return { format: 'lrc', cues };
  }

  const isVtt = /^WEBVTT\b/i.test(norm);
  const body = isVtt ? norm.replace(/^WEBVTT[^\n]*\n(?:NOTE[\s\S]*?\n\n|STYLE[\s\S]*?\n\n)*/i, '').trim() : norm;
  const blocks = body.split(/\n{2,}/);
  const cues = [];

  for (const block of blocks) {
    const lines = block.split('\n').map((l) => l.trimEnd()).filter(Boolean);
    if (!lines.length || /^NOTE\b/i.test(lines[0])) continue;
    const timeIdx = lines.findIndex((l) => l.includes('-->'));
    if (timeIdx === -1) continue;
    const timeLine = lines[timeIdx];
    const parts = timeLine.split('-->');
    if (parts.length < 2) continue;
    const startMs = parseTimestampMs(parts[0].trim());
    const endRaw = parts[1].trim().split(/\s+/)[0];
    const endMs = parseTimestampMs(endRaw);
    const text = lines.slice(timeIdx + 1).join('\n').trim();
    cues.push({ id: cues.length + 1, startMs, endMs: Math.max(startMs + 100, endMs), text });
  }
  return { format: isVtt ? 'vtt' : 'srt', cues };
}

export function serializeSubtitles(cues, format = 'srt') {
  const ordered = [...cues].sort((a, b) => a.startMs - b.startMs);
  if (format === 'txt') {
    return ordered.map((c) => c.text.trim()).filter(Boolean).join('\n\n');
  }
  if (format === 'vtt') {
    const body = ordered.map((c, idx) => `${idx + 1}\n${formatTimestampMs(c.startMs, '.')} --> ${formatTimestampMs(c.endMs, '.')}\n${c.text.trim()}`).join('\n\n');
    return `WEBVTT\n\n${body}\n`;
  }
  return ordered.map((c, idx) => `${idx + 1}\n${formatTimestampMs(c.startMs, ',')} --> ${formatTimestampMs(c.endMs, ',')}\n${c.text.trim()}`).join('\n\n') + '\n';
}

export function shiftCues(cues, deltaMs) {
  const shift = Math.round(Number(deltaMs) || 0);
  return cues.map((c) => {
    const startMs = Math.max(0, c.startMs + shift);
    const dur = Math.max(100, c.endMs - c.startMs);
    return { ...c, startMs, endMs: startMs + dur };
  });
}

export function scaleCuesFps(cues, fromFps, toFps) {
  const ratio = (Number(fromFps) || 25) / (Number(toFps) || 25);
  return cues.map((c) => {
    const startMs = Math.max(0, Math.round(c.startMs * ratio));
    const endMs = Math.max(startMs + 100, Math.round(c.endMs * ratio));
    return { ...c, startMs, endMs };
  });
}

export function inspectCueMetrics(cues) {
  return cues.map((c, idx) => {
    const durSec = Math.max(0.1, (c.endMs - c.startMs) / 1000);
    const plain = c.text.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
    const cps = plain.length / durSec;
    const overlap = idx > 0 && c.startMs < cues[idx - 1].endMs;
    const tooFast = cps > 20;
    const tooShort = (c.endMs - c.startMs) < 700;
    return { durSec, cps: Number(cps.toFixed(1)), chars: plain.length, overlap, tooFast, tooShort };
  });
}
