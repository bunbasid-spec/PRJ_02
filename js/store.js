import { uid, todayISO } from './utils.js';

const STORAGE_KEY = 'epitakip_v1_data';
export const APP_VERSION = 'v1.33';

export const EVENT_TYPES = [
  { value: 'seizure', label: 'Büyük Nöbet (Tonik-Klonik)', badge: 'badge-danger' },
  { value: 'absence', label: 'Dalma / Absans', badge: 'badge-warning' },
  { value: 'aura', label: 'Aura / Öncü Belirti', badge: 'badge-primary' },
  { value: 'syncope', label: 'Senkop / Bayılma', badge: 'badge-warning' },
  { value: 'myoclonic', label: 'Miyoklonik Sıçrama', badge: 'badge-primary' },
  { value: 'other', label: 'Şüpheli / Diğer', badge: 'badge' }
];

export const TRIGGER_OPTIONS = [
  'Uykusuzluk',
  'Yoğun Stres',
  'İlaç Gecikmesi / Unutma',
  'Açlık / Düşük Şeker',
  'Ateş / Enfeksiyon',
  'Parlak Işık / Ekran',
  'Aşırı Yorgunluk',
  'Adet Dönemi'
];

export const LAB_CATEGORIES = [
  { value: 'blood_level', label: 'İlaç Kan Düzeyi' },
  { value: 'eeg', label: 'EEG Sonucu' },
  { value: 'mri', label: 'MR / Görüntüleme' },
  { value: 'blood_panel', label: 'Genel Kan Tahlili' },
  { value: 'doctor_visit', label: 'Doktor Muayene Notu' }
];

function defaultState() {
  return {
    version: 1,
    events: [],
    medications: [],
    exceptions: [],
    labs: [],
    profile: {
      patientName: '',
      birthDate: '',
      bloodType: '',
      allergies: '',
      emergencyContactName: '',
      emergencyContactPhone: '',
      doctorName: '',
      doctorPhone: '',
      notes: ''
    },
    settings: {
      theme: 'light',
      lang: 'tr',
      dashboardEventYears: 1,
      syncUrl: '',
      syncToken: '',
      lastSyncAt: ''
    }
  };
}

let state = loadState();

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaultState();
    const parsed = JSON.parse(raw);
    return {
      ...defaultState(),
      ...parsed,
      profile: { ...defaultState().profile, ...(parsed.profile || {}) },
      settings: { ...defaultState().settings, ...(parsed.settings || {}) }
    };
  } catch (err) {
    console.error('Veri okunamadı:', err);
    return defaultState();
  }
}

function saveState() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (err) {
    console.error('Veri kaydedilemedi:', err);
  }
}

export function getState() {
  return state;
}

export function getSortedEvents(typeFilter = 'all') {
  return [...state.events]
    .filter((ev) => typeFilter === 'all' || ev.type === typeFilter)
    .sort((a, b) => new Date(b.dateTime) - new Date(a.dateTime));
}

export function saveEvent(eventObj) {
  if (eventObj.id) {
    const idx = state.events.findIndex((e) => e.id === eventObj.id);
    if (idx !== -1) state.events[idx] = { ...state.events[idx], ...eventObj };
  } else {
    state.events.push({ ...eventObj, id: uid('ev'), createdAt: new Date().toISOString() });
  }
  saveState();
  scheduleAutoPush();
}

export function deleteEvent(id) {
  state.events = state.events.filter((e) => e.id !== id);
  saveState();
  scheduleAutoPush();
}

export function getMedDailyStats(med) {
  const d = med.doses || { morning: 0, noon: 0, evening: 0, night: 0 };
  const totalUnits = (Number(d.morning) || 0) + (Number(d.noon) || 0) + (Number(d.evening) || 0) + (Number(d.night) || 0);
  const strength = Number(med.unitStrength) || 0;
  const totalStrength = Math.round(totalUnits * strength * 100) / 100;
  return { totalUnits, totalStrength };
}

