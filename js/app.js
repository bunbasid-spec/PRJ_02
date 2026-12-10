import {
  EVENT_TYPES,
  TRIGGER_OPTIONS,
  LAB_CATEGORIES,
  APP_VERSION,
  getState,
  saveEvent,
  deleteEvent,
  saveMedication,
  changeMedicationDose,
  deleteMedication,
  saveLab,
  deleteLab,
  saveProfile,
  setTheme,
  setLanguage,
  setDashboardEventYears,
  setSyncConfig,
  isSyncConfigured,
  pullFromSheets,
  pushToSheets,
  getActiveMedicationsAt,
  getMedDailyStats,
  exportJSONString,
  importJSONString,
  exportEventsCSVString,
  exportMedicationsCSVString,
  loadDemoData,
  clearAllData
} from './store.js';
import {
  escapeHtml,
  todayISO,
  nowDateTimeLocal,
  showToast,
  downloadFile,
  icon
} from './utils.js';
import { getLang, t } from './i18n.js';
import { renderMonthlyChart } from './charts.js';
import { generateReportPDFBlob } from './pdf.js';
import {
  renderDashboard,
  renderEvents,
  renderMeds,
  renderLabs,
  renderReports,
  renderSettings,
  buildPrintReportHTML
} from './views.js';

let activeTab = 'dashboard';
let eventTypeFilter = 'all';
let chartRangeMonths = 12;
let deferredPrompt = null;

const appContent = document.getElementById('app-content');
const modalBackdrop = document.getElementById('modal-backdrop');
const modalCard = document.getElementById('modal-card');
const pageTitle = document.getElementById('page-title');

function closeAllSwipes(except = null) {
  document.querySelectorAll('.swipe-item.open').forEach((item) => {
    if (item !== except) {
      item.classList.remove('open');
      const content = item.querySelector('.swipe-content');
      if (content) content.style.transform = 'translateX(0px)';
    }
  });
}

let justSwiped = false;

function initSwipeGestures() {
  let activeItem = null;
  let contentEl = null;
  let startX = 0;
  let startY = 0;
  let baseOffset = 0;
  let maxW = 148;
  let isHorizontal = null;

  const onStart = (clientX, clientY, target) => {
    const item = target.closest('.swipe-item');
    if (!item || target.closest('.swipe-actions')) return;
    closeAllSwipes(item);
    activeItem = item;
    contentEl = item.querySelector('.swipe-content');
    maxW = Number(item.getAttribute('data-swipe-width')) || 148;
    baseOffset = item.classList.contains('open') ? -maxW : 0;
    startX = clientX;
    startY = clientY;
    isHorizontal = null;
  };

  const onMove = (clientX, clientY) => {
    if (!activeItem || !contentEl) return;
    const dx = clientX - startX;
    const dy = clientY - startY;
    if (isHorizontal === null && (Math.abs(dx) > 6 || Math.abs(dy) > 6)) {
      isHorizontal = Math.abs(dx) > Math.abs(dy);
      if (isHorizontal) activeItem.classList.add('dragging');
    }
    if (!isHorizontal) return;
    justSwiped = true;
    const next = Math.max(-maxW, Math.min(0, baseOffset + dx));
    contentEl.style.transform = `translateX(${next}px)`;
  };

  const onEnd = (clientX) => {
    if (!activeItem || !contentEl) return;
    activeItem.classList.remove('dragging');
    if (isHorizontal) {
      const dx = clientX - startX;
      const finalPos = baseOffset + dx;
      const shouldOpen = finalPos < -(maxW * 0.35);
      activeItem.classList.toggle('open', shouldOpen);
      contentEl.style.transform = shouldOpen ? `translateX(-${maxW}px)` : 'translateX(0px)';
      setTimeout(() => { justSwiped = false; }, 120);
    }
    activeItem = null;
    contentEl = null;
    isHorizontal = null;
  };

  appContent.addEventListener('touchstart', (e) => {
    if (e.touches.length === 1) onStart(e.touches[0].clientX, e.touches[0].clientY, e.target);
  }, { passive: true });
  appContent.addEventListener('touchmove', (e) => {
    if (e.touches.length === 1) onMove(e.touches[0].clientX, e.touches[0].clientY);
  }, { passive: true });
  appContent.addEventListener('touchend', (e) => {
    if (e.changedTouches.length) onEnd(e.changedTouches[0].clientX);
  });

  // Mouse drag support for PC
  appContent.addEventListener('mousedown', (e) => {
    if (e.button === 0) onStart(e.clientX, e.clientY, e.target);
  });
  window.addEventListener('mousemove', (e) => {
    if (activeItem) onMove(e.clientX, e.clientY);
  });
  window.addEventListener('mouseup', (e) => {
    if (activeItem) onEnd(e.clientX);
  });
}

function applyTheme() {
  const theme = getState().settings.theme || 'light';
  const topCol = theme === 'dark' ? '#15181c' : '#ffffff';
  const bgCol = theme === 'dark' ? '#0c0e10' : '#f5f6f4';
  document.documentElement.setAttribute('data-theme', theme);
  document.documentElement.style.backgroundColor = topCol;
  if (document.body) document.body.style.backgroundColor = bgCol;

  const strip = document.querySelector('.ios-top-strip');
  if (strip) strip.style.backgroundColor = topCol;

  // Re-insert meta[name="theme-color"] so iOS Safari/PWA repaints the top bar immediately
  const oldMeta = document.getElementById('meta-theme-color');
  if (oldMeta) oldMeta.remove();
  const newMeta = document.createElement('meta');
  newMeta.name = 'theme-color';
  newMeta.id = 'meta-theme-color';
  newMeta.content = topCol;
  document.head.appendChild(newMeta);
}

