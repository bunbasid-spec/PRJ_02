import { escapeHtml } from './utils.js';
import { getState } from './store.js';
import { getLang, t, getLocaleCode } from './i18n.js';

/**
 * Image 2 style semi-circular segmented arc gauge (28 radial ticks)
 */
export function renderSegmentedGauge(totalDays) {
  const segments = 28;
  const ratio = Math.min(1, Math.max(0, totalDays / 365));
  const activeCount = totalDays > 0 ? Math.max(1, Math.round(ratio * segments)) : 0;

  const cx = 160;
  const cy = 150;
  const rInner = 104;
  const rOuter = 132;

  const ticks = [];
  for (let i = 0; i < segments; i++) {
    const angleDeg = 180 + (i / (segments - 1)) * 180;
    const rad = (angleDeg * Math.PI) / 180;
    const x1 = cx + rInner * Math.cos(rad);
    const y1 = cy + rInner * Math.sin(rad);
    const x2 = cx + rOuter * Math.cos(rad);
    const y2 = cy + rOuter * Math.sin(rad);
    const isActive = i < activeCount;
    const stroke = isActive ? 'var(--lime)' : 'var(--surface-2)';
    ticks.push(
      `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="${stroke}" stroke-width="8.5" stroke-linecap="round" />`
    );
  }

  return `
    <svg viewBox="0 0 320 165" style="width:100%;height:auto;display:block;" aria-hidden="true">
      ${ticks.join('')}
    </svg>
  `;
}

export function renderMonthlyChart(events, medications, rangeMonths = 12, isFullscreen = false) {
  const lang = getLang(getState());
  if (!events.length) {
    return `<div class="empty-state">${escapeHtml(t(lang, 'labs.needOneEvent'))}</div>`;
  }

  const now = new Date();
  let totalMonths = 12;

  if (rangeMonths === 'all') {
    const allDates = [
      ...events.map((e) => e.dateTime),
      ...medications.map((m) => m.startDate)
    ].filter(Boolean).sort();
    if (allDates.length) {
      const first = new Date(allDates[0]);
      const diffM = (now.getFullYear() - first.getFullYear()) * 12 + (now.getMonth() - first.getMonth()) + 1;
      totalMonths = Math.max(6, Math.min(120, diffM));
    }
  } else {
    totalMonths = Math.max(6, Number(rangeMonths) || 12);
  }

  const months = [];
  for (let i = totalMonths - 1; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    const shortMon = d.toLocaleDateString(getLocaleCode(lang), { month: 'short' });
    const shortYr = `'${String(d.getFullYear()).slice(-2)}`;
    const isJan = d.getMonth() === 0;
    const isJul = d.getMonth() === 6;

    let label = '';
    if (totalMonths <= 12) label = shortMon;
    else if (totalMonths <= 24) label = isJan ? shortYr : (isJul ? shortMon : (isFullscreen && d.getMonth() % 3 === 0 ? shortMon : ''));
    else label = isJan ? shortYr : (isFullscreen && totalMonths <= 48 && isJul ? shortMon : '');

    months.push({
      key,
      fullLabel: `${shortMon} ${d.getFullYear()}`,
      label,
      count: 0,
      medChanges: []
    });
  }

  for (const ev of events) {
    const key = (ev.dateTime || '').slice(0, 7);
    const bucket = months.find((m) => m.key === key);
    if (bucket) bucket.count += 1;
  }

  for (const med of medications) {
    const key = (med.startDate || '').slice(0, 7);
    const bucket = months.find((m) => m.key === key);
    if (bucket) bucket.medChanges.push(med.name);
  }

  const maxCount = Math.max(2, ...months.map((m) => m.count));
  const w = isFullscreen ? 760 : 360;
  const h = isFullscreen ? 280 : 196;
  const padL = isFullscreen ? 14 : 8;
  const padR = isFullscreen ? 14 : 8;
  const padT = isFullscreen ? 40 : 34;
  const padB = isFullscreen ? 36 : 30;
  const chartW = w - padL - padR;
  const chartH = h - padT - padB;
  const step = chartW / months.length;
  const barW = Math.min(isFullscreen ? 26 : 20, Math.max(isFullscreen ? 5 : 2.6, step * 0.62));

  const bars = months.map((m, idx) => {
    const x = padL + idx * step + (step - barW) / 2;
    const barH = (m.count / maxCount) * chartH;
    const y = padT + chartH - barH;
    const cx = padL + idx * step + step / 2;
    return `
      <rect x="${x}" y="${padT}" width="${barW}" height="${chartH}" rx="${barW / 2}" fill="var(--surface-2)" />
      ${m.count > 0 ? `<rect x="${x}" y="${y}" width="${barW}" height="${Math.max(barH, barW)}" rx="${barW / 2}" fill="var(--lime)">
        <title>${escapeHtml(m.fullLabel)}: ${m.count} ${escapeHtml(t(lang, 'units.eventWord'))}</title>
      </rect>` : ''}
      ${m.count > 0 && (isFullscreen || totalMonths <= 24) ? `<text x="${cx}" y="${y - 5}" text-anchor="middle" font-size="${isFullscreen ? 11 : 9.5}" font-weight="700" fill="currentColor">${m.count}</text>` : ''}
      ${m.label ? `<text x="${cx}" y="${h - 8}" text-anchor="middle" font-size="${isFullscreen ? 11 : 9.5}" fill="var(--text-muted)">${escapeHtml(m.label)}</text>` : ''}
    `;
  }).join('');

  // Render medication change markers on top; stop above event bar/count if count > 0
  const markers = months.map((m, idx) => {
    if (!m.medChanges.length) return '';
    const cx = padL + idx * step + step / 2;
    const barH = (m.count / maxCount) * chartH;
    const y = padT + chartH - barH;
    const topDotY = 12;
    const hasCountLabel = m.count > 0 && (isFullscreen || totalMonths <= 24);
    const lineEndY = m.count > 0
      ? Math.max(topDotY + 4, y - (hasCountLabel ? 17 : 5))
      : padT + chartH;
    return `
      <line x1="${cx}" y1="${topDotY}" x2="${cx}" y2="${lineEndY}" stroke="var(--text)" stroke-width="1.4" stroke-dasharray="3 3" opacity="0.7" />
      <circle cx="${cx}" cy="${topDotY}" r="${totalMonths > 24 ? 3 : 4}" fill="var(--text)"><title>${escapeHtml(m.fullLabel)} — ${escapeHtml(t(lang, 'labs.medChangeTip'))}: ${escapeHtml(m.medChanges.join(', '))}</title></circle>
    `;
  }).join('');

  return `
    <div>
      <svg viewBox="0 0 ${w} ${h}" style="width:100%;height:auto;display:block;">
        ${bars}
        ${markers}
      </svg>
    </div>
    <div style="font-size:0.78rem;color:var(--text-muted);margin-top:8px;display:flex;gap:14px;flex-wrap:wrap;align-items:center;">
      <span style="display:inline-flex;align-items:center;gap:6px;"><svg width="10" height="10" viewBox="0 0 10 10"><rect width="10" height="10" rx="5" fill="var(--lime)"/></svg> ${escapeHtml(t(lang, 'labs.legendBars'))}</span>
      <span style="display:inline-flex;align-items:center;gap:6px;"><svg width="10" height="10" viewBox="0 0 10 10"><circle cx="5" cy="5" r="4" fill="var(--text)"/></svg> ${escapeHtml(t(lang, 'labs.legendMeds'))}</span>
    </div>
  `;
}