export function getActiveMedicationsAt(dateStr) {
  const targetDay = (dateStr || todayISO()).slice(0, 10);
  return state.medications.filter((m) => {
    const startOk = !m.startDate || m.startDate <= targetDay;
    const endOk = !m.endDate || m.endDate >= targetDay;
    return startOk && endOk;
  });
}

export function saveMedication(medObj) {
  if (medObj.id) {
    const idx = state.medications.findIndex((m) => m.id === medObj.id);
    if (idx !== -1) state.medications[idx] = { ...state.medications[idx], ...medObj };
  } else {
    state.medications.push({ ...medObj, id: uid('med') });
  }
  saveState();
  scheduleAutoPush();
}

export function changeMedicationDose(oldMedId, newMedData) {
  const old = state.medications.find((m) => m.id === oldMedId);
  const newStart = newMedData.startDate || todayISO();
  if (old && !old.endDate) {
    const d = new Date(`${newStart}T00:00:00`);
    d.setDate(d.getDate() - 1);
    const y = d.getFullYear();
    const mo = String(d.getMonth() + 1).padStart(2, '0');
    const da = String(d.getDate()).padStart(2, '0');
    old.endDate = `${y}-${mo}-${da}`;
  }
  state.medications.push({ ...newMedData, id: uid('med') });
  saveState();
  scheduleAutoPush();
}

export function deleteMedication(id) {
  state.medications = state.medications.filter((m) => m.id !== id);
  saveState();
  scheduleAutoPush();
}

export function saveException(exc) {
  state.exceptions.push({ ...exc, id: uid('exc') });
  saveState();
}

export function deleteException(id) {
  state.exceptions = state.exceptions.filter((e) => e.id !== id);
  saveState();
}

export function saveLab(labObj) {
  if (labObj.id) {
    const idx = state.labs.findIndex((l) => l.id === labObj.id);
    if (idx !== -1) state.labs[idx] = { ...state.labs[idx], ...labObj };
  } else {
    state.labs.push({ ...labObj, id: uid('lab') });
  }
  saveState();
  scheduleAutoPush();
}

export function deleteLab(id) {
  state.labs = state.labs.filter((l) => l.id !== id);
  saveState();
  scheduleAutoPush();
}

export function saveProfile(profileObj) {
  state.profile = { ...state.profile, ...profileObj };
  saveState();
  scheduleAutoPush();
}

export function setTheme(theme) {
  state.settings.theme = theme;
  saveState();
}

export function setLanguage(lang) {
  state.settings.lang = lang;
  saveState();
}

export function setDashboardEventYears(years) {
  state.settings.dashboardEventYears = years;
  saveState();
}

export function setSyncConfig(url, token) {
  state.settings.syncUrl = String(url || '').trim();
  state.settings.syncToken = String(token || '').trim();
  saveState();
}

export function isSyncConfigured() {
  return Boolean(state.settings?.syncUrl && state.settings?.syncToken);
}

export async function pullFromSheets() {
  const url = state.settings?.syncUrl;
  const token = state.settings?.syncToken;
  if (!url || !token) throw new Error('Google Tablolar URL ve Token girilmedi.');
  const sep = url.includes('?') ? '&' : '?';
  const res = await fetch(`${url}${sep}token=${encodeURIComponent(token)}`, { cache: 'no-store' });
  const data = await res.json();
  if (!data || !data.ok) throw new Error(data?.error || 'Google Tablolardan veri alınamadı.');
  if (Array.isArray(data.events)) state.events = data.events;
  if (Array.isArray(data.medications)) state.medications = data.medications;
  if (Array.isArray(data.labs)) state.labs = data.labs;
  if (data.profile && typeof data.profile === 'object') {
    state.profile = { ...defaultState().profile, ...data.profile };
  }
  state.settings.lastSyncAt = new Date().toISOString();
  saveState();
  return data;
}

export async function pushToSheets() {
  const url = state.settings?.syncUrl;
  const token = state.settings?.syncToken;
  if (!url || !token) throw new Error('Google Tablolar URL ve Token girilmedi.');
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({
      token,
      events: state.events,
      medications: state.medications,
      labs: state.labs,
      profile: state.profile
    })
  });
  const data = await res.json();
  if (!data || !data.ok) throw new Error(data?.error || 'Google Tablolara yazılamadı.');
  state.settings.lastSyncAt = data.syncedAt || new Date().toISOString();
  saveState();
  return data;
}