function applyLanguage() {
  const lang = getLang(getState());
  document.documentElement.lang = lang;
  const brandSub = document.getElementById('brand-sub');
  if (brandSub) brandSub.textContent = t(lang, 'brandSub');

  document.querySelectorAll('[data-i18n]').forEach((el) => {
    const key = el.getAttribute('data-i18n');
    el.textContent = t(lang, key);
  });

  pageTitle.textContent = t(lang, `tabs.${activeTab}.title`);
}

function switchTab(tab) {
  if (!['dashboard', 'events', 'meds', 'labs', 'reports', 'settings'].includes(tab)) return;
  activeTab = tab;
  const lang = getLang(getState());
  pageTitle.textContent = t(lang, `tabs.${tab}.title`);

  document.querySelectorAll('[data-tab]').forEach((el) => {
    el.classList.toggle('active', el.getAttribute('data-tab') === tab);
  });

  renderCurrentView();
}

function renderCurrentView() {
  if (activeTab === 'dashboard') appContent.innerHTML = renderDashboard();
  else if (activeTab === 'events') appContent.innerHTML = renderEvents(eventTypeFilter);
  else if (activeTab === 'meds') appContent.innerHTML = renderMeds();
  else if (activeTab === 'labs') appContent.innerHTML = renderLabs(chartRangeMonths);
  else if (activeTab === 'reports') appContent.innerHTML = renderReports();
  else if (activeTab === 'settings') appContent.innerHTML = renderSettings();
}

function openModal(html) {
  modalCard.innerHTML = html;
  modalBackdrop.classList.remove('hidden');
}

function closeModal() {
  modalBackdrop.classList.add('hidden');
  modalCard.innerHTML = '';
}

function openEventModal(editId = null) {
  const existing = editId ? getState().events.find((e) => e.id === editId) : null;
  const ev = existing || {
    dateTime: nowDateTimeLocal(),
    type: 'seizure',
    durationMinutes: '',
    severity: 'Orta',
    consciousnessLost: false,
    injury: false,
    triggers: [],
    beforeNotes: '',
    duringNotes: '',
    afterNotes: ''
  };

  openModal(`
    <div class="modal-header">
      <h3 class="modal-title">${existing ? 'Olayı Düzenle' : 'Yeni Olay / Nöbet Kaydet'}</h3>
      <button class="btn btn-ghost btn-sm" data-close-modal aria-label="Kapat">${icon('close')}</button>
    </div>
    <form id="event-form" data-edit-id="${existing ? existing.id : ''}">
      <div class="form-grid">
        <div class="form-group">
          <label>Tarih ve Saat *</label>
          <input type="datetime-local" name="dateTime" value="${escapeHtml(ev.dateTime)}" required />
        </div>
        <div class="form-group">
          <label>Olay Türü *</label>
          <select name="type" required>
            ${EVENT_TYPES.map((t) => `<option value="${t.value}" ${ev.type === t.value ? 'selected' : ''}>${escapeHtml(t.label)}</option>`).join('')}
          </select>
        </div>
        <div class="form-group">
          <label>Tahmini Süre (Dakika)</label>
          <input type="number" step="0.5" min="0" name="durationMinutes" value="${escapeHtml(ev.durationMinutes)}" placeholder="Örn: 2" />
        </div>
        <div class="form-group">
          <label>Şiddet</label>
          <select name="severity">
            ${['Hafif', 'Orta', 'Orta-Şiddetli', 'Şiddetli'].map((s) => `<option value="${s}" ${ev.severity === s ? 'selected' : ''}>${s}</option>`).join('')}
          </select>
        </div>
        <div class="form-group full" style="flex-direction:row;gap:16px;flex-wrap:wrap;">
          <label class="chip-check"><input type="checkbox" name="consciousnessLost" ${ev.consciousnessLost ? 'checked' : ''} /> Bilinç kaybı oldu</label>
          <label class="chip-check"><input type="checkbox" name="injury" ${ev.injury ? 'checked' : ''} /> Düşme / yaralanma oldu</label>
        </div>
        <div class="form-group full">
          <label>Olası Tetikleyiciler</label>
          <div class="checkbox-chips">
            ${TRIGGER_OPTIONS.map((tr) => `
              <label class="chip-check">
                <input type="checkbox" name="triggers" value="${escapeHtml(tr)}" ${(ev.triggers || []).includes(tr) ? 'checked' : ''} />
                ${escapeHtml(tr)}
              </label>
            `).join('')}
          </div>
        </div>
        <div class="form-group full">
          <label>Öncesi (Aura / Belirtiler)</label>
          <textarea name="beforeNotes" rows="2" placeholder="Örn: Baş dönmesi, göz kararması, uykusuzluk...">${escapeHtml(ev.beforeNotes)}</textarea>
        </div>
        <div class="form-group full">
          <label>Sırası (Gözlenen Durum)</label>
          <textarea name="duringNotes" rows="2" placeholder="Örn: Kasılma, boş bakma, yanıt vermeme...">${escapeHtml(ev.duringNotes)}</textarea>
        </div>
        <div class="form-group full">
          <label>Sonrası (Toparlanma)</label>
          <textarea name="afterNotes" rows="2" placeholder="Örn: 20 dk uyku hali, baş ağrısı...">${escapeHtml(ev.afterNotes)}</textarea>
        </div>
      </div>
      <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:12px;">
        <button type="button" class="btn btn-secondary" data-close-modal>İptal</button>
        <button type="submit" class="btn btn-primary">Kaydet</button>
      </div>
    </form>
  `);
}

