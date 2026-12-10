import {
  EVENT_TYPES,
  LAB_CATEGORIES,
  APP_VERSION,
  getState,
  getSortedEvents,
  getActiveMedicationsAt,
  getMedDailyStats
} from './store.js';
import {
  escapeHtml,
  formatDateTR,
  formatDateTimeTR,
  diffCalendar,
  todayISO,
  icon
} from './utils.js';
import { getLang, t } from './i18n.js';
import {
  renderSegmentedGauge,
  renderMonthlyChart,
  renderTimeOfDayChart,
  renderTriggersChart
} from './charts.js';

function getEventTypeLabel(type, lang) {
  return t(lang, `eventTypes.${type}`) || type;
}

function getEventTypeBadge(type) {
  return (EVENT_TYPES.find((item) => item.value === type) || EVENT_TYPES[EVENT_TYPES.length - 1]).badge;
}

function getLongestStreak(sortedDescEvents, lang) {
  if (!sortedDescEvents.length) return null;
  let best = diffCalendar(sortedDescEvents[0].dateTime, new Date(), lang);
  for (let i = 0; i < sortedDescEvents.length - 1; i++) {
    const gap = diffCalendar(sortedDescEvents[i + 1].dateTime, sortedDescEvents[i].dateTime, lang);
    if (gap.totalDays > best.totalDays) best = gap;
  }
  return best;
}

function formatGaugeLines(diff, lang) {
  const yLbl = diff.years === 1 ? t(lang, 'units.year') : t(lang, 'units.years');
  const mLbl = diff.months === 1 ? t(lang, 'units.month') : t(lang, 'units.months');
  const dLbl = diff.days === 1 ? t(lang, 'units.day') : t(lang, 'units.days');
  const lines = [];
  if (diff.years > 0) lines.push(`${diff.years} ${yLbl}`);
  if (diff.months > 0) lines.push(`${diff.months} ${mLbl}`);
  if (diff.days > 0 || lines.length === 0) lines.push(`${diff.days} ${dLbl}`);
  return lines;
}

