import {
  EVENT_TYPES,
  LAB_CATEGORIES,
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
import {
  renderMonthlyChart,
  renderTimeOfDayChart,
  renderTriggersChart
} from './charts.js';

function getEventTypeMeta(type) {
  return EVENT_TYPES.find((t) => t.value === type) || EVENT_TYPES[EVENT_TYPES.length - 1];
}

function getLongestStreak(sortedDescEvents) {
  if (!sortedDescEvents.length) return null;
  let best = diffCalendar(sortedDescEvents[0].dateTime, new Date());
  for (let i = 0; i < sortedDescEvents.length - 1; i++) {
    const gap = diffCalendar(sortedDescEvents[i + 1].dateTime, sortedDescEvents[i].dateTime);
    if (gap.totalDays > best.totalDays) best = gap;
  }
  return best;
}

export function renderDashboard() {
  const state = getState();
  const events = getSortedEvents('all');
  const latest = events[0];
  const activeMeds = getActiveMedicationsAt(todayISO());

  const sinceLatest = latest ? diffCalendar(latest.dateTime, new Date()) : null;
  const longest = getLongestStreak(events);
  const oneYearAgo = new Date();
  oneYearAgo.setFullYear(oneYearAgo.getFullYear() - 1);
  const lastYearCount = events.filter((e) => new Date(e.dateTime) >= oneYearAgo).length;

  const isEmpty = !events.length && !state.medications.length;

  return `
    ${isEmpty ? `
      <div class="card" style="border-color: var(--primary); background: var(--primary-soft); color: var(--primary-soft-text);">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;">
          <div>
            <strong>Hoş Geldiniz!</strong> Uygulama şu an boş. İsterseniz nasıl göründüğünü görmek için örnek hasta verisi yükleyebilir veya doğrudan kendi kaydınızı ekleyebilirsiniz.
          </div>
          <div style="display:flex;gap:8px;">
            <button class="btn btn-primary btn-sm" data-action="load-demo">Örnek Veri Yükle</button>
          </div>
        </div>
      </div>
    ` : ''}

    <section class="hero-card">
      <div class="hero-label">Son Olaydan Bu Yana Geçen Süre</div>
      ${sinceLatest ? `
        <div class="hero-value">${escapeHtml(sinceLatest.formatted)}</div>
        <div class="hero-sub">
          Toplam <strong>${sinceLatest.totalDays} gün</strong> • Son kayıt: ${escapeHtml(formatDateTimeTR(latest.dateTime))} (${escapeHtml(getEventTypeMeta(latest.type).label)})
        </div>
      ` : `
        <div class="hero-value">Henüz Olay Yok</div>
        <div class="hero-sub">Sağ üstteki "+ Olay Ekle" butonundan ilk kaydınızı oluşturabilirsiniz.</div>
      `}
    </section>

    <div class="grid-3" style="margin-bottom:16px;">
      <div class="stat-card">
        <div class="stat-label">En Uzun Nöbetsiz Süre</div>
        <div class="stat-value">${longest ? escapeHtml(longest.formatted) : '—'}</div>
        <div class="stat-sub">${longest ? `${longest.totalDays} gün rekor` : 'Kayıt bekleniyor'}</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">Son 1 Yıldaki Olay</div>
        <div class="stat-value">${lastYearCount}</div>
        <div class="stat-sub">Toplam kayıt: ${events.length}</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">Aktif İlaç Sayısı</div>
        <div class="stat-value">${activeMeds.length}</div>
        <div class="stat-sub">Rejim bazlı takip aktif</div>
      </div>
    </div>

    <div class="grid-2">
      <div class="card">
        <div class="card-header">
          <h2 class="card-title">${icon('pill')} Güncel Günlük İlaç Düzeni</h2>
          <button class="btn btn-secondary btn-sm" data-nav="meds">Tümünü Yönet</button>
        </div>
        ${activeMeds.length ? activeMeds.map((m) => {
          const stats = getMedDailyStats(m);
          const d = m.doses || {};
          return `
            <div style="padding:10px 0;border-bottom:1px solid var(--border);">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
                <strong>${escapeHtml(m.name)}</strong>
                <span class="badge badge-primary">${stats.totalStrength} ${escapeHtml(m.unitLabel)} / gün</span>
              </div>
              <div style="font-size:0.84rem;color:var(--text-muted);margin-top:4px;">
                Sabah: <strong>${d.morning || 0}</strong> • Öğle: <strong>${d.noon || 0}</strong> • Akşam: <strong>${d.evening || 0}</strong> • Gece: <strong>${d.night || 0}</strong>
              </div>
            </div>
          `;
        }).join('') : `
          <div class="empty-state" style="padding:20px 8px;">
            Aktif ilaç kaydı yok. <br/>
            <button class="btn btn-primary btn-sm" style="margin-top:10px;" data-action="open-med-modal">+ İlaç Ekle</button>
          </div>
        `}
      </div>

      <div class="card">
        <div class="card-header">
          <h2 class="card-title">${icon('zap')} Son Kayıtlar</h2>
          <button class="btn btn-secondary btn-sm" data-nav="events">Zaman Çizelgesi</button>
        </div>
        ${events.length ? events.slice(0, 3).map((ev) => {
          const meta = getEventTypeMeta(ev.type);
          return `
            <div style="padding:10px 0;border-bottom:1px solid var(--border);display:flex;justify-content:space-between;align-items:center;gap:10px;">
              <div>
                <div style="font-weight:600;font-size:0.92rem;">${escapeHtml(formatDateTimeTR(ev.dateTime))}</div>
                <div style="font-size:0.82rem;color:var(--text-muted);">${escapeHtml(ev.duringNotes || ev.beforeNotes || 'Detay notu yok')}</div>
              </div>
              <span class="badge ${meta.badge}">${escapeHtml(meta.label.split(' ')[0])}</span>
            </div>
          `;
        }).join('') : `
          <div class="empty-state" style="padding:20px 8px;">Henüz olay kaydı bulunmuyor.</div>
        `}
      </div>
    </div>
  `;
}

export function renderEvents(typeFilter = 'all') {
  const events = getSortedEvents(typeFilter);

  const toolbar = `
    <div class="events-toolbar">
      <div class="events-filter-group">
        <button class="filter-pill ${typeFilter === 'all' ? 'active' : ''}" data-filter-type="all">Tümü</button>
        <select class="events-select" id="event-type-select" aria-label="Olay Türü Seçimi">
          <option value="all" ${typeFilter === 'all' ? 'selected' : ''}>Tür Seçin (Tümü)</option>
          ${EVENT_TYPES.map((t) => `
            <option value="${t.value}" ${typeFilter === t.value ? 'selected' : ''}>
              ${escapeHtml(t.label.split(' (')[0])}
            </option>
          `).join('')}
        </select>
      </div>
      <button class="btn btn-primary btn-sm" data-action="open-event-modal">+ Olay Ekle</button>
    </div>
  `;

  if (!events.length) {
    return `
      ${toolbar}
      <div class="card empty-state">
        <p>Bu filtreye uygun olay kaydı bulunamadı.</p>
      </div>
    `;
  }

  const timelineItems = events.map((ev, idx) => {
    const meta = getEventTypeMeta(ev.type);
    const activeMedsAtEvent = getActiveMedicationsAt(ev.dateTime.slice(0, 10));
    const medSummary = activeMedsAtEvent.length
      ? activeMedsAtEvent.map((m) => `${m.name} (${getMedDailyStats(m).totalStrength} ${m.unitLabel}/gün)`).join(' • ')
      : 'Bu tarihte kayıtlı aktif ilaç yok';

    let intervalHtml = '';
    if (idx < events.length - 1) {
      const older = events[idx + 1];
      const gap = diffCalendar(older.dateTime, ev.dateTime);
      const toneClass = gap.totalDays >= 365 ? 'is-long' : 'is-short';
      intervalHtml = `
        <div class="interval-connector">
          <div class="interval-badge ${toneClass}">↕ ${escapeHtml(gap.shortFormatted)}</div>
        </div>
      `;
    }

    return `
      <div class="swipe-item" data-swipe-width="148">
        <div class="swipe-actions">
          <button class="swipe-btn swipe-btn-edit" data-edit-event="${ev.id}">Düzenle</button>
          <button class="swipe-btn swipe-btn-delete" data-delete-event="${ev.id}">Sil</button>
        </div>
        <article class="swipe-content event-card" data-toggle-event="${ev.id}">
          <div class="event-summary-row">
            <div>
              <div class="event-date">${escapeHtml(formatDateTimeTR(ev.dateTime))}</div>
              <div class="event-meta">
                <span class="badge ${meta.badge}">${escapeHtml(meta.label)}</span>
                ${ev.durationMinutes ? `<span class="badge">${icon('clock', 'ico-sm')} ${escapeHtml(ev.durationMinutes)} dk</span>` : ''}
                ${ev.severity ? `<span class="badge">Şiddet: ${escapeHtml(ev.severity)}</span>` : ''}
              </div>
            </div>
            <span class="event-chevron" aria-hidden="true">▾</span>
          </div>

          <div class="event-details">
            ${(ev.consciousnessLost || ev.injury || (ev.triggers && ev.triggers.length)) ? `
              <div class="event-meta" style="margin-top:0;">
                ${ev.consciousnessLost ? `<span class="badge badge-danger">Bilinç Kaybı</span>` : ''}
                ${ev.injury ? `<span class="badge badge-warning">Düşme / Yaralanma</span>` : ''}
                ${(ev.triggers || []).map((tr) => `<span class="badge">${icon('zap', 'ico-sm')} ${escapeHtml(tr)}</span>`).join('')}
              </div>
            ` : ''}

            ${(ev.beforeNotes || ev.duringNotes || ev.afterNotes) ? `
              <div class="event-notes">
                ${ev.beforeNotes ? `<div><strong>Öncesi:</strong> ${escapeHtml(ev.beforeNotes)}</div>` : ''}
                ${ev.duringNotes ? `<div><strong>Sırası:</strong> ${escapeHtml(ev.duringNotes)}</div>` : ''}
                ${ev.afterNotes ? `<div><strong>Sonrası:</strong> ${escapeHtml(ev.afterNotes)}</div>` : ''}
              </div>
            ` : '<div class="event-notes" style="color:var(--text-muted);">Ek detay notu girilmemiş.</div>'}

            <div class="event-meds-snapshot">
              ${icon('pill', 'ico-sm')} <strong>O tarihteki ilaç rejimi:</strong> ${escapeHtml(medSummary)}
            </div>
          </div>
        </article>
      </div>
      ${intervalHtml}
    `;
  }).join('');

  return `
    ${toolbar}
    <div style="font-size:0.8rem;color:var(--text-muted);margin-bottom:10px;">
      Detaylar için kayda tıklayın • Düzenle / Sil için sola kaydırın
    </div>
    <div class="timeline">${timelineItems}</div>
  `;
}

export function renderMeds() {
  const state = getState();
  const today = todayISO();
  const activeMeds = getActiveMedicationsAt(today);
  const pastMeds = state.medications
    .filter((m) => m.endDate && m.endDate < today)
    .sort((a, b) => (b.endDate || '').localeCompare(a.endDate || ''));

  return `
    <div class="card">
      <div class="card-header">
        <div>
          <h2 class="card-title">${icon('pill')} Aktif İlaç Rejimi</h2>
          <div style="font-size:0.82rem;color:var(--text-muted);">Her gün giriş yapmanıza gerek yok • Doz Değiştir / Düzenle / Sil için sola kaydırın</div>
        </div>
        <button class="btn btn-primary btn-sm" data-action="open-med-modal">+ Yeni İlaç Ekle</button>
      </div>

      ${activeMeds.length ? activeMeds.map((m) => {
        const d = m.doses || {};
        const stats = getMedDailyStats(m);
        const usage = m.startDate ? diffCalendar(m.startDate, today) : null;
        return `
          <div class="swipe-item med-swipe" data-swipe-width="240">
            <div class="swipe-actions">
              <button class="swipe-btn swipe-btn-dose" data-change-dose="${m.id}">Doz Değiştir</button>
              <button class="swipe-btn swipe-btn-edit" data-edit-med="${m.id}">Düzenle</button>
              <button class="swipe-btn swipe-btn-delete" data-delete-med="${m.id}">Sil</button>
            </div>
            <div class="swipe-content" style="border:1px solid var(--border);border-radius:var(--radius-sm);padding:14px;">
              <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px;flex-wrap:wrap;">
                <div>
                  <strong style="font-size:1.05rem;">${escapeHtml(m.name)}</strong>
                  ${m.activeIngredient ? `<span style="color:var(--text-muted);font-size:0.86rem;"> (${escapeHtml(m.activeIngredient)})</span>` : ''}
                  <div style="font-size:0.82rem;color:var(--text-muted);margin-top:3px;">
                    Başlangıç: <strong>${escapeHtml(formatDateTR(m.startDate))}</strong> • Birim: ${escapeHtml(m.unitStrength)} ${escapeHtml(m.unitLabel)}
                  </div>
                  ${usage ? `
                    <div style="font-size:0.84rem;color:var(--primary-soft-text);margin-top:3px;font-weight:600;">
                      Bu doz kullanım süresi: ${escapeHtml(usage.shortFormatted)}
                    </div>
                  ` : ''}
                </div>
                <span class="badge badge-primary">Günlük Toplam: ${stats.totalStrength} ${escapeHtml(m.unitLabel)}</span>
              </div>

              <div class="dose-slots">
                <div class="dose-slot">
                  <div class="dose-slot-lbl">Sabah</div>
                  <div class="dose-slot-val">${d.morning || 0} <small>(${(Number(d.morning) || 0) * m.unitStrength} ${escapeHtml(m.unitLabel)})</small></div>
                </div>
                <div class="dose-slot">
                  <div class="dose-slot-lbl">Öğle</div>
                  <div class="dose-slot-val">${d.noon || 0} <small>(${(Number(d.noon) || 0) * m.unitStrength} ${escapeHtml(m.unitLabel)})</small></div>
                </div>
                <div class="dose-slot">
                  <div class="dose-slot-lbl">Akşam</div>
                  <div class="dose-slot-val">${d.evening || 0} <small>(${(Number(d.evening) || 0) * m.unitStrength} ${escapeHtml(m.unitLabel)})</small></div>
                </div>
                <div class="dose-slot">
                  <div class="dose-slot-lbl">Gece</div>
                  <div class="dose-slot-val">${d.night || 0} <small>(${(Number(d.night) || 0) * m.unitStrength} ${escapeHtml(m.unitLabel)})</small></div>
                </div>
              </div>

              ${m.doctorNote ? `<div style="font-size:0.84rem;color:var(--text-muted);">${icon('note', 'ico-sm')} ${escapeHtml(m.doctorNote)}</div>` : ''}
            </div>
          </div>
        `;
      }).join('') : '<div class="empty-state">Şu an aktif ilaç kaydı bulunmuyor.</div>'}
    </div>

    <!-- Doktor Sunum Tablosu -->
    ${activeMeds.length ? `
      <div class="card">
        <div class="card-header">
          <h2 class="card-title">${icon('stethoscope')} Doktor Sunum Özeti (Günlük İlaç Tablosu)</h2>
        </div>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>İlaç / Etken Madde</th>
                <th>Sabah</th>
                <th>Öğle</th>
                <th>Akşam</th>
                <th>Gece</th>
                <th>Günlük Toplam</th>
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
      </div>
    ` : ''}

    <!-- Geçmiş İlaç Dozları -->
    <div class="card">
      <div class="card-header">
        <h2 class="card-title">${icon('history')} Geçmiş Doz Değişiklikleri</h2>
      </div>
      ${pastMeds.length ? pastMeds.map((m) => {
        const stats = getMedDailyStats(m);
        return `
          <div style="padding:10px 0;border-bottom:1px solid var(--border);display:flex;justify-content:space-between;align-items:center;gap:8px;">
            <div>
              <strong>${escapeHtml(m.name)}</strong> (${stats.totalStrength} ${escapeHtml(m.unitLabel)}/gün)
              <div style="font-size:0.8rem;color:var(--text-muted);">${escapeHtml(formatDateTR(m.startDate))} → ${escapeHtml(formatDateTR(m.endDate))}</div>
            </div>
            <button class="btn btn-ghost btn-sm" data-delete-med="${m.id}" title="Sil">${icon('trash')}</button>
          </div>
        `;
      }).join('') : '<div class="empty-state" style="padding:18px;">Henüz sonlandırılmış eski ilaç dönemi yok.</div>'}
    </div>
  `;
}

export function renderLabs() {
  const state = getState();
  const labs = [...state.labs].sort((a, b) => (b.date || '').localeCompare(a.date || ''));

  return `
    <div class="card">
      <div class="card-header">
        <h2 class="card-title">${icon('chart')} Son 12 Ay Olay Sıklığı ve İlaç Değişimleri</h2>
      </div>
      ${renderMonthlyChart(state.events, state.medications)}
    </div>

    <div class="grid-2">
      <div class="card">
        <div class="card-header">
          <h2 class="card-title">${icon('clock')} Saat Dilimi Dağılımı</h2>
        </div>
        ${renderTimeOfDayChart(state.events)}
      </div>

      <div class="card">
        <div class="card-header">
          <h2 class="card-title">${icon('zap')} Öne Çıkan Tetikleyiciler</h2>
        </div>
        ${renderTriggersChart(state.events)}
      </div>
    </div>

    <div class="card">
      <div class="card-header">
        <h2 class="card-title">${icon('flask')} İlaç Kan Seviyeleri, EEG / MR ve Tetkikler</h2>
        <button class="btn btn-primary btn-sm" data-action="open-lab-modal">+ Tetkik / Sonuç Ekle</button>
      </div>
      ${labs.length ? `
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Tarih</th>
                <th>Kategori</th>
                <th>Başlık / Sonuç</th>
                <th>Referans</th>
                <th>Not</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              ${labs.map((l) => {
                const cat = LAB_CATEGORIES.find((c) => c.value === l.category)?.label || l.category;
                return `
                  <tr>
                    <td>${escapeHtml(formatDateTR(l.date))}</td>
                    <td><span class="badge">${escapeHtml(cat)}</span></td>
                    <td><strong>${escapeHtml(l.title)}</strong>${l.value ? `: ${escapeHtml(l.value)} ${escapeHtml(l.unit || '')}` : ''}</td>
                    <td>${escapeHtml(l.referenceRange || '—')}</td>
                    <td>${escapeHtml(l.notes || '—')}</td>
                    <td style="white-space:nowrap;">
                      <button class="btn btn-secondary btn-sm" data-edit-lab="${l.id}">Düzenle</button>
                      <button class="btn btn-danger btn-sm" data-delete-lab="${l.id}">Sil</button>
                    </td>
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
        </div>
      ` : '<div class="empty-state">Henüz kan seviyesi veya tetkik kaydı eklenmemiş.</div>'}
    </div>
  `;
}

export function renderReports() {
  const state = getState();
  const p = state.profile;

  return `
    <div class="grid-2">
      <!-- Doktor Raporu -->
      <div class="card">
        <div class="card-header">
          <h2 class="card-title">${icon('stethoscope')} Doktor Raporu (PDF / Yazdır)</h2>
        </div>
        <p style="font-size:0.88rem;color:var(--text-muted);margin-top:0;">
          Nöroloji muayenesi öncesi seçtiğiniz döneme ait nöbet/senkop aralığı, ilaç rejimi ve tahlil özetini tek sayfalık PDF olarak oluşturur.
        </p>
        <div class="form-group">
          <label for="report-range">Rapor Kapsamı</label>
          <select id="report-range">
            <option value="3">Son 3 Ay</option>
            <option value="6" selected>Son 6 Ay</option>
            <option value="12">Son 1 Yıl</option>
            <option value="all">Tüm Geçmiş</option>
          </select>
        </div>
        <button class="btn btn-primary btn-block" data-action="print-report">${icon('printer')} Raporu Oluştur / PDF Kaydet</button>
      </div>

      <!-- Yedekleme & Google Tablolar -->
      <div class="card">
        <div class="card-header">
          <h2 class="card-title">${icon('save')} Yedekleme ve Google Tablolar (CSV)</h2>
        </div>
        <p style="font-size:0.88rem;color:var(--text-muted);margin-top:0;">
          Tüm veriler cihazınızda yerel olarak saklanır (diğer uygulamalarınızla karışmaz). Düzenli yedek almanız önerilir.
        </p>
        <div style="display:flex;flex-direction:column;gap:8px;">
          <button class="btn btn-primary" data-action="export-json">${icon('download')} Tam Yedek İndir (JSON)</button>
          <label class="btn btn-secondary" style="cursor:pointer;">
            ${icon('upload')} Yedekten Geri Yükle (JSON)
            <input type="file" id="import-json-input" accept=".json,application/json" style="display:none;" />
          </label>
          <div class="grid-2" style="gap:8px;margin-top:4px;">
            <button class="btn btn-secondary btn-sm" data-action="export-events-csv">${icon('table')} Olaylar CSV (Google Tablolar)</button>
            <button class="btn btn-secondary btn-sm" data-action="export-meds-csv">${icon('pill')} İlaçlar CSV (Google Tablolar)</button>
          </div>
        </div>
      </div>
    </div>

    <!-- Acil Durum Kartı (ICE) Ayarları -->
    <div class="card">
      <div class="card-header">
        <h2 class="card-title">${icon('alert')} Hasta Profili & Acil Durum Kartı (ICE)</h2>
        <button class="btn btn-emergency btn-sm" data-action="open-ice-modal">Kartı Görüntüle</button>
      </div>
      <form id="profile-form" class="form-grid">
        <div class="form-group">
          <label>Hasta Adı Soyadı</label>
          <input type="text" name="patientName" value="${escapeHtml(p.patientName)}" placeholder="Örn: Ahmet Yılmaz" />
        </div>
        <div class="form-group">
          <label>Doğum Tarihi</label>
          <input type="date" name="birthDate" value="${escapeHtml(p.birthDate)}" />
        </div>
        <div class="form-group">
          <label>Kan Grubu</label>
          <input type="text" name="bloodType" value="${escapeHtml(p.bloodType)}" placeholder="Örn: A Rh(+)" />
        </div>
        <div class="form-group">
          <label>Bilinen Alerjiler</label>
          <input type="text" name="allergies" value="${escapeHtml(p.allergies)}" placeholder="Yok veya belirtin" />
        </div>
        <div class="form-group">
          <label>Acil Durumda Aranacak Kişi</label>
          <input type="text" name="emergencyContactName" value="${escapeHtml(p.emergencyContactName)}" placeholder="Ad Soyad / Yakınlık" />
        </div>
        <div class="form-group">
          <label>Acil Kişi Telefonu</label>
          <input type="tel" name="emergencyContactPhone" value="${escapeHtml(p.emergencyContactPhone)}" placeholder="05XX XXX XX XX" />
        </div>
        <div class="form-group">
          <label>Takip Eden Doktor / Nörolog</label>
          <input type="text" name="doctorName" value="${escapeHtml(p.doctorName)}" placeholder="Dr. Adı" />
        </div>
        <div class="form-group">
          <label>Doktor / Hastane Telefonu</label>
          <input type="tel" name="doctorPhone" value="${escapeHtml(p.doctorPhone)}" />
        </div>
        <div class="form-group full">
          <label>Acil Müdahale Notu</label>
          <textarea name="notes" rows="2" placeholder="Örn: Nöbet 5 dakikayı geçerse 112 aranmalı...">${escapeHtml(p.notes)}</textarea>
        </div>
        <div class="form-group full" style="flex-direction:row;justify-content:space-between;align-items:center;flex-wrap:wrap;">
          <button type="submit" class="btn btn-primary">Profili Kaydet</button>
          <div style="display:flex;gap:8px;">
            <button type="button" class="btn btn-secondary btn-sm" data-action="load-demo">Örnek Veri Yükle</button>
            <button type="button" class="btn btn-danger btn-sm" data-action="clear-all">Tüm Verileri Sıfırla</button>
          </div>
        </div>
      </form>
    </div>
  `;
}

export function buildPrintReportHTML(rangeMonths) {
  const state = getState();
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

  const rangeText = rangeMonths === 'all' ? 'Tüm Geçmiş' : `Son ${rangeMonths} Ay`;

  return `
    <div style="font-family: sans-serif; padding: 12px;">
      <div style="display:flex;justify-content:space-between;border-bottom:2px solid #0f766e;padding-bottom:8px;margin-bottom:14px;">
        <div>
          <h1 style="margin:0;font-size:20px;color:#0f766e;">EpiTakip — Nöroloji Takip Raporu</h1>
          <div style="font-size:12px;color:#475569;">Rapor Kapsamı: ${escapeHtml(rangeText)} • Oluşturma: ${escapeHtml(formatDateTR(todayISO()))}</div>
        </div>
        <div style="text-align:right;font-size:12px;">
          <strong>Hasta:</strong> ${escapeHtml(p.patientName || 'Belirtilmedi')}<br/>
          <strong>Doktor:</strong> ${escapeHtml(p.doctorName || '—')}
        </div>
      </div>

      <div class="print-section">
        <h2 style="font-size:14px;margin:0 0 6px;">1. Güncel İlaç Rejimi</h2>
        ${activeMeds.length ? `
          <table class="print-table">
            <thead>
              <tr><th>İlaç</th><th>Başlangıç</th><th>Sabah</th><th>Öğle</th><th>Akşam</th><th>Gece</th><th>Günlük Toplam</th></tr>
            </thead>
            <tbody>
              ${activeMeds.map((m) => {
                const d = m.doses || {};
                const stats = getMedDailyStats(m);
                return `<tr>
                  <td>${escapeHtml(m.name)} (${escapeHtml(m.activeIngredient || '-')})</td>
                  <td>${escapeHtml(formatDateTR(m.startDate))}</td>
                  <td>${d.morning || 0}</td><td>${d.noon || 0}</td><td>${d.evening || 0}</td><td>${d.night || 0}</td>
                  <td><strong>${stats.totalStrength} ${escapeHtml(m.unitLabel)}</strong></td>
                </tr>`;
              }).join('')}
            </tbody>
          </table>
        ` : '<p style="font-size:12px;">Aktif ilaç kaydı yok.</p>'}
      </div>

      <div class="print-section">
        <h2 style="font-size:14px;margin:0 0 6px;">2. Olay / Nöbet Geçmişi (${events.length} kayıt)</h2>
        ${events.length ? `
          <table class="print-table">
            <thead>
              <tr><th>Tarih / Saat</th><th>Tür</th><th>Önceki Olayla Ara</th><th>Süre</th><th>Detay & Tetikleyici</th></tr>
            </thead>
            <tbody>
              ${events.map((ev, idx) => {
                const gap = idx < events.length - 1 ? diffCalendar(events[idx + 1].dateTime, ev.dateTime).shortFormatted : 'İlk kayıt';
                return `<tr>
                  <td>${escapeHtml(formatDateTimeTR(ev.dateTime))}</td>
                  <td>${escapeHtml(getEventTypeMeta(ev.type).label)}</td>
                  <td>${escapeHtml(gap)}</td>
                  <td>${ev.durationMinutes ? `${escapeHtml(ev.durationMinutes)} dk` : '—'}</td>
                  <td>${escapeHtml([ev.duringNotes, (ev.triggers || []).join(', ')].filter(Boolean).join(' | ') || '—')}</td>
                </tr>`;
              }).join('')}
            </tbody>
          </table>
        ` : '<p style="font-size:12px;">Bu dönemde olay kaydı yok.</p>'}
      </div>

      ${labs.length ? `
        <div class="print-section">
          <h2 style="font-size:14px;margin:0 0 6px;">3. Tetkik ve Kan Seviyesi Sonuçları</h2>
          <table class="print-table">
            <thead><tr><th>Tarih</th><th>Tetkik</th><th>Sonuç</th><th>Not</th></tr></thead>
            <tbody>
              ${labs.map((l) => `<tr>
                <td>${escapeHtml(formatDateTR(l.date))}</td>
                <td>${escapeHtml(l.title)}</td>
                <td>${escapeHtml(l.value || '—')} ${escapeHtml(l.unit || '')}</td>
                <td>${escapeHtml(l.notes || '—')}</td>
              </tr>`).join('')}
            </tbody>
          </table>
        </div>
      ` : ''}
    </div>
  `;
}