function openMedModal(editId = null, changeFromId = null) {
  const source = editId
    ? getState().medications.find((m) => m.id === editId)
    : changeFromId
      ? getState().medications.find((m) => m.id === changeFromId)
      : null;

  const med = source || {
    name: '',
    activeIngredient: '',
    form: 'tablet',
    unitStrength: 500,
    unitLabel: 'mg',
    startDate: todayISO(),
    endDate: '',
    doses: { morning: 1, noon: 0, evening: 1, night: 0 },
    doctorNote: ''
  };

  const title = changeFromId
    ? `Doz Değiştir: ${med.name}`
    : editId
      ? 'İlaç Düzenini Düzenle'
      : 'Yeni İlaç Düzeni Ekle';

  const startVal = changeFromId ? todayISO() : (med.startDate || todayISO());
  const endVal = changeFromId ? '' : (med.endDate || '');

  openModal(`
    <div class="modal-header">
      <h3 class="modal-title">${escapeHtml(title)}</h3>
      <button class="btn btn-ghost btn-sm" data-close-modal aria-label="Kapat">${icon('close')}</button>
    </div>
    ${changeFromId ? `<p style="font-size:0.84rem;color:var(--text-muted);margin-top:0;">Yeni doz ${escapeHtml(startVal)} tarihinden itibaren aktif olacak, önceki doz bir gün önce otomatik sonlandırılacaktır.</p>` : ''}
    <form id="med-form" data-edit-id="${editId || ''}" data-change-from="${changeFromId || ''}">
      <div class="form-grid">
        <div class="form-group">
          <label>İlaç Adı *</label>
          <input type="text" name="name" value="${escapeHtml(med.name)}" placeholder="Örn: Keppra 500 mg" required />
        </div>
        <div class="form-group">
          <label>Etken Madde</label>
          <input type="text" name="activeIngredient" value="${escapeHtml(med.activeIngredient)}" placeholder="Örn: Levetirasetam" />
        </div>
        <div class="form-group">
          <label>1 Tablet / Ölçek Gücü *</label>
          <input type="number" step="any" min="0" name="unitStrength" value="${escapeHtml(med.unitStrength)}" required />
        </div>
        <div class="form-group">
          <label>Birim *</label>
          <select name="unitLabel">
            <option value="mg" ${med.unitLabel === 'mg' ? 'selected' : ''}>mg</option>
            <option value="ml" ${med.unitLabel === 'ml' ? 'selected' : ''}>ml (şurup/damla)</option>
            <option value="mcg" ${med.unitLabel === 'mcg' ? 'selected' : ''}>mcg</option>
          </select>
        </div>
        <div class="form-group">
          <label>Başlangıç Tarihi *</label>
          <input type="date" name="startDate" value="${escapeHtml(startVal)}" required />
        </div>
        <div class="form-group">
          <label>Bitiş Tarihi (Devam ediyorsa boş bırakın)</label>
          <input type="date" name="endDate" value="${escapeHtml(endVal)}" />
        </div>

        <div class="form-group full">
          <label>Günlük Kullanım Adedi (Yarım için 0.5 yazabilirsiniz)</label>
          <div class="dose-slots">
            <div>
              <label style="font-size:0.75rem;">Sabah</label>
              <input type="number" step="0.25" min="0" name="morning" value="${med.doses?.morning ?? 0}" />
            </div>
            <div>
              <label style="font-size:0.75rem;">Öğle</label>
              <input type="number" step="0.25" min="0" name="noon" value="${med.doses?.noon ?? 0}" />
            </div>
            <div>
              <label style="font-size:0.75rem;">Akşam</label>
              <input type="number" step="0.25" min="0" name="evening" value="${med.doses?.evening ?? 0}" />
            </div>
            <div>
              <label style="font-size:0.75rem;">Gece</label>
              <input type="number" step="0.25" min="0" name="night" value="${med.doses?.night ?? 0}" />
            </div>
          </div>
        </div>

        <div class="form-group full">
          <label>Doktor Notu / Reçete Açıklaması</label>
          <textarea name="doctorNote" rows="2" placeholder="Örn: Tok karnına, kan tahlili sonrası ayarlandı...">${escapeHtml(med.doctorNote)}</textarea>
        </div>
      </div>
      <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:12px;">
        <button type="button" class="btn btn-secondary" data-close-modal>İptal</button>
        <button type="submit" class="btn btn-primary">Kaydet</button>
      </div>
    </form>
  `);
}