export function renderDashboard() {
  const state = getState();
  const lang = getLang(state);
  const events = getSortedEvents('all');
  const latest = events[0];
  const activeMeds = getActiveMedicationsAt(todayISO());

  const sinceLatest = latest ? diffCalendar(latest.dateTime, new Date(), lang) : null;
  const longest = getLongestStreak(events, lang);
  const yearsWindow = Number(state.settings?.dashboardEventYears) || 1;
  const cutoffDate = new Date();
  cutoffDate.setFullYear(cutoffDate.getFullYear() - yearsWindow);
  const windowCount = events.filter((e) => new Date(e.dateTime) >= cutoffDate).length;
  const windowLabel = t(lang, 'dashboard.lastYearEvents').replace('{n}', String(yearsWindow));

  const isEmpty = !events.length && !state.medications.length;

  return `
    ${isEmpty ? `
      <div class="card" style="border-color: var(--primary); background: var(--primary-soft); color: var(--primary-soft-text);">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;">
          <div>
            <strong>${escapeHtml(t(lang, 'dashboard.welcomeTitle'))}</strong> ${escapeHtml(t(lang, 'dashboard.welcomeBody'))}
          </div>
          <div style="display:flex;gap:8px;">
            <button class="btn btn-primary btn-sm" data-action="load-demo">${escapeHtml(t(lang, 'actions.loadDemo'))}</button>
          </div>
        </div>
      </div>
    ` : ''}

    <section class="hero-wellness-card">
      <div class="hero-wellness-top">
        <div class="hero-label">${escapeHtml(t(lang, 'dashboard.sinceLatest'))}</div>
        ${sinceLatest ? `<span class="trend-pill-accent">↗ ${sinceLatest.totalDays} ${escapeHtml(t(lang, 'units.dayLower'))}</span>` : ''}
      </div>
      ${sinceLatest ? `
        <div class="gauge-wrap">
          ${renderSegmentedGauge(sinceLatest.totalDays)}
          <div class="gauge-center">
            <div class="hero-value ${sinceLatest.years > 0 ? 'has-years' : ''}">
              ${formatGaugeLines(sinceLatest, lang).map((line) => `<span class="hero-line">${escapeHtml(line)}</span>`).join('')}
            </div>
          </div>
        </div>
        <div class="trend-pill">
          <span>${escapeHtml(t(lang, 'dashboard.lastRecord'))}: ${escapeHtml(formatDateTimeTR(latest.dateTime, lang))}</span>
          <span class="trend-pill-sub">${escapeHtml(getEventTypeLabel(latest.type, lang))}</span>
        </div>
      ` : `
        <div class="gauge-wrap">
          ${renderSegmentedGauge(0)}
          <div class="gauge-center">
            <div class="hero-value" style="font-size:1.35rem;">${escapeHtml(t(lang, 'dashboard.noEventsYet'))}</div>
          </div>
        </div>
        <div class="hero-sub">${escapeHtml(t(lang, 'dashboard.noEventsHint'))}</div>
      `}
    </section>

    <div class="bento-grid">
      <div class="bento-card" id="card-events-window" style="cursor:pointer;user-select:none;-webkit-user-select:none;" title="${escapeHtml(t(lang, 'dashboard.selectYearsTitle'))}">
        <div class="bento-top">
          <div class="bento-icon-circle">${icon('zap')}</div>
          <div class="bento-metric">${events.length} ${escapeHtml(t(lang, 'units.eventWord'))}</div>
        </div>
        <div>
          <div class="bento-value">${windowCount}</div>
          <div class="bento-label">${escapeHtml(windowLabel)}</div>
        </div>
      </div>

      <div class="bento-card">
        <div class="bento-top">
          <div class="bento-icon-circle">${icon('pill')}</div>
          <div class="bento-metric">${escapeHtml(t(lang, 'dashboard.regimenActive'))}</div>
        </div>
        <div>
          <div class="bento-value">${activeMeds.length}</div>
          <div class="bento-label">${escapeHtml(t(lang, 'dashboard.activeMedCount'))}</div>
        </div>
      </div>

      <div class="bento-card">
        <div class="bento-top">
          <div class="bento-icon-circle">${icon('history')}</div>
          <div class="bento-metric">${longest ? `${longest.totalDays} ${escapeHtml(t(lang, 'units.dayLower'))}` : '—'}</div>
        </div>
        <div>
          <div class="bento-value">${longest ? escapeHtml(longest.formatted) : '—'}</div>
          <div class="bento-label">${escapeHtml(t(lang, 'dashboard.longestStreak'))}</div>
        </div>
      </div>
    </div>

    <div class="grid-2">
      <div class="card">
        <div class="card-header">
          <h2 class="card-title">${icon('pill')} ${escapeHtml(t(lang, 'dashboard.currentMedsTitle'))}</h2>
          <button class="btn btn-secondary btn-sm" data-nav="meds">${escapeHtml(t(lang, 'actions.manageAll'))}</button>
        </div>
        ${activeMeds.length ? activeMeds.map((m) => {
          const stats = getMedDailyStats(m);
          const d = m.doses || {};
          return `
            <div style="padding:10px 0;border-bottom:1px solid var(--border);">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
                <strong>${escapeHtml(m.name)}</strong>
                <span class="badge badge-primary">${stats.totalStrength} ${escapeHtml(m.unitLabel)} / ${escapeHtml(t(lang, 'units.perDay'))}</span>
              </div>
              <div style="font-size:0.84rem;color:var(--text-muted);margin-top:4px;">
                ${escapeHtml(t(lang, 'meds.morning'))}: <strong>${d.morning || 0}</strong> • ${escapeHtml(t(lang, 'meds.noon'))}: <strong>${d.noon || 0}</strong> • ${escapeHtml(t(lang, 'meds.evening'))}: <strong>${d.evening || 0}</strong> • ${escapeHtml(t(lang, 'meds.night'))}: <strong>${d.night || 0}</strong>
              </div>
            </div>
          `;
        }).join('') : `
          <div class="empty-state" style="padding:20px 8px;">
            ${escapeHtml(t(lang, 'dashboard.noActiveMeds'))} <br/>
            <button class="btn btn-primary btn-sm" style="margin-top:10px;" data-action="open-med-modal">${escapeHtml(t(lang, 'actions.addMed'))}</button>
          </div>
        `}
      </div>

      <div class="card">
        <div class="card-header">
          <h2 class="card-title">${icon('zap')} ${escapeHtml(t(lang, 'dashboard.recentEventsTitle'))}</h2>
          <button class="btn btn-secondary btn-sm" data-nav="events">${escapeHtml(t(lang, 'actions.timeline'))}</button>
        </div>
        ${events.length ? events.slice(0, 3).map((ev) => {
          const badge = getEventTypeBadge(ev.type);
          const label = getEventTypeLabel(ev.type, lang);
          return `
            <div style="padding:10px 0;border-bottom:1px solid var(--border);display:flex;justify-content:space-between;align-items:center;gap:10px;">
              <div>
                <div style="font-weight:600;font-size:0.92rem;">${escapeHtml(formatDateTimeTR(ev.dateTime, lang))}</div>
                <div style="font-size:0.82rem;color:var(--text-muted);">${escapeHtml(ev.duringNotes || ev.beforeNotes || t(lang, 'dashboard.noNotes'))}</div>
              </div>
              <span class="badge ${badge}">${escapeHtml(label.split(' ')[0])}</span>
            </div>
          `;
        }).join('') : `
          <div class="empty-state" style="padding:20px 8px;">${escapeHtml(t(lang, 'dashboard.noEventsSimple'))}</div>
        `}
      </div>
    </div>
  `;
}

