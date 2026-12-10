import {
  getState,
  getSortedEvents,
  getActiveMedicationsAt,
  getMedDailyStats
} from './store.js';
import {
  formatDateTR,
  formatDateTimeTR,
  diffCalendar,
  todayISO
} from './utils.js';
import { getLang, t } from './i18n.js';

function wrapText(ctx, text, maxWidth) {
  const words = String(text || '').split(/\s+/);
  const lines = [];
  let line = '';
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = w;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  return lines.length ? lines : ['—'];
}

function buildPdfFromJpegs(jpegPages) {
  const encoder = new TextEncoder();
  const chunks = [];
  const offsets = [0];
  let byteLen = 0;

  const pushStr = (s) => {
    const b = encoder.encode(s);
    chunks.push(b);
    byteLen += b.length;
  };
  const pushBytes = (b) => {
    chunks.push(b);
    byteLen += b.length;
  };
  const startObj = (id) => {
    offsets[id] = byteLen;
    pushStr(`${id} 0 obj\n`);
  };

  pushStr('%PDF-1.4\n%\xFF\xFF\xFF\xFF\n');

  // Obj 1: Catalog, Obj 2: Pages
  startObj(1);
  pushStr('<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');

  const pageIds = [];
  let nextId = 3;
  const pageEntries = jpegPages.map((pg) => {
    const pageId = nextId++;
    const imgId = nextId++;
    const contentId = nextId++;
    pageIds.push(`${pageId} 0 R`);
    return { ...pg, pageId, imgId, contentId };
  });

  startObj(2);
  pushStr(`<< /Type /Pages /Kids [${pageIds.join(' ')}] /Count ${pageEntries.length} >>\nendobj\n`);

  // A4 in points: 595.28 x 841.89
  const pw = 595.28;
  const ph = 841.89;

  for (const p of pageEntries) {
    startObj(p.pageId);
    pushStr(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pw} ${ph}] /Resources << /XObject << /Im0 ${p.imgId} 0 R >> >> /Contents ${p.contentId} 0 R >>\nendobj\n`);

    startObj(p.imgId);
    pushStr(`<< /Type /XObject /Subtype /Image /Width ${p.width} /Height ${p.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${p.bytes.length} >>\nstream\n`);
    pushBytes(p.bytes);
    pushStr('\nendstream\nendobj\n');

    const streamStr = `q\n${pw} 0 0 ${ph} 0 0 cm\n/Im0 Do\nQ\n`;
    startObj(p.contentId);
    pushStr(`<< /Length ${streamStr.length} >>\nstream\n${streamStr}endstream\nendobj\n`);
  }

  const xrefStart = byteLen;
  pushStr(`xref\n0 ${nextId}\n0000000000 65535 f \n`);
  for (let i = 1; i < nextId; i++) {
    pushStr(`${String(offsets[i]).padStart(10, '0')} 00000 n \n`);
  }
  pushStr(`trailer\n<< /Size ${nextId} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF`);

  const out = new Uint8Array(byteLen);
  let pos = 0;
  for (const c of chunks) {
    out.set(c, pos);
    pos += c.length;
  }
  return new Blob([out], { type: 'application/pdf' });
}

function canvasToJpegBytes(canvas) {
  const dataUrl = canvas.toDataURL('image/jpeg', 0.92);
  const b64 = dataUrl.split(',')[1];
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

export function generateReportPDFBlob(rangeMonths) {
  const state = getState();
  const lang = getLang(state);
  const p = state.profile;
  const allEvents = getSortedEvents('all');
  let cutoff = null;
  if (rangeMonths !== 'all') {
    cutoff = new Date();
    cutoff.setMonth(cutoff.getMonth() - Number(rangeMonths));
  }
  const events = cutoff ? allEvents.filter((e) => new Date(e.dateTime) >= cutoff) : allEvents;
  const activeMeds = getActiveMedicationsAt(todayISO());
  const labs = [...state.labs]
    .filter((l) => !cutoff || new Date(l.date) >= cutoff)
    .sort((a, b) => (b.date || '').localeCompare(a.date || ''));

  const rangeText = rangeMonths === 'all' ? t(lang, 'reports.rAll') : t(lang, `reports.r${rangeMonths}`);

  const W = 1240;
  const H = 1754;
  const M = 76;
  const contentW = W - M * 2;
  const pages = [];

  let canvas = null;
  let ctx = null;
  let y = 0;

  const newPage = () => {
    if (canvas) {
      pages.push({ width: W, height: H, bytes: canvasToJpegBytes(canvas) });
    }
    canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, W, H);
    y = M;
  };

  const ensureSpace = (needed) => {
    if (y + needed > H - M) {
      newPage();
    }
  };

  newPage();

  // Header
  ctx.fillStyle = '#141618';
  ctx.font = 'bold 34px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  ctx.fillText(`EpiTakip — ${t(lang, 'reports.doctorTitle')}`, M, y + 30);

  ctx.fillStyle = '#6b7280';
  ctx.font = '20px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  ctx.fillText(`${t(lang, 'reports.rangeLabel')}: ${rangeText}  •  ${formatDateTR(todayISO(), lang)}`, M, y + 64);

  ctx.fillStyle = '#141618';
  ctx.font = '20px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  ctx.fillText(`${t(lang, 'reports.patientName')}: ${p.patientName || '—'}   |   ${t(lang, 'reports.doctorName')}: ${p.doctorName || '—'}`, M, y + 96);

  y += 116;
  ctx.fillStyle = '#a3e635';
  ctx.fillRect(M, y, contentW, 5);
  y += 36;

  const drawSectionTitle = (title) => {
    ensureSpace(64);
    ctx.fillStyle = '#141618';
    ctx.font = 'bold 25px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.fillText(title, M, y);
    y += 16;
    ctx.fillStyle = '#e5e7eb';
    ctx.fillRect(M, y, contentW, 2);
    y += 24;
  };

  // 1. Active Medications
  drawSectionTitle(`1. ${t(lang, 'meds.activeTitle')}`);
  if (!activeMeds.length) {
    ctx.fillStyle = '#6b7280';
    ctx.font = '20px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.fillText(t(lang, 'meds.noActive'), M, y);
    y += 36;
  } else {
    for (const m of activeMeds) {
      ensureSpace(68);
      const d = m.doses || {};
      const stats = getMedDailyStats(m);
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(M, y - 20, contentW, 56);
      ctx.fillStyle = '#141618';
      ctx.font = 'bold 20px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
      ctx.fillText(`${m.name} (${stats.totalStrength} ${m.unitLabel}/${t(lang, 'units.perDay')})`, M + 14, y + 6);
      ctx.fillStyle = '#4b5563';
      ctx.font = '18px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
      ctx.fillText(`${t(lang, 'meds.morning')}: ${d.morning || 0}  •  ${t(lang, 'meds.noon')}: ${d.noon || 0}  •  ${t(lang, 'meds.evening')}: ${d.evening || 0}  •  ${t(lang, 'meds.night')}: ${d.night || 0}  •  ${t(lang, 'meds.start')}: ${formatDateTR(m.startDate, lang)}`, M + 14, y + 30);
      y += 66;
    }
  }
  y += 18;

  // 2. Events
  drawSectionTitle(`2. ${t(lang, 'nav.events')} (${events.length})`);
  if (!events.length) {
    ctx.fillStyle = '#6b7280';
    ctx.font = '20px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.fillText(t(lang, 'events.noneFound'), M, y);
    y += 36;
  } else {
    events.forEach((ev, idx) => {
      const typeLbl = t(lang, `eventTypes.${ev.type}`) || ev.type;
      const gap = idx < events.length - 1 ? diffCalendar(events[idx + 1].dateTime, ev.dateTime, lang).shortFormatted : '—';
      const dur = ev.durationMinutes ? `${ev.durationMinutes} ${t(lang, 'units.min')}` : '—';
      const noteLine = [ev.duringNotes, ev.beforeNotes, (ev.triggers || []).join(', ')].filter(Boolean).join(' | ');
      ctx.font = '18px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
      const wrappedNote = noteLine ? wrapText(ctx, noteLine, contentW - 28) : [];
      const rowH = 54 + wrappedNote.length * 24;
      ensureSpace(rowH + 12);

      ctx.fillStyle = idx % 2 === 0 ? '#f8fafc' : '#ffffff';
      ctx.fillRect(M, y - 20, contentW, rowH);
      ctx.strokeStyle = '#e5e7eb';
      ctx.strokeRect(M, y - 20, contentW, rowH);

      ctx.fillStyle = '#141618';
      ctx.font = 'bold 19px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
      ctx.fillText(`${formatDateTimeTR(ev.dateTime, lang)}   —   ${typeLbl}`, M + 14, y + 6);

      ctx.fillStyle = '#4b5563';
      ctx.font = '18px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
      ctx.fillText(`↔ ${gap}   •   ${dur}   •   ${ev.severity || '—'}`, M + 14, y + 30);

      let ny = y + 54;
      for (const nl of wrappedNote) {
        ctx.fillText(nl, M + 14, ny);
        ny += 24;
      }
      y += rowH + 10;
    });
  }
  y += 18;

  // 3. Labs
  if (labs.length) {
    drawSectionTitle(`3. ${t(lang, 'labs.labsTitle')}`);
    for (const l of labs) {
      ensureSpace(58);
      ctx.fillStyle = '#141618';
      ctx.font = 'bold 19px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
      ctx.fillText(`${formatDateTR(l.date, lang)} — ${l.title}: ${l.value || '—'} ${l.unit || ''}`, M, y);
      y += 24;
      if (l.notes) {
        ctx.fillStyle = '#4b5563';
        ctx.font = '18px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
        for (const nl of wrapText(ctx, l.notes, contentW)) {
          ensureSpace(24);
          ctx.fillText(nl, M, y);
          y += 24;
        }
      }
      y += 12;
    }
  }

  pages.push({ width: W, height: H, bytes: canvasToJpegBytes(canvas) });
  return buildPdfFromJpegs(pages);
}