function openLabModal(editId = null) {
  const existing = editId ? getState().labs.find((l) => l.id === editId) : null;
  const lab = existing || {
    date: todayISO(),
    category: 'blood_level',
    title: '',
    value: '',
    unit: 'µg/mL',
    referenceRange: '',
    notes: ''
  };
  openModal(`
    <div class="modal-header">
      <h3 class="modal-title">${existing ? 'Tetkik Düzenle' : 'Yeni Tetkik / Kan Seviyesi Ekle'}</h3>
      <button class="btn btn-ghost btn-sm" data-close-modal aria-label="Kapat">${icon('close')}</button>
    </div>
    <form id="lab-form" data-edit-id="${existing ? existing.id : ''}">
      <div class="form-grid">
        <div class="form-group">
          <label>Tarih *</label>
          <input type="date" name="date" value="${escapeHtml(lab.date)}" required />
        </div>
        <div class="form-group">
          <label>Kategori *</label>
          <select name="category">
            ${LAB_CATEGORIES.map((c) => `<option value="${c.value}" ${lab.category === c.value ? 'selected' : ''}>${escapeHtml(c.label)}</option>`).join('')}
          </select>
        </div>
        <div class="form-group full">
          <label>Tetkik / Başlık *</label>
          <input type="text" name="title" value="${escapeHtml(lab.title)}" placeholder="Örn: Valproik Asit Kan Düzeyi, EEG" required />
        </div>
        <div class="form-group">
          <label>Sonuç Değeri</label>
          <input type="text" name="value" value="${escapeHtml(lab.value)}" placeholder="Örn: 72.4 veya Normal" />
        </div>
        <div class="form-group">
          <label>Birim</label>
          <input type="text" name="unit" value="${escapeHtml(lab.unit)}" placeholder="µg/mL, mg/L" />
        </div>
        <div class="form-group full">
          <label>Referans Aralığı</label>
          <input type="text" name="referenceRange" value="${escapeHtml(lab.referenceRange)}" placeholder="Örn: 50 - 100 µg/mL" />
        </div>
        <div class="form-group full">
          <label>Doktor Yorumu / Not</label>
          <textarea name="notes" rows="2">${escapeHtml(lab.notes)}</textarea>
        </div>
      </div>
      <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:12px;">
        <button type="button" class="btn btn-secondary" data-close-modal>İptal</button>
        <button type="submit" class="btn btn-primary">Kaydet</button>
      </div>
    </form>
  `);
}

function openICEModal() {
  const state = getState();
  const lang = getLang(state);
  const p = state.profile;
  const activeMeds = getActiveMedicationsAt(todayISO());
  openModal(`
    <div class="modal-header">
      <h3 class="modal-title" style="color:var(--danger);">🆘 ${escapeHtml(t(lang, 'actions.iceCard'))} (ICE)</h3>
      <button class="btn btn-ghost btn-sm" data-close-modal aria-label="Kapat">${icon('close')}</button>
    </div>
    <div style="background:var(--danger-soft);padding:14px;border-radius:var(--radius-sm);margin-bottom:14px;">
      <div style="font-size:1.1rem;font-weight:800;">${escapeHtml(p.patientName || '—')}</div>
      <div style="font-size:0.9rem;margin-top:4px;">
        <strong>${escapeHtml(t(lang, 'reports.bloodType'))}:</strong> ${escapeHtml(p.bloodType || '—')} • <strong>${escapeHtml(t(lang, 'reports.allergies'))}:</strong> ${escapeHtml(p.allergies || '—')}
      </div>
    </div>
    <div style="margin-bottom:14px;">
      <strong>${escapeHtml(t(lang, 'meds.activeTitle'))}:</strong>
      <ul style="margin:6px 0 0;padding-left:18px;">
        ${activeMeds.length ? activeMeds.map((m) => `<li><strong>${escapeHtml(m.name)}</strong> — ${getMedDailyStats(m).totalStrength} ${escapeHtml(m.unitLabel)}/${escapeHtml(t(lang, 'units.perDay'))}</li>`).join('') : `<li>${escapeHtml(t(lang, 'meds.noActive'))}</li>`}
      </ul>
    </div>
    <div class="grid-2" style="margin-bottom:14px;">
      <div style="background:var(--surface-2);padding:10px;border-radius:var(--radius-sm);">
        <div style="font-size:0.78rem;color:var(--text-muted);">${escapeHtml(t(lang, 'reports.iceName'))}</div>
        <strong>${escapeHtml(p.emergencyContactName || '—')}</strong><br/>
        <a href="tel:${escapeHtml(p.emergencyContactPhone)}" style="color:var(--primary);font-weight:700;">${escapeHtml(p.emergencyContactPhone || '—')}</a>
      </div>
      <div style="background:var(--surface-2);padding:10px;border-radius:var(--radius-sm);">
        <div style="font-size:0.78rem;color:var(--text-muted);">${escapeHtml(t(lang, 'reports.doctorName'))}</div>
        <strong>${escapeHtml(p.doctorName || '—')}</strong><br/>
        <a href="tel:${escapeHtml(p.doctorPhone)}" style="color:var(--primary);font-weight:700;">${escapeHtml(p.doctorPhone || '—')}</a>
      </div>
    </div>
    <div style="background:var(--surface-2);padding:12px;border-radius:var(--radius-sm);font-size:0.86rem;">
      <strong>${escapeHtml(t(lang, 'reports.iceNote'))}:</strong><br/>
      ${escapeHtml(p.notes || t(lang, 'reports.iceDefaultNote'))}
    </div>
    <div style="display:flex;justify-content:flex-end;margin-top:14px;">
      <button class="btn btn-secondary" data-close-modal>${escapeHtml(t(lang, 'actions.close'))}</button>
    </div>
  `);
}