export function renderEvents(typeFilter = 'all') {
  const lang = getLang(getState());
  const events = getSortedEvents(typeFilter);

  const toolbar = `
    <div class="events-toolbar">
      <div class="events-filter-group">
        <button class="filter-pill ${typeFilter === 'all' ? 'active' : ''}" data-filter-type="all">${escapeHtml(t(lang, 'events.all'))}</button>
        <select class="events-select" id="event-type-select" aria-label="${escapeHtml(t(lang, 'events.selectType'))}">
          <option value="all" ${typeFilter === 'all' ? 'selected' : ''}>${escapeHtml(t(lang, 'events.selectType'))}</option>
          ${EVENT_TYPES.map((item) => `
            <option value="${item.value}" ${typeFilter === item.value ? 'selected' : ''}>
              ${escapeHtml(getEventTypeLabel(item.value, lang).split(' (')[0])}
            </option>
          `).join('')}
        </select>
      </div>
      <button class="btn btn-primary btn-sm" data-action="open-event-modal">${escapeHtml(t(lang, 'actions.newEvent'))}</button>
    </div>
  `;

  if (!events.length) {
    return `
      ${toolbar}
      <div class="card empty-state">
        <p>${escapeHtml(t(lang, 'events.noneFound'))}</p>
      </div>
    `;
  }

  const timelineItems = events.map((ev, idx) => {
    const badge = getEventTypeBadge(ev.type);
    const label = getEventTypeLabel(ev.type, lang);
    const activeMedsAtEvent = getActiveMedicationsAt(ev.dateTime.slice(0, 10));

    let intervalHtml = '';
    if (idx < events.length - 1) {
      const older = events[idx + 1];
      const gap = diffCalendar(older.dateTime, ev.dateTime, lang);
      const toneClass = gap.totalDays >= 365 ? 'is-long' : 'is-short';
      intervalHtml = `
        <div class="interval-connector">
          <div class="interval-badge ${toneClass}">${icon('arrowUpDown', 'ico-sm')} ${escapeHtml(gap.shortFormatted)}</div>
        </div>
      `;
    }

    return `
      <div class="swipe-item" data-swipe-width="148">
        <div class="swipe-actions">
          <button class="swipe-btn swipe-btn-edit" data-edit-event="${ev.id}">${escapeHtml(t(lang, 'actions.edit'))}</button>
          <button class="swipe-btn swipe-btn-delete" data-delete-event="${ev.id}">${escapeHtml(t(lang, 'actions.delete'))}</button>
        </div>
        <article class="swipe-content event-card" data-toggle-event="${ev.id}">
          <div class="event-summary-row">
            <div>
              <div class="event-date">${escapeHtml(formatDateTimeTR(ev.dateTime, lang))}</div>
              <div class="event-meta">
                <span class="badge ${badge}">${escapeHtml(label)}</span>
              </div>
              ${(ev.durationMinutes || ev.severity) ? `
                <div class="event-meta" style="margin-top:6px;">
                  ${ev.durationMinutes ? `<span class="badge">${icon('clock', 'ico-sm')} ${escapeHtml(ev.durationMinutes)} ${escapeHtml(t(lang, 'units.min'))}</span>` : ''}
                  ${ev.severity ? `<span class="badge">${escapeHtml(ev.severity)}</span>` : ''}
                </div>
              ` : ''}
            </div>
            <span class="event-chevron" aria-hidden="true">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"/></svg>
            </span>
          </div>

          <div class="event-details">
            ${(ev.consciousnessLost || ev.injury || (ev.triggers && ev.triggers.length)) ? `
              <div class="event-meta" style="margin-top:0;">
                ${ev.consciousnessLost ? `<span class="badge badge-danger">${escapeHtml(t(lang, 'events.consciousnessLost'))}</span>` : ''}
                ${ev.injury ? `<span class="badge badge-warning">${escapeHtml(t(lang, 'events.injury'))}</span>` : ''}
                ${(ev.triggers || []).map((tr) => `<span class="badge">${icon('zap', 'ico-sm')} ${escapeHtml(tr)}</span>`).join('')}
              </div>
            ` : ''}

            ${(ev.beforeNotes || ev.duringNotes || ev.afterNotes) ? `
              <div class="event-notes">
                ${ev.beforeNotes ? `<div><strong>${escapeHtml(t(lang, 'events.before'))}:</strong> ${escapeHtml(ev.beforeNotes)}</div>` : ''}
                ${ev.duringNotes ? `<div><strong>${escapeHtml(t(lang, 'events.during'))}:</strong> ${escapeHtml(ev.duringNotes)}</div>` : ''}
                ${ev.afterNotes ? `<div><strong>${escapeHtml(t(lang, 'events.after'))}:</strong> ${escapeHtml(ev.afterNotes)}</div>` : ''}
              </div>
            ` : `<div class="event-notes" style="color:var(--text-muted);">${escapeHtml(t(lang, 'events.noExtraNotes'))}</div>`}

            <div class="event-meds-snapshot">
              <div>${icon('pill', 'ico-sm')} <strong>${escapeHtml(t(lang, 'events.activeMedsAtDate'))}:</strong></div>
              ${activeMedsAtEvent.length
                ? activeMedsAtEvent.map((m) => `<div style="margin-top:3px;">• ${escapeHtml(m.name)} (${getMedDailyStats(m).totalStrength} ${escapeHtml(m.unitLabel)}/${escapeHtml(t(lang, 'units.perDay'))})</div>`).join('')
                : `<div style="margin-top:3px;">${escapeHtml(t(lang, 'events.noActiveMedsAtDate'))}</div>`
              }
            </div>
          </div>
        </article>
      </div>
      ${intervalHtml}
    `;
  }).join('');

  let processHintHtml = '';
  if (events.length >= 2) {
    const prevGapDays = diffCalendar(events[1].dateTime, events[0].dateTime, lang).totalDays;
    const elapsedDays = diffCalendar(events[0].dateTime, new Date(), lang).totalDays;
    const remaining = prevGapDays - elapsedDays;
    const dayLbl = t(lang, 'units.days');
    const statusText = remaining >= 0
      ? `${t(lang, 'events.remainingProcess')}: ${remaining} ${dayLbl}`
      : `${t(lang, 'events.exceededProcess')}: +${Math.abs(remaining)} ${dayLbl}`;
    processHintHtml = `<div class="process-hint"><div>${escapeHtml(t(lang, 'events.prevGap'))}: ${prevGapDays} ${escapeHtml(dayLbl)}</div><div>${escapeHtml(statusText)}</div></div>`;
  }

  return `
    ${toolbar}
    <div style="font-size:0.8rem;color:var(--text-muted);margin-bottom:10px;">
      ${escapeHtml(t(lang, 'events.hint'))}
    </div>
    ${processHintHtml}
    <div class="timeline">${timelineItems}</div>
  `;
}