export function renderTimeOfDayChart(events) {
  const lang = getLang(getState());
  if (!events.length) return `<div class="empty-state">${escapeHtml(t(lang, 'labs.noData'))}</div>`;

  const slotLabels = t(lang, 'labs.slots');
  const slots = [
    { label: slotLabels[0], count: 0 },
    { label: slotLabels[1], count: 0 },
    { label: slotLabels[2], count: 0 },
    { label: slotLabels[3], count: 0 }
  ];

  for (const ev of events) {
    const timePart = (ev.dateTime || '').split('T')[1] || '12:00';
    const hour = parseInt(timePart.slice(0, 2), 10);
    if (hour < 6) slots[0].count++;
    else if (hour < 12) slots[1].count++;
    else if (hour < 18) slots[2].count++;
    else slots[3].count++;
  }

  const max = Math.max(1, ...slots.map((s) => s.count));
  return slots.map((s) => {
    const pct = Math.round((s.count / max) * 100);
    return `
      <div style="margin-bottom:12px;">
        <div style="display:flex;justify-content:space-between;font-size:0.84rem;margin-bottom:5px;">
          <span>${escapeHtml(s.label)}</span>
          <strong>${s.count} ${escapeHtml(t(lang, 'units.eventWord'))}</strong>
        </div>
        <div style="height:10px;background:var(--surface-2);border-radius:999px;overflow:hidden;">
          <div style="height:100%;width:${pct}%;background:var(--lime);border-radius:999px;"></div>
        </div>
      </div>
    `;
  }).join('');
}

export function renderTriggersChart(events) {
  const lang = getLang(getState());
  const counts = {};
  for (const ev of events) {
    for (const tName of ev.triggers || []) {
      counts[tName] = (counts[tName] || 0) + 1;
    }
  }
  const entries = Object.entries(counts).sort((a, b) => b[1] - a[1]);
  if (!entries.length) {
    return `<div class="empty-state">${escapeHtml(t(lang, 'labs.noTriggers'))}</div>`;
  }
  const max = entries[0][1];
  return entries.map(([name, cnt]) => {
    const pct = Math.round((cnt / max) * 100);
    return `
      <div style="margin-bottom:12px;">
        <div style="display:flex;justify-content:space-between;font-size:0.84rem;margin-bottom:5px;">
          <span>${escapeHtml(name)}</span>
          <strong>${cnt} ${escapeHtml(t(lang, 'units.times'))}</strong>
        </div>
        <div style="height:10px;background:var(--surface-2);border-radius:999px;overflow:hidden;">
          <div style="height:100%;width:${pct}%;background:var(--primary);border-radius:999px;"></div>
        </div>
      </div>
    `;
  }).join('');
}