function openDashboardYearsModal() {
  const state = getState();
  const lang = getLang(state);
  const current = Number(state.settings?.dashboardEventYears) || 1;
  openModal(`
    <div class="modal-header">
      <h3 class="modal-title">${icon('zap')} ${escapeHtml(t(lang, 'dashboard.selectYearsTitle'))}</h3>
      <button class="btn btn-ghost btn-sm" data-close-modal aria-label="Kapat">${icon('close')}</button>
    </div>
    <div style="display:flex;flex-direction:column;gap:8px;">
      ${[1, 2, 3, 4, 5].map((yr) => `
        <button class="btn ${yr === current ? 'btn-primary' : 'btn-secondary'} btn-block" data-set-dash-years="${yr}">
          ${escapeHtml(t(lang, 'dashboard.lastYearEvents').replace('{n}', String(yr)))}
        </button>
      `).join('')}
    </div>
  `);
}

function openReportPreviewModal(range) {
  const state = getState();
  const lang = getLang(state);
  const reportHtml = buildPrintReportHTML(range);
  document.getElementById('print-area').innerHTML = reportHtml;

  openModal(`
    <div class="modal-header">
      <h3 class="modal-title">${icon('stethoscope')} ${escapeHtml(t(lang, 'reports.doctorTitle'))}</h3>
      <button class="btn btn-ghost btn-sm" data-close-modal aria-label="Kapat">${icon('close')}</button>
    </div>
    <div style="background:#ffffff;color:#0f172a;border-radius:12px;padding:12px;max-height:55vh;overflow:auto;border:1px solid var(--border);margin-bottom:14px;">
      ${reportHtml}
    </div>
    <div style="display:flex;gap:8px;flex-wrap:wrap;justify-content:flex-end;">
      <button class="btn btn-primary btn-sm" id="btn-save-pdf">${icon('download')} PDF Kaydet / Paylaş</button>
      <button class="btn btn-secondary btn-sm" id="btn-native-print">${icon('printer')} ${escapeHtml(t(lang, 'actions.printReport'))}</button>
    </div>
  `);

  document.getElementById('btn-native-print')?.addEventListener('click', () => {
    window.print();
  });

  document.getElementById('btn-save-pdf')?.addEventListener('click', async () => {
    try {
      const pdfBlob = generateReportPDFBlob(range);
      const fileName = `epitakip-rapor-${todayISO()}.pdf`;
      const pdfFile = new File([pdfBlob], fileName, { type: 'application/pdf' });
      if (navigator.canShare && navigator.canShare({ files: [pdfFile] })) {
        await navigator.share({ files: [pdfFile], title: 'EpiTakip Rapor' });
        return;
      }
      const url = URL.createObjectURL(pdfBlob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1500);
      showToast('PDF indirildi.');
    } catch (err) {
      if (err?.name !== 'AbortError') {
        alert('PDF oluşturulamadı: ' + err.message);
      }
    }
  });
}

function initLongPressDashboard() {
  let timer = null;
  const clear = () => {
    if (timer) {
      clearTimeout(timer);
      timer = null;
    }
  };
  appContent.addEventListener('touchstart', (e) => {
    const card = e.target.closest('#card-events-window');
    if (!card) return;
    clear();
    timer = setTimeout(() => {
      openDashboardYearsModal();
    }, 450);
  }, { passive: true });
  appContent.addEventListener('touchend', clear);
  appContent.addEventListener('touchmove', clear);
  appContent.addEventListener('touchcancel', clear);

  appContent.addEventListener('mousedown', (e) => {
    const card = e.target.closest('#card-events-window');
    if (!card || e.button !== 0) return;
    clear();
    timer = setTimeout(() => {
      openDashboardYearsModal();
    }, 450);
  });
  appContent.addEventListener('mouseup', clear);
  appContent.addEventListener('mouseleave', clear);
  appContent.addEventListener('contextmenu', (e) => {
    if (e.target.closest('#card-events-window')) {
      e.preventDefault();
      openDashboardYearsModal();
    }
  });
}