export function renderMeds() {
  const state = getState();
  const lang = getLang(state);
  const today = todayISO();
  const activeMeds = getActiveMedicationsAt(today);
  const pastMeds = state.medications
    .filter((m) => m.endDate && m.endDate < today)
    .sort((a, b) => (b.endDate || '').localeCompare(a.endDate || ''));

  return `
    <div class="card">
      <div class="card-header">
        <div>
          <h2 class="card-title">${icon('pill')} ${escapeHtml(t(lang, 'meds.activeTitle'))}</h2>
          <div style="font-size:0.82rem;color:var(--text-muted);">${escapeHtml(t(lang, 'meds.activeSub'))}</div>
        </div>
        <button class="btn btn-primary btn-sm" data-action="open-med-modal">${escapeHtml(t(lang, 'actions.newMed'))}</button>
      </div>

      ${activeMeds.length ? activeMeds.map((m) => {
        const d = m.doses || {};
        const stats = getMedDailyStats(m);
        const usage = m.startDate ? diffCalendar(m.startDate, today, lang) : null;
        return `
          <div class="swipe-item med-swipe" data-swipe-width="148">
            <div class="swipe-actions">
              <button class="swipe-btn swipe-btn-edit" data-edit-med="${m.id}">${escapeHtml(t(lang, 'actions.edit'))}</button>
              <button class="swipe-btn swipe-btn-delete" data-delete-med="${m.id}">${escapeHtml(t(lang, 'actions.delete'))}</button>
            </div>
            <div class="swipe-content" style="border:1px solid var(--border);border-radius:var(--radius-sm);padding:14px;">
              <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px;flex-wrap:wrap;">
                <div>
                  <strong style="font-size:1.05rem;">${escapeHtml(m.name)}</strong>
                  ${m.activeIngredient ? `<span style="color:var(--text-muted);font-size:0.86rem;"> (${escapeHtml(m.activeIngredient)})</span>` : ''}
                  <div style="font-size:0.82rem;color:var(--text-muted);margin-top:4px;">
                    ${escapeHtml(t(lang, 'meds.start'))}: <strong>${escapeHtml(formatDateTR(m.startDate, lang))}</strong>
                  </div>
                  <div style="font-size:0.82rem;color:var(--text-muted);margin-top:2px;">
                    ${escapeHtml(t(lang, 'meds.unit'))}: <strong>${escapeHtml(m.unitStrength)} ${escapeHtml(m.unitLabel)}</strong>
                  </div>
                  ${usage ? `
                    <div style="font-size:0.84rem;color:var(--primary-soft-text);margin-top:3px;">
                      ${escapeHtml(t(lang, 'meds.usageDuration'))}: <strong>${escapeHtml(usage.shortFormatted)}</strong>
                    </div>
                  ` : ''}
                </div>
                <span class="badge badge-primary">${escapeHtml(t(lang, 'meds.dailyTotal'))}: ${stats.totalStrength} ${escapeHtml(m.unitLabel)}</span>
              </div>

              <div class="dose-slots">
                <div class="dose-slot">
                  <div class="dose-slot-lbl">${escapeHtml(t(lang, 'meds.morning'))}</div>
                  <div class="dose-slot-val">${d.morning || 0} <small>(${(Number(d.morning) || 0) * m.unitStrength} ${escapeHtml(m.unitLabel)})</small></div>
                </div>
                <div class="dose-slot">
                  <div class="dose-slot-lbl">${escapeHtml(t(lang, 'meds.noon'))}</div>
                  <div class="dose-slot-val">${d.noon || 0} <small>(${(Number(d.noon) || 0) * m.unitStrength} ${escapeHtml(m.unitLabel)})</small></div>
                </div>
                <div class="dose-slot">
                  <div class="dose-slot-lbl">${escapeHtml(t(lang, 'meds.evening'))}</div>
                  <div class="dose-slot-val">${d.evening || 0} <small>(${(Number(d.evening) || 0) * m.unitStrength} ${escapeHtml(m.unitLabel)})</small></div>
                </div>
                <div class="dose-slot">
                  <div class="dose-slot-lbl">${escapeHtml(t(lang, 'meds.night'))}</div>
                  <div class="dose-slot-val">${d.night || 0} <small>(${(Number(d.night) || 0) * m.unitStrength} ${escapeHtml(m.unitLabel)})</small></div>
                </div>
              </div>

              ${m.doctorNote ? `<div style="font-size:0.84rem;color:var(--text-muted);">${icon('note', 'ico-sm')} ${escapeHtml(m.doctorNote)}</div>` : ''}
            </div>
          </div>
        `;
      }).join('') : `<div class="empty-state">${escapeHtml(t(lang, 'meds.noActive'))}</div>`}
    </div>

    ${activeMeds.length ? `
      <div class="card">
        <div class="card-header">
          <h2 class="card-title">${icon('stethoscope')} ${escapeHtml(t(lang, 'meds.doctorTableTitle'))}</h2>
        </div>
        <div class="table-wrap desktop-table-wrap">
          <table>
            <thead>
              <tr>
                <th>${escapeHtml(t(lang, 'meds.colMed'))}</th>
                <th>${escapeHtml(t(lang, 'meds.morning'))}</th>
                <th>${escapeHtml(t(lang, 'meds.noon'))}</th>
                <th>${escapeHtml(t(lang, 'meds.evening'))}</th>
                <th>${escapeHtml(t(lang, 'meds.night'))}</th>
                <th>${escapeHtml(t(lang, 'meds.colTotal'))}</th>
              </tr>
            </thead>
            <tbody>
              ${activeMeds.map((m) => {
                const d = m.doses || {};
                const stats = getMedDailyStats(m);
                return `
                  <tr>
                    <td><strong>${escapeHtml(m.name)}</strong><br/><small style="color:var(--text-muted)">${escapeHtml(m.activeIngredient || '')}</small></td>
                    <td>${d.morning || 0}</td>
                    <td>${d.noon || 0}</td>
                    <td>${d.evening || 0}</td>
                    <td>${d.night || 0}</td>
                    <td><strong>${stats.totalStrength} ${escapeHtml(m.unitLabel)}</strong></td>
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
        </div>
        <div class="mobile-card-list">
          ${activeMeds.map((m) => {
            const d = m.doses || {};
            const stats = getMedDailyStats(m);
            return `
              <div class="mobile-mini-card">
                <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
                  <div>
                    <strong>${escapeHtml(m.name)}</strong>
                    ${m.activeIngredient ? `<div style="font-size:0.76rem;color:var(--text-muted);">${escapeHtml(m.activeIngredient)}</div>` : ''}
                  </div>
                  <span class="badge badge-primary">${stats.totalStrength} ${escapeHtml(m.unitLabel)}</span>
                </div>
                <div class="mini-doses-row">
                  <div class="mini-dose-pill"><span>${escapeHtml(t(lang, 'meds.morning'))}</span><strong>${d.morning || 0}</strong></div>
                  <div class="mini-dose-pill"><span>${escapeHtml(t(lang, 'meds.noon'))}</span><strong>${d.noon || 0}</strong></div>
                  <div class="mini-dose-pill"><span>${escapeHtml(t(lang, 'meds.evening'))}</span><strong>${d.evening || 0}</strong></div>
                  <div class="mini-dose-pill"><span>${escapeHtml(t(lang, 'meds.night'))}</span><strong>${d.night || 0}</strong></div>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      </div>
    ` : ''}

    <div class="card">
      <div class="card-header">
        <h2 class="card-title">${icon('history')} ${escapeHtml(t(lang, 'meds.pastTitle'))}</h2>
      </div>
      ${pastMeds.length ? pastMeds.map((m) => {
        const stats = getMedDailyStats(m);
        return `
          <div class="swipe-item med-swipe" data-swipe-width="148">
            <div class="swipe-actions">
              <button class="swipe-btn swipe-btn-edit" data-edit-med="${m.id}">${escapeHtml(t(lang, 'actions.edit'))}</button>
              <button class="swipe-btn swipe-btn-delete" data-delete-med="${m.id}">${escapeHtml(t(lang, 'actions.delete'))}</button>
            </div>
            <div class="swipe-content" style="border:1px solid var(--border);border-radius:var(--radius-sm);padding:12px 14px;">
              <strong>${escapeHtml(m.name)}</strong> (${stats.totalStrength} ${escapeHtml(m.unitLabel)}/${escapeHtml(t(lang, 'units.perDay'))})
              <div style="font-size:0.8rem;color:var(--text-muted);margin-top:2px;">${escapeHtml(formatDateTR(m.startDate, lang))} → ${escapeHtml(formatDateTR(m.endDate, lang))}</div>
            </div>
          </div>
        `;
      }).join('') : `<div class="empty-state" style="padding:18px;">${escapeHtml(t(lang, 'meds.noPast'))}</div>`}
    </div>
  `;
}

export function renderLabs(chartRangeMonths = 12) {
  const state = getState();
  const lang = getLang(state);
  const labs = [...state.labs].sort((a, b) => (b.date || '').localeCompare(a.date || ''));

  return `
    <div class="card">
      <div class="card-header">
        <h2 class="card-title">${icon('chart')} ${escapeHtml(t(lang, 'labs.monthlyTitle'))}</h2>
        <div style="display:flex;align-items:center;gap:8px;">
          <select id="chart-range-select" class="events-select" aria-label="${escapeHtml(t(lang, 'reports.rangeLabel'))}">
            <option value="6" ${chartRangeMonths === 6 ? 'selected' : ''}>${escapeHtml(t(lang, 'reports.r6'))}</option>
            <option value="12" ${chartRangeMonths === 12 ? 'selected' : ''}>${escapeHtml(t(lang, 'reports.r12'))}</option>
            <option value="24" ${chartRangeMonths === 24 ? 'selected' : ''}>${escapeHtml(t(lang, 'reports.r24'))}</option>
            <option value="36" ${chartRangeMonths === 36 ? 'selected' : ''}>${escapeHtml(t(lang, 'reports.r36'))}</option>
            <option value="48" ${chartRangeMonths === 48 ? 'selected' : ''}>${escapeHtml(t(lang, 'reports.r48'))}</option>
            <option value="60" ${chartRangeMonths === 60 ? 'selected' : ''}>${escapeHtml(t(lang, 'reports.r60'))}</option>
            <option value="all" ${chartRangeMonths === 'all' ? 'selected' : ''}>${escapeHtml(t(lang, 'reports.rAll'))}</option>
          </select>
          <button class="btn btn-secondary btn-sm" data-action="chart-fullscreen" title="Tam Ekran" aria-label="Tam Ekran">${icon('maximize', 'ico-sm')}</button>
        </div>
      </div>
      ${renderMonthlyChart(state.events, state.medications, chartRangeMonths)}
    </div>

    <div class="grid-2">
      <div class="card">
        <div class="card-header">
          <h2 class="card-title">${icon('clock')} ${escapeHtml(t(lang, 'labs.timeOfDayTitle'))}</h2>
        </div>
        ${renderTimeOfDayChart(state.events)}
      </div>

      <div class="card">
        <div class="card-header">
          <h2 class="card-title">${icon('zap')} ${escapeHtml(t(lang, 'labs.triggersTitle'))}</h2>
        </div>
        ${renderTriggersChart(state.events)}
      </div>
    </div>

    <div class="card">
      <div class="card-header">
        <h2 class="card-title">${icon('flask')} ${escapeHtml(t(lang, 'labs.labsTitle'))}</h2>
        <button class="btn btn-primary btn-sm" data-action="open-lab-modal">${escapeHtml(t(lang, 'actions.newLab'))}</button>
      </div>
      ${labs.length ? `
        <div class="table-wrap desktop-table-wrap">
          <table>
            <thead>
              <tr>
                <th>${escapeHtml(t(lang, 'labs.colDate'))}</th>
                <th>${escapeHtml(t(lang, 'labs.colCategory'))}</th>
                <th>${escapeHtml(t(lang, 'labs.colResult'))}</th>
                <th>${escapeHtml(t(lang, 'labs.colRef'))}</th>
                <th>${escapeHtml(t(lang, 'labs.colNote'))}</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              ${labs.map((l) => {
                const cat = t(lang, `labCategories.${l.category}`) || l.category;
                return `
                  <tr>
                    <td>${escapeHtml(formatDateTR(l.date, lang))}</td>
                    <td><span class="badge">${escapeHtml(cat)}</span></td>
                    <td><strong>${escapeHtml(l.title)}</strong>${l.value ? `: ${escapeHtml(l.value)} ${escapeHtml(l.unit || '')}` : ''}</td>
                    <td>${escapeHtml(l.referenceRange || '—')}</td>
                    <td>${escapeHtml(l.notes || '—')}</td>
                    <td style="white-space:nowrap;">
                      <button class="btn btn-secondary btn-sm" data-edit-lab="${l.id}">${escapeHtml(t(lang, 'actions.edit'))}</button>
                      <button class="btn btn-danger btn-sm" data-delete-lab="${l.id}">${escapeHtml(t(lang, 'actions.delete'))}</button>
                    </td>
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
        </div>
        <div class="mobile-card-list">
          ${labs.map((l) => {
            const cat = t(lang, `labCategories.${l.category}`) || l.category;
            return `
              <div class="mobile-mini-card">
                <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;">
                  <strong>${escapeHtml(l.title)}</strong>
                  ${l.value ? `<span class="badge badge-primary">${escapeHtml(l.value)} ${escapeHtml(l.unit || '')}</span>` : ''}
                </div>
                <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:6px;font-size:0.78rem;color:var(--text-muted);">
                  <span>${escapeHtml(formatDateTR(l.date, lang))}</span>
                  <span class="badge">${escapeHtml(cat)}</span>
                  ${l.referenceRange ? `<span>Ref: ${escapeHtml(l.referenceRange)}</span>` : ''}
                </div>
                ${l.notes ? `<div style="font-size:0.8rem;color:var(--text-muted);margin-top:6px;">${escapeHtml(l.notes)}</div>` : ''}
                <div style="display:flex;justify-content:flex-end;gap:6px;margin-top:8px;">
                  <button class="btn btn-secondary btn-sm" data-edit-lab="${l.id}">${escapeHtml(t(lang, 'actions.edit'))}</button>
                  <button class="btn btn-danger btn-sm" data-delete-lab="${l.id}">${escapeHtml(t(lang, 'actions.delete'))}</button>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      ` : `<div class="empty-state">${escapeHtml(t(lang, 'labs.noLabs'))}</div>`}
    </div>
  `;
}

export function renderReports() {
  const state = getState();
  const lang = getLang(state);
  const p = state.profile;

  return `
    <!-- Doktor Raporu -->
    <div class="card">
      <div class="card-header">
        <h2 class="card-title">${icon('stethoscope')} ${escapeHtml(t(lang, 'reports.doctorTitle'))}</h2>
      </div>
      <p style="font-size:0.88rem;color:var(--text-muted);margin-top:0;">
        ${escapeHtml(t(lang, 'reports.doctorDesc'))}
      </p>
      <div class="form-group">
        <label for="report-range">${escapeHtml(t(lang, 'reports.rangeLabel'))}</label>
        <select id="report-range">
          <option value="3">${escapeHtml(t(lang, 'reports.r3'))}</option>
          <option value="6" selected>${escapeHtml(t(lang, 'reports.r6'))}</option>
          <option value="12">${escapeHtml(t(lang, 'reports.r12'))}</option>
          <option value="24">${escapeHtml(t(lang, 'reports.r24'))}</option>
          <option value="36">${escapeHtml(t(lang, 'reports.r36'))}</option>
          <option value="48">${escapeHtml(t(lang, 'reports.r48'))}</option>
          <option value="60">${escapeHtml(t(lang, 'reports.r60'))}</option>
          <option value="all">${escapeHtml(t(lang, 'reports.rAll'))}</option>
        </select>
      </div>
      <button class="btn btn-primary btn-block" data-action="print-report">${icon('printer')} ${escapeHtml(t(lang, 'actions.printReport'))}</button>
    </div>

    <!-- Hasta Profili & Acil Durum Kartı (ICE) -->
    <div class="card">
      <div class="card-header">
        <h2 class="card-title">🆘 ${escapeHtml(t(lang, 'reports.profileTitle'))}</h2>
        <button class="btn btn-emergency btn-sm" data-action="open-ice-modal">${escapeHtml(t(lang, 'actions.viewCard'))}</button>
      </div>
      <form id="profile-form" class="form-grid">
        <div class="form-group">
          <label>${escapeHtml(t(lang, 'reports.patientName'))}</label>
          <input type="text" name="patientName" value="${escapeHtml(p.patientName)}" />
        </div>
        <div class="form-group">
          <label>${escapeHtml(t(lang, 'reports.birthDate'))}</label>
          <input type="date" name="birthDate" value="${escapeHtml(p.birthDate)}" />
        </div>
        <div class="form-group">
          <label>${escapeHtml(t(lang, 'reports.bloodType'))}</label>
          <input type="text" name="bloodType" value="${escapeHtml(p.bloodType)}" />
        </div>
        <div class="form-group">
          <label>${escapeHtml(t(lang, 'reports.allergies'))}</label>
          <input type="text" name="allergies" value="${escapeHtml(p.allergies)}" />
        </div>
        <div class="form-group">
          <label>${escapeHtml(t(lang, 'reports.iceName'))}</label>
          <input type="text" name="emergencyContactName" value="${escapeHtml(p.emergencyContactName)}" />
        </div>
        <div class="form-group">
          <label>${escapeHtml(t(lang, 'reports.icePhone'))}</label>
          <input type="tel" name="emergencyContactPhone" value="${escapeHtml(p.emergencyContactPhone)}" />
        </div>
        <div class="form-group">
          <label>${escapeHtml(t(lang, 'reports.doctorName'))}</label>
          <input type="text" name="doctorName" value="${escapeHtml(p.doctorName)}" />
        </div>
        <div class="form-group">
          <label>${escapeHtml(t(lang, 'reports.doctorPhone'))}</label>
          <input type="tel" name="doctorPhone" value="${escapeHtml(p.doctorPhone)}" />
        </div>
        <div class="form-group full">
          <label>${escapeHtml(t(lang, 'reports.iceNote'))}</label>
          <textarea name="notes" rows="2">${escapeHtml(p.notes)}</textarea>
        </div>
        <div class="form-group full" style="flex-direction:row;justify-content:flex-end;">
          <button type="submit" class="btn btn-primary">${escapeHtml(t(lang, 'actions.saveProfile'))}</button>
        </div>
      </form>
    </div>
  `;
}

export function renderSettings() {
  const state = getState();
  const lang = getLang(state);
  const theme = state.settings.theme || 'light';

  return `
    <!-- Uygulama Ayarları -->
    <div class="card">
      <div class="card-header">
        <h2 class="card-title">${icon('settings')} ${escapeHtml(t(lang, 'settings.title'))}</h2>
        <span class="badge badge-primary">${escapeHtml(APP_VERSION)}</span>
      </div>
      <div class="form-grid">
        <div class="form-group">
          <label for="setting-lang-select">${escapeHtml(t(lang, 'settings.language'))}</label>
          <select id="setting-lang-select">
            <option value="tr" ${lang === 'tr' ? 'selected' : ''}>Türkçe</option>
            <option value="en" ${lang === 'en' ? 'selected' : ''}>English</option>
            <option value="de" ${lang === 'de' ? 'selected' : ''}>Deutsch</option>
          </select>
        </div>
        <div class="form-group">
          <label for="setting-theme-select">${escapeHtml(t(lang, 'settings.theme'))}</label>
          <select id="setting-theme-select">
            <option value="dark" ${theme === 'dark' ? 'selected' : ''}>${escapeHtml(t(lang, 'settings.themeDark'))}</option>
            <option value="light" ${theme === 'light' ? 'selected' : ''}>${escapeHtml(t(lang, 'settings.themeLight'))}</option>
          </select>
        </div>
      </div>
    </div>

    <!-- Google Tablolar Senkronizasyonu -->
    <details class="card sync-accordion">
      <summary class="card-header">
        <div>
          <h2 class="card-title">${icon('table')} ${escapeHtml(t(lang, 'settings.syncTitle'))}</h2>
          <div style="font-size:0.78rem;color:var(--text-muted);margin-top:3px;">
            ${escapeHtml(t(lang, 'settings.syncLast'))}: ${state.settings?.lastSyncAt ? escapeHtml(formatDateTimeTR(state.settings.lastSyncAt, lang)) : escapeHtml(t(lang, 'settings.syncNever'))}
          </div>
        </div>
        <span class="event-chevron" aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"/></svg>
        </span>
      </summary>
      <p style="font-size:0.86rem;color:var(--text-muted);margin-top:0;">
        ${escapeHtml(t(lang, 'settings.syncDesc'))}
      </p>
      <div class="form-grid">
        <div class="form-group full">
          <label for="sync-url-input">${escapeHtml(t(lang, 'settings.syncUrl'))}</label>
          <input type="url" id="sync-url-input" value="${escapeHtml(state.settings?.syncUrl || '')}" placeholder="https://script.google.com/macros/s/.../exec" />
        </div>
        <div class="form-group full">
          <label for="sync-token-input">${escapeHtml(t(lang, 'settings.syncToken'))}</label>
          <input type="password" id="sync-token-input" value="${escapeHtml(state.settings?.syncToken || '')}" placeholder="SECRET_TOKEN" />
        </div>
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;">
        <button class="btn btn-primary btn-sm" data-action="sync-pull">${icon('download')} ${escapeHtml(t(lang, 'settings.syncPull'))}</button>
        <button class="btn btn-secondary btn-sm" data-action="sync-push">${icon('upload')} ${escapeHtml(t(lang, 'settings.syncPush'))}</button>
      </div>
    </details>

    <!-- Yedekleme & Google Tablolar (CSV) -->
    <div class="card">
      <div class="card-header">
        <h2 class="card-title">${icon('save')} ${escapeHtml(t(lang, 'reports.backupTitle'))}</h2>
      </div>
      <p style="font-size:0.88rem;color:var(--text-muted);margin-top:0;">
        ${escapeHtml(t(lang, 'reports.backupDesc'))}
      </p>
      <div style="display:flex;flex-direction:column;gap:8px;">
        <button class="btn btn-primary" data-action="export-json">${icon('download')} ${escapeHtml(t(lang, 'actions.exportJson'))}</button>
        <label class="btn btn-secondary" style="cursor:pointer;">
          ${icon('upload')} ${escapeHtml(t(lang, 'actions.importJson'))}
          <input type="file" id="import-json-input" accept=".json,application/json" style="display:none;" />
        </label>
        <div class="grid-2" style="gap:8px;margin-top:4px;">
          <button class="btn btn-secondary btn-sm" data-action="export-events-csv">${icon('table')} ${escapeHtml(t(lang, 'actions.exportEventsCsv'))}</button>
          <button class="btn btn-secondary btn-sm" data-action="export-meds-csv">${icon('pill')} ${escapeHtml(t(lang, 'actions.exportMedsCsv'))}</button>
        </div>
        <div style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-top:10px;padding-top:12px;border-top:1px solid var(--border);">
          <button type="button" class="btn btn-secondary btn-sm" data-action="load-demo">${escapeHtml(t(lang, 'actions.loadDemo'))}</button>
          <button type="button" class="btn btn-danger btn-sm" data-action="clear-all">${escapeHtml(t(lang, 'actions.clearAll'))}</button>
        </div>
      </div>
    </div>
  `;
}

export function buildPrintReportHTML(rangeMonths) {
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

  return `
    <div style="font-family: sans-serif; padding: 12px;">
      <div style="display:flex;justify-content:space-between;border-bottom:2px solid #0f766e;padding-bottom:8px;margin-bottom:14px;">
        <div>
          <h1 style="margin:0;font-size:20px;color:#0f766e;">EpiTakip — ${escapeHtml(t(lang, 'reports.doctorTitle'))}</h1>
          <div style="font-size:12px;color:#475569;">${escapeHtml(t(lang, 'reports.rangeLabel'))}: ${escapeHtml(rangeText)} • ${escapeHtml(formatDateTR(todayISO(), lang))}</div>
        </div>
        <div style="text-align:right;font-size:12px;">
          <strong>${escapeHtml(t(lang, 'reports.patientName'))}:</strong> ${escapeHtml(p.patientName || '—')}<br/>
          <strong>${escapeHtml(t(lang, 'reports.doctorName'))}:</strong> ${escapeHtml(p.doctorName || '—')}
        </div>
      </div>

      <div class="print-section">
        <h2 style="font-size:14px;margin:0 0 6px;">1. ${escapeHtml(t(lang, 'meds.activeTitle'))}</h2>
        ${activeMeds.length ? `
          <table class="print-table">
            <thead>
              <tr>
                <th>${escapeHtml(t(lang, 'meds.colMed'))}</th>
                <th>${escapeHtml(t(lang, 'meds.start'))}</th>
                <th>${escapeHtml(t(lang, 'meds.morning'))}</th>
                <th>${escapeHtml(t(lang, 'meds.noon'))}</th>
                <th>${escapeHtml(t(lang, 'meds.evening'))}</th>
                <th>${escapeHtml(t(lang, 'meds.night'))}</th>
                <th>${escapeHtml(t(lang, 'meds.colTotal'))}</th>
              </tr>
            </thead>
            <tbody>
              ${activeMeds.map((m) => {
                const d = m.doses || {};
                const stats = getMedDailyStats(m);
                return `<tr>
                  <td>${escapeHtml(m.name)} (${escapeHtml(m.activeIngredient || '-')})</td>
                  <td>${escapeHtml(formatDateTR(m.startDate, lang))}</td>
                  <td>${d.morning || 0}</td><td>${d.noon || 0}</td><td>${d.evening || 0}</td><td>${d.night || 0}</td>
                  <td><strong>${stats.totalStrength} ${escapeHtml(m.unitLabel)}</strong></td>
                </tr>`;
              }).join('')}
            </tbody>
          </table>
        ` : `<p style="font-size:12px;">${escapeHtml(t(lang, 'meds.noActive'))}</p>`}
      </div>

      <div class="print-section">
        <h2 style="font-size:14px;margin:0 0 6px;">2. ${escapeHtml(t(lang, 'nav.events'))} (${events.length})</h2>
        ${events.length ? `
          <table class="print-table">
            <thead>
              <tr>
                <th>${escapeHtml(t(lang, 'labs.colDate'))}</th>
                <th>${escapeHtml(t(lang, 'labs.colCategory'))}</th>
                <th>↔</th>
                <th>${escapeHtml(t(lang, 'units.min'))}</th>
                <th>${escapeHtml(t(lang, 'labs.colNote'))}</th>
              </tr>
            </thead>
            <tbody>
              ${events.map((ev, idx) => {
                const gap = idx < events.length - 1 ? diffCalendar(events[idx + 1].dateTime, ev.dateTime, lang).shortFormatted : '—';
                return `<tr>
                  <td>${escapeHtml(formatDateTimeTR(ev.dateTime, lang))}</td>
                  <td>${escapeHtml(getEventTypeLabel(ev.type, lang))}</td>
                  <td>${escapeHtml(gap)}</td>
                  <td>${ev.durationMinutes ? `${escapeHtml(ev.durationMinutes)} ${escapeHtml(t(lang, 'units.min'))}` : '—'}</td>
                  <td>${escapeHtml([ev.duringNotes, (ev.triggers || []).join(', ')].filter(Boolean).join(' | ') || '—')}</td>
                </tr>`;
              }).join('')}
            </tbody>
          </table>
        ` : `<p style="font-size:12px;">${escapeHtml(t(lang, 'events.noneFound'))}</p>`}
      </div>

      ${labs.length ? `
        <div class="print-section">
          <h2 style="font-size:14px;margin:0 0 6px;">3. ${escapeHtml(t(lang, 'labs.labsTitle'))}</h2>
          <table class="print-table">
            <thead><tr><th>${escapeHtml(t(lang, 'labs.colDate'))}</th><th>${escapeHtml(t(lang, 'labs.colResult'))}</th><th>${escapeHtml(t(lang, 'labs.colNote'))}</th></tr></thead>
            <tbody>
              ${labs.map((l) => `<tr>
                <td>${escapeHtml(formatDateTR(l.date, lang))}</td>
                <td>${escapeHtml(l.title)}: ${escapeHtml(l.value || '—')} ${escapeHtml(l.unit || '')}</td>
                <td>${escapeHtml(l.notes || '—')}</td>
              </tr>`).join('')}
            </tbody>
          </table>
        </div>
      ` : ''}
    </div>
  `;
}
