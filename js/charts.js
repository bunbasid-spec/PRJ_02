import { escapeHtml } from './utils.js';

export function renderMonthlyChart(events, medications) {
  if (!events.length) {
    return '<div class="empty-state">Grafik için en az 1 olay kaydı gereklidir.</div>';
  }

  // Build last 12 months buckets ending at current month
  const now = new Date();
  const months = [];
  for (let i = 11; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    const label = d.toLocaleDateString('tr-TR', { month: 'short' });
    months.push({ key, label, count: 0, medChanges: [] });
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
  const w = 640;
  const h = 210;
  const padL = 32;
  const padR = 16;
  const padT = 26;
  const padB = 34;
  const chartW = w - padL - padR;
  const chartH = h - padT - padB;
  const step = chartW / months.length;
  const barW = Math.min(28, step * 0.56);

  const bars = months.map((m, idx) => {
    const x = padL + idx * step + (step - barW) / 2;
    const barH = (m.count / maxCount) * chartH;
    const y = padT + chartH - barH;
    const cx = padL + idx * step + step / 2;
    const medMarker = m.medChanges.length
      ? `<line x1="${cx}" y1="${padT - 8}" x2="${cx}" y2="${padT + chartH}" stroke="#0284c7" stroke-width="1.5" stroke-dasharray="3 3" />
         <circle cx="${cx}" cy="${padT - 8}" r="4.5" fill="#0284c7"><title>İlaç Değişimi: ${escapeHtml(m.medChanges.join(', '))}</title></circle>`
      : '';
    return `
      ${medMarker}
      <rect x="${x}" y="${y}" width="${barW}" height="${Math.max(barH, m.count > 0 ? 4 : 0)}" rx="4" fill="#0f766e" opacity="0.88">
        <title>${m.label}: ${m.count} olay</title>
      </rect>
      ${m.count > 0 ? `<text x="${cx}" y="${y - 5}" text-anchor="middle" font-size="11" font-weight="700" fill="currentColor">${m.count}</text>` : ''}
      <text x="${cx}" y="${h - 10}" text-anchor="middle" font-size="10.5" fill="#64748b">${escapeHtml(m.label)}</text>
    `;
  }).join('');

  return `
    <div style="overflow-x:auto">
      <svg viewBox="0 0 ${w} ${h}" style="width:100%;min-width:460px;height:auto;display:block;">
        <line x1="${padL}" y1="${padT + chartH}" x2="${w - padR}" y2="${padT + chartH}" stroke="#cbd5e1" stroke-width="1" />
        ${bars}
      </svg>
    </div>
    <div style="font-size:0.78rem;color:var(--text-muted);margin-top:8px;display:flex;gap:16px;flex-wrap:wrap;align-items:center;">
      <span style="display:inline-flex;align-items:center;gap:6px;"><svg width="10" height="10" viewBox="0 0 10 10"><rect width="10" height="10" rx="2" fill="#0f766e"/></svg> Sütunlar: Aylık olay sayısı</span>
      <span style="display:inline-flex;align-items:center;gap:6px;"><svg width="10" height="10" viewBox="0 0 10 10"><circle cx="5" cy="5" r="4" fill="#0284c7"/></svg> Kesikli mavi çizgi: İlaç başlangıcı / doz değişimi</span>
    </div>
  `;
}

export function renderTimeOfDayChart(events) {
  if (!events.length) return '<div class="empty-state">Veri yok.</div>';

  const slots = [
    { label: 'Gece (00–06)', count: 0 },
    { label: 'Sabah (06–12)', count: 0 },
    { label: 'Öğle (12–18)', count: 0 },
    { label: 'Akşam (18–24)', count: 0 }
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
      <div style="margin-bottom:10px;">
        <div style="display:flex;justify-content:space-between;font-size:0.84rem;margin-bottom:4px;">
          <span>${s.label}</span>
          <strong>${s.count} olay</strong>
        </div>
        <div style="height:10px;background:var(--surface-2);border-radius:999px;overflow:hidden;">
          <div style="height:100%;width:${pct}%;background:var(--primary);border-radius:999px;"></div>
        </div>
      </div>
    `;
  }).join('');
}

export function renderTriggersChart(events) {
  const counts = {};
  for (const ev of events) {
    for (const t of ev.triggers || []) {
      counts[t] = (counts[t] || 0) + 1;
    }
  }
  const entries = Object.entries(counts).sort((a, b) => b[1] - a[1]);
  if (!entries.length) {
    return '<div class="empty-state">Henüz tetikleyici etiketi işaretlenmemiş.</div>';
  }
  const max = entries[0][1];
  return entries.map(([name, cnt]) => {
    const pct = Math.round((cnt / max) * 100);
    return `
      <div style="margin-bottom:10px;">
        <div style="display:flex;justify-content:space-between;font-size:0.84rem;margin-bottom:4px;">
          <span>${escapeHtml(name)}</span>
          <strong>${cnt} kez</strong>
        </div>
        <div style="height:10px;background:var(--surface-2);border-radius:999px;overflow:hidden;">
          <div style="height:100%;width:${pct}%;background:var(--warning);border-radius:999px;"></div>
        </div>
      </div>
    `;
  }).join('');
}