function openChartFullscreen() {
  let overlay = document.getElementById('chart-fs-overlay');
  if (!overlay) {
    overlay = document.createElement('div');
    overlay.id = 'chart-fs-overlay';
    overlay.className = 'chart-fs-overlay no-print';
    document.body.appendChild(overlay);
  }
  const state = getState();
  const lang = getLang(state);
  overlay.innerHTML = `
    <div class="chart-fs-header">
      <h3 style="margin:0;font-size:1.05rem;">${icon('chart')} ${escapeHtml(t(lang, 'labs.monthlyTitle'))}</h3>
      <div style="display:flex;align-items:center;gap:8px;">
        <select id="chart-range-fs" class="events-select">
          <option value="6" ${chartRangeMonths === 6 ? 'selected' : ''}>${escapeHtml(t(lang, 'reports.r6'))}</option>
          <option value="12" ${chartRangeMonths === 12 ? 'selected' : ''}>${escapeHtml(t(lang, 'reports.r12'))}</option>
          <option value="24" ${chartRangeMonths === 24 ? 'selected' : ''}>${escapeHtml(t(lang, 'reports.r24'))}</option>
          <option value="36" ${chartRangeMonths === 36 ? 'selected' : ''}>${escapeHtml(t(lang, 'reports.r36'))}</option>
          <option value="48" ${chartRangeMonths === 48 ? 'selected' : ''}>${escapeHtml(t(lang, 'reports.r48'))}</option>
          <option value="60" ${chartRangeMonths === 60 ? 'selected' : ''}>${escapeHtml(t(lang, 'reports.r60'))}</option>
          <option value="all" ${chartRangeMonths === 'all' ? 'selected' : ''}>${escapeHtml(t(lang, 'reports.rAll'))}</option>
        </select>
        <button class="btn btn-secondary btn-sm" data-close-chart-fs aria-label="Kapat">${icon('close')}</button>
      </div>
    </div>
    <div class="chart-fs-body">
      ${renderMonthlyChart(state.events, state.medications, chartRangeMonths, true)}
    </div>
  `;
}

function closeChartFullscreen() {
  const overlay = document.getElementById('chart-fs-overlay');
  if (overlay) overlay.remove();
}

function openSettingsModal() {
  const state = getState();
  const lang = getLang(state);
  const theme = state.settings.theme || 'dark';
  openModal(`
    <div class="modal-header">
      <h3 class="modal-title">${icon('settings')} ${escapeHtml(t(lang, 'settings.title'))}</h3>
      <button class="btn btn-ghost btn-sm" data-close-modal aria-label="Kapat">${icon('close')}</button>
    </div>
    <div class="form-group">
      <label for="modal-lang-select">${escapeHtml(t(lang, 'settings.language'))}</label>
      <select id="modal-lang-select">
        <option value="tr" ${lang === 'tr' ? 'selected' : ''}>Türkçe</option>
        <option value="en" ${lang === 'en' ? 'selected' : ''}>English</option>
        <option value="de" ${lang === 'de' ? 'selected' : ''}>Deutsch</option>
      </select>
    </div>
    <div class="form-group">
      <label for="modal-theme-select">${escapeHtml(t(lang, 'settings.theme'))}</label>
      <select id="modal-theme-select">
        <option value="dark" ${theme === 'dark' ? 'selected' : ''}>${escapeHtml(t(lang, 'settings.themeDark'))}</option>
        <option value="light" ${theme === 'light' ? 'selected' : ''}>${escapeHtml(t(lang, 'settings.themeLight'))}</option>
      </select>
    </div>
    <div style="display:flex;justify-content:space-between;align-items:center;margin-top:16px;gap:8px;flex-wrap:wrap;">
      <div style="display:flex;align-items:center;gap:8px;">
        <button class="btn btn-secondary btn-sm" data-action="load-demo" data-close-modal>${escapeHtml(t(lang, 'actions.loadDemo'))}</button>
        <span class="badge">${escapeHtml(t(lang, 'settings.version'))}: ${escapeHtml(APP_VERSION)}</span>
      </div>
      <button class="btn btn-primary" data-close-modal>${escapeHtml(t(lang, 'actions.close'))}</button>
    </div>
  `);
}