function scheduleAutoPush() {
  if (!isSyncConfigured() || !navigator.onLine) return;
  pushToSheets().catch((err) => {
    console.warn('Otomatik Google Tablolar eşitleme hatası:', err);
  });
}

export function exportJSONString() {
  return JSON.stringify({ ...state, exportedAt: new Date().toISOString() }, null, 2);
}

export function importJSONString(jsonText) {
  const parsed = JSON.parse(jsonText);
  if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.events) || !Array.isArray(parsed.medications)) {
    throw new Error('Geçersiz yedek dosyası formatı.');
  }
  state = {
    ...defaultState(),
    ...parsed,
    profile: { ...defaultState().profile, ...(parsed.profile || {}) },
    settings: { ...defaultState().settings, ...(parsed.settings || {}) }
  };
  saveState();
}

function csvCell(val) {
  const s = String(val ?? '').replace(/"/g, '""');
  return `"${s}"`;
}

export function exportEventsCSVString() {
  const headers = [
    'Tarih/Saat',
    'Olay Türü',
    'Süre (dk)',
    'Bilinç Kaybı',
    'Düşme/Yaralanma',
    'Tetikleyiciler',
    'Öncesi',
    'Sırası',
    'Sonrası',
    'O Tarihteki Aktif İlaçlar'
  ];
  const rows = getSortedEvents('all').map((ev) => {
    const typeLabel = EVENT_TYPES.find((t) => t.value === ev.type)?.label || ev.type;
    const activeMeds = getActiveMedicationsAt(ev.dateTime.slice(0, 10))
      .map((m) => `${m.name} (${getMedDailyStats(m).totalStrength} ${m.unitLabel}/gün)`)
      .join(' | ');
    return [
      ev.dateTime.replace('T', ' '),
      typeLabel,
      ev.durationMinutes || '',
      ev.consciousnessLost ? 'Evet' : 'Hayır',
      ev.injury ? 'Evet' : 'Hayır',
      (ev.triggers || []).join(', '),
      ev.beforeNotes || '',
      ev.duringNotes || '',
      ev.afterNotes || '',
      activeMeds
    ].map(csvCell).join(',');
  });
  return '\uFEFF' + [headers.map(csvCell).join(','), ...rows].join('\r\n');
}

export function exportMedicationsCSVString() {
  const headers = [
    'İlaç Adı',
    'Etken Madde',
    'Birim Güç',
    'Birim',
    'Başlangıç',
    'Bitiş',
    'Sabah',
    'Öğle',
    'Akşam',
    'Gece',
    'Günlük Toplam',
    'Doktor Notu'
  ];
  const rows = [...state.medications]
    .sort((a, b) => (b.startDate || '').localeCompare(a.startDate || ''))
    .map((m) => {
      const d = m.doses || {};
      const stats = getMedDailyStats(m);
      return [
        m.name,
        m.activeIngredient || '',
        m.unitStrength,
        m.unitLabel,
        m.startDate,
        m.endDate || 'Devam Ediyor',
        d.morning || 0,
        d.noon || 0,
        d.evening || 0,
        d.night || 0,
        `${stats.totalStrength} ${m.unitLabel}`,
        m.doctorNote || ''
      ].map(csvCell).join(',');
    });
  return '\uFEFF' + [headers.map(csvCell).join(','), ...rows].join('\r\n');
}

export function loadDemoData() {
  state = {
    ...defaultState(),
    settings: state.settings,
    profile: {
      patientName: 'Örnek Hasta',
      birthDate: '1994-05-14',
      bloodType: 'A Rh(+)',
      allergies: 'Bilinen ilaç alerjisi yok',
      emergencyContactName: 'Ayşe Yılmaz (Yakını)',
      emergencyContactPhone: '0555 000 00 00',
      doctorName: 'Prof. Dr. Mehmet Kaya (Nöroloji)',
      doctorPhone: '0212 000 00 00',
      notes: 'Nöbet 5 dakikayı geçerse 112 aranmalı, hasta yan yatırılmalıdır.'
    },
    medications: [
      {
        id: uid('med'),
        name: 'Keppra 500 mg',
        activeIngredient: 'Levetirasetam',
        form: 'tablet',
        unitStrength: 500,
        unitLabel: 'mg',
        startDate: '2025-02-01',
        endDate: '2026-03-14',
        doses: { morning: 1, noon: 0, evening: 1, night: 0 },
        doctorNote: 'Başlangıç idame dozu'
      },
      {
        id: uid('med'),
        name: 'Keppra 500 mg',
        activeIngredient: 'Levetirasetam',
        form: 'tablet',
        unitStrength: 500,
        unitLabel: 'mg',
        startDate: '2026-03-15',
        endDate: null,
        doses: { morning: 1.5, noon: 0, evening: 1.5, night: 0 },
        doctorNote: 'Mart nöbeti sonrası günlük 1500 mg seviyesine çıkarıldı.'
      },
      {
        id: uid('med'),
        name: 'Depakin Chrono 500 mg',
        activeIngredient: 'Valproik Asit',
        form: 'tablet',
        unitStrength: 500,
        unitLabel: 'mg',
        startDate: '2025-06-01',
        endDate: null,
        doses: { morning: 1, noon: 0, evening: 1, night: 0 },
        doctorNote: 'Sabah-akşam tok karnına'
      }
    ],
    events: [
      {
        id: uid('ev'),
        dateTime: '2026-08-20T07:40',
        type: 'aura',
        durationMinutes: 2,
        severity: 'Hafif',
        consciousnessLost: false,
        injury: false,
        triggers: ['Uykusuzluk'],
        beforeNotes: 'Gece 4 saat uyuyabildi.',
        duringNotes: 'Midede yükselme hissi ve 2 dk boş bakma, bilinci açıktı.',
        afterNotes: '10 dakika dinlenince tamamen düzeldi.'
      },
      {
        id: uid('ev'),
        dateTime: '2026-03-10T22:15',
        type: 'seizure',
        durationMinutes: 3,
        severity: 'Orta-Şiddetli',
        consciousnessLost: true,
        injury: false,
        triggers: ['Uykusuzluk', 'Yoğun Stres'],
        beforeNotes: 'Gün boyu yoğun iş stresi vardı.',
        duringNotes: 'Kasılma ve bilinç kaybı, yaklaşık 3 dakika sürdü.',
        afterNotes: 'Sonrasında 40 dakika uyku hali.'
      },
      {
        id: uid('ev'),
        dateTime: '2025-11-02T14:30',
        type: 'syncope',
        durationMinutes: 1,
        severity: 'Hafif',
        consciousnessLost: true,
        injury: false,
        triggers: ['Açlık / Düşük Şeker'],
        beforeNotes: 'Öğle yemeği gecikmişti, ayakta beklerken göz kararması oldu.',
        duringNotes: 'Kısa süreli bayılma, kasılma görülmedi.',
        afterNotes: 'Su içip uzanınca hızla toparladı.'
      }
    ],
    exceptions: [
      {
        id: uid('exc'),
        date: '2026-08-19',
        medicationName: 'Keppra 500 mg',
        slot: 'evening',
        reason: 'Unutuldu',
        note: 'Akşam dozu 3 saat gecikmeli alındı.'
      }
    ],
    labs: [
      {
        id: uid('lab'),
        date: '2026-09-05',
        category: 'blood_level',
        title: 'Valproik Asit Kan Düzeyi',
        value: '72.4',
        unit: 'µg/mL',
        referenceRange: '50 - 100 µg/mL',
        notes: 'Tedavi aralığında, doktor memnun.'
      },
      {
        id: uid('lab'),
        date: '2026-04-12',
        category: 'eeg',
        title: 'Uykusuzluk EEG',
        value: 'Stabil',
        unit: '',
        referenceRange: '',
        notes: 'Önceki çekime göre deşarj sıklığında belirgin azalma.'
      }
    ]
  };
  saveState();
}

export function clearAllData() {
  state = { ...defaultState(), settings: state.settings };
  saveState();
}