// Global Click Delegation
document.addEventListener('click', (e) => {
  const tabBtn = e.target.closest('[data-tab]');
  if (tabBtn) {
    switchTab(tabBtn.getAttribute('data-tab'));
    return;
  }

  const navBtn = e.target.closest('[data-nav]');
  if (navBtn) {
    switchTab(navBtn.getAttribute('data-nav'));
    return;
  }

  const filterBtn = e.target.closest('[data-filter-type]');
  if (filterBtn) {
    eventTypeFilter = filterBtn.getAttribute('data-filter-type');
    renderCurrentView();
    return;
  }

  if (e.target.closest('[data-close-chart-fs]')) {
    closeChartFullscreen();
    return;
  }

  if (e.target.closest('[data-close-modal]') || e.target === modalBackdrop) {
    closeModal();
    return;
  }

  const toggleEv = e.target.closest('[data-toggle-event]');
  if (toggleEv && !justSwiped) {
    const parentSwipe = toggleEv.closest('.swipe-item');
    if (parentSwipe && parentSwipe.classList.contains('open')) {
      closeAllSwipes();
      return;
    }
    toggleEv.classList.toggle('expanded');
    return;
  }

  const dashYearsBtn = e.target.closest('[data-set-dash-years]');
  if (dashYearsBtn) {
    const yrs = Number(dashYearsBtn.getAttribute('data-set-dash-years')) || 1;
    setDashboardEventYears(yrs);
    closeModal();
    renderCurrentView();
    return;
  }

  const actionEl = e.target.closest('[data-action]');
  if (actionEl) {
    const action = actionEl.getAttribute('data-action');
    if (action === 'open-event-modal') openEventModal();
    else if (action === 'open-med-modal') openMedModal();
    else if (action === 'open-lab-modal') openLabModal();
    else if (action === 'open-ice-modal') openICEModal();
    else if (action === 'chart-fullscreen') openChartFullscreen();
    else if (action === 'export-json') {
      downloadFile(`epitakip-yedek-${todayISO()}.json`, exportJSONString(), 'application/json');
      showToast('Tam yedek (JSON) indirildi.');
    } else if (action === 'export-events-csv') {
      downloadFile(`epitakip-olaylar-${todayISO()}.csv`, exportEventsCSVString(), 'text/csv;charset=utf-8');
      showToast('Olaylar CSV indirildi (Google Tablolar uyumlu).');
    } else if (action === 'export-meds-csv') {
      downloadFile(`epitakip-ilaclar-${todayISO()}.csv`, exportMedicationsCSVString(), 'text/csv;charset=utf-8');
      showToast('İlaçlar CSV indirildi (Google Tablolar uyumlu).');
    } else if (action === 'print-report') {
      const range = document.getElementById('report-range')?.value || '6';
      const isMobileOrStandalone = window.navigator.standalone === true || window.innerWidth <= 860;
      if (isMobileOrStandalone) {
        openReportPreviewModal(range);
      } else {
        document.getElementById('print-area').innerHTML = buildPrintReportHTML(range);
        window.print();
      }
    } else if (action === 'sync-pull') {
      const url = document.getElementById('sync-url-input')?.value || '';
      const token = document.getElementById('sync-token-input')?.value || '';
      setSyncConfig(url, token);
      showToast('Google Tablolardan çekiliyor...');
      pullFromSheets()
        .then(() => {
          applyTheme();
          applyLanguage();
          renderCurrentView();
          showToast('EPTAKIP tablosundan veriler alındı.');
        })
        .catch((err) => alert('Senkronizasyon hatası: ' + err.message));
    } else if (action === 'sync-push') {
      const url = document.getElementById('sync-url-input')?.value || '';
      const token = document.getElementById('sync-token-input')?.value || '';
      setSyncConfig(url, token);
      showToast('Google Tablolara gönderiliyor...');
      pushToSheets()
        .then(() => {
          renderCurrentView();
          showToast('Veriler EPTAKIP tablosuna kaydedildi.');
        })
        .catch((err) => alert('Senkronizasyon hatası: ' + err.message));
    } else if (action === 'load-demo') {
      loadDemoData();
      renderCurrentView();
      showToast('Örnek hasta verisi yüklendi.');
    } else if (action === 'clear-all') {
      if (confirm('Tüm kayıtları silmek istediğinize emin misiniz? Önce JSON yedeği almanız önerilir.')) {
        clearAllData();
        renderCurrentView();
        showToast('Tüm veriler sıfırlandı.');
      }
    }
    return;
  }

  const editEv = e.target.closest('[data-edit-event]');
  if (editEv) return openEventModal(editEv.getAttribute('data-edit-event'));

  const delEv = e.target.closest('[data-delete-event]');
  if (delEv) {
    if (confirm('Bu olay kaydını silmek istiyor musunuz?')) {
      deleteEvent(delEv.getAttribute('data-delete-event'));
      renderCurrentView();
      showToast('Olay kaydı silindi.');
    }
    return;
  }

  const editMed = e.target.closest('[data-edit-med]');
  if (editMed) return openMedModal(editMed.getAttribute('data-edit-med'));

  const changeMed = e.target.closest('[data-change-dose]');
  if (changeMed) return openMedModal(null, changeMed.getAttribute('data-change-dose'));

  const delMed = e.target.closest('[data-delete-med]');
  if (delMed) {
    if (confirm('Bu ilaç kaydını silmek istiyor musunuz?')) {
      deleteMedication(delMed.getAttribute('data-delete-med'));
      renderCurrentView();
      showToast('İlaç kaydı silindi.');
    }
    return;
  }

  const editLab = e.target.closest('[data-edit-lab]');
  if (editLab) return openLabModal(editLab.getAttribute('data-edit-lab'));

  const delLab = e.target.closest('[data-delete-lab]');
  if (delLab) {
    if (confirm('Bu tetkik kaydını silmek istiyor musunuz?')) {
      deleteLab(delLab.getAttribute('data-delete-lab'));
      renderCurrentView();
      showToast('Tetkik kaydı silindi.');
    }
  }
});

// Form Submissions
document.addEventListener('submit', (e) => {
  e.preventDefault();
  const form = e.target;

  if (form.id === 'event-form') {
    const fd = new FormData(form);
    const editId = form.getAttribute('data-edit-id');
    saveEvent({
      id: editId || undefined,
      dateTime: fd.get('dateTime'),
      type: fd.get('type'),
      durationMinutes: fd.get('durationMinutes'),
      severity: fd.get('severity'),
      consciousnessLost: fd.get('consciousnessLost') === 'on',
      injury: fd.get('injury') === 'on',
      triggers: fd.getAll('triggers'),
      beforeNotes: fd.get('beforeNotes'),
      duringNotes: fd.get('duringNotes'),
      afterNotes: fd.get('afterNotes')
    });
    closeModal();
    renderCurrentView();
    showToast(editId ? 'Olay güncellendi.' : 'Olay kaydedildi.');
  } else if (form.id === 'med-form') {
    const fd = new FormData(form);
    const editId = form.getAttribute('data-edit-id');
    const changeFrom = form.getAttribute('data-change-from');
    const payload = {
      id: editId || undefined,
      name: fd.get('name').trim(),
      activeIngredient: fd.get('activeIngredient').trim(),
      unitStrength: Number(fd.get('unitStrength')) || 0,
      unitLabel: fd.get('unitLabel'),
      startDate: fd.get('startDate'),
      endDate: fd.get('endDate') || null,
      doses: {
        morning: Number(fd.get('morning')) || 0,
        noon: Number(fd.get('noon')) || 0,
        evening: Number(fd.get('evening')) || 0,
        night: Number(fd.get('night')) || 0
      },
      doctorNote: fd.get('doctorNote').trim()
    };
    if (changeFrom) {
      changeMedicationDose(changeFrom, payload);
      showToast('Yeni doz rejimi başlatıldı.');
    } else {
      saveMedication(payload);
      showToast(editId ? 'İlaç rejimi güncellendi.' : 'İlaç eklendi.');
    }
    closeModal();
    renderCurrentView();
  } else if (form.id === 'lab-form') {
    const fd = new FormData(form);
    const editId = form.getAttribute('data-edit-id');
    saveLab({
      id: editId || undefined,
      date: fd.get('date'),
      category: fd.get('category'),
      title: fd.get('title').trim(),
      value: fd.get('value').trim(),
      unit: fd.get('unit').trim(),
      referenceRange: fd.get('referenceRange').trim(),
      notes: fd.get('notes').trim()
    });
    closeModal();
    renderCurrentView();
    showToast('Tetkik kaydedildi.');
  } else if (form.id === 'profile-form') {
    const fd = new FormData(form);
    saveProfile({
      patientName: fd.get('patientName').trim(),
      birthDate: fd.get('birthDate'),
      bloodType: fd.get('bloodType').trim(),
      allergies: fd.get('allergies').trim(),
      emergencyContactName: fd.get('emergencyContactName').trim(),
      emergencyContactPhone: fd.get('emergencyContactPhone').trim(),
      doctorName: fd.get('doctorName').trim(),
      doctorPhone: fd.get('doctorPhone').trim(),
      notes: fd.get('notes').trim()
    });
    showToast('Hasta profili ve acil kart kaydedildi.');
  }
});

// Select, Settings & File Restore
document.addEventListener('change', async (e) => {
  if (e.target.id === 'event-type-select') {
    eventTypeFilter = e.target.value;
    renderCurrentView();
    return;
  }
  if (e.target.id === 'chart-range-select' || e.target.id === 'chart-range-fs') {
    chartRangeMonths = e.target.value === 'all' ? 'all' : (Number(e.target.value) || 12);
    renderCurrentView();
    if (e.target.id === 'chart-range-fs') openChartFullscreen();
    return;
  }
  if (e.target.id === 'setting-lang-select' || e.target.id === 'modal-lang-select') {
    const nextLang = e.target.value;
    setLanguage(nextLang);
    applyLanguage();
    renderCurrentView();
    if (e.target.id === 'modal-lang-select') openSettingsModal();
    showToast(t(nextLang, 'settings.saved'));
    return;
  }
  if (e.target.id === 'setting-theme-select' || e.target.id === 'modal-theme-select') {
    setTheme(e.target.value);
    applyTheme();
    window.location.reload();
    return;
  }
  if (e.target.id === 'import-json-input') {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      importJSONString(text);
      applyTheme();
      renderCurrentView();
      showToast('Yedek başarıyla geri yüklendi.');
    } catch (err) {
      alert('Yedek yüklenemedi: ' + err.message);
    }
    e.target.value = '';
  }
});

// Topbar & Sidebar Static Controls
document.getElementById('btn-ice-sidebar').addEventListener('click', () => openICEModal());
document.getElementById('btn-ice-top').addEventListener('click', () => openICEModal());
document.getElementById('btn-settings-sidebar').addEventListener('click', () => switchTab('settings'));
document.getElementById('btn-settings-top').addEventListener('click', () => switchTab('settings'));

// PWA Install Prompt
const installBtn = document.getElementById('btn-install-pwa');
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  deferredPrompt = e;
  installBtn.classList.remove('hidden');
});

installBtn.addEventListener('click', async () => {
  if (!deferredPrompt) return;
  deferredPrompt.prompt();
  await deferredPrompt.userChoice;
  deferredPrompt = null;
  installBtn.classList.add('hidden');
});

// Register Service Worker & auto-update on foreground
if ('serviceWorker' in navigator) {
  let refreshing = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (refreshing) return;
    refreshing = true;
    window.location.reload();
  });

  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' })
      .then((reg) => {
        document.addEventListener('visibilitychange', () => {
          if (document.visibilityState === 'visible') {
            reg.update().catch(() => {});
          }
        });
      })
      .catch((err) => {
        console.warn('SW kaydı yapılamadı:', err);
      });
  });
}

// Init
initSwipeGestures();
initLongPressDashboard();
applyTheme();
applyLanguage();
switchTab('dashboard');

if (isSyncConfigured() && navigator.onLine) {
  pullFromSheets()
    .then(() => {
      renderCurrentView();
    })
    .catch((err) => console.warn('Başlangıç eşitlemesi:', err));
}
