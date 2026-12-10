// ============================================================================
// EpiTakip <-> Google Tablolar (EPTAKIP) Apps Script Köprüsü
// 1. Google E-Tablonuzda: Uzantılar -> Apps Script menüsünü açın.
// 2. İçindeki mevcut kodu silip bu dosyanın tamamını yapıştırın.
// 3. Aşağıdaki SECRET_TOKEN değerini kendi belirlediğiniz bir şifreyle değiştirin.
// 4. Sağ üstten: Dağıt -> Yeni dağıtım -> Tür: Web uygulaması
//    - Yürütücü: Ben
//    - Erişimi olan: Herkes
//    seçip dağıtın ve verilen Web Uygulaması URL'sini kopyalayın.
// ============================================================================

const SECRET_TOKEN = 'BURAYA_GIZLI_SIFRENIZI_YAZIN';

const SHEET_EVENTS = 'Olaylar';
const SHEET_MEDS = 'İlaçlar';
const SHEET_LABS = 'Tahliller';
const SHEET_PROFILE = 'Hasta Profili';

const EVENT_TYPE_TO_KEY = {
  'Büyük Nöbet (Tonik-Klonik)': 'seizure',
  'Dalma / Absans': 'absence',
  'Aura / Öncü Belirti': 'aura',
  'Senkop / Bayılma': 'syncope',
  'Miyoklonik Sıçrama': 'myoclonic',
  'Şüpheli / Diğer': 'other'
};

const KEY_TO_EVENT_TYPE = {
  seizure: 'Büyük Nöbet (Tonik-Klonik)',
  absence: 'Dalma / Absans',
  aura: 'Aura / Öncü Belirti',
  syncope: 'Senkop / Bayılma',
  myoclonic: 'Miyoklonik Sıçrama',
  other: 'Şüpheli / Diğer'
};

const LAB_CAT_TO_KEY = {
  'İlaç Kan Düzeyi': 'blood_level',
  'EEG Sonucu': 'eeg',
  'MR / Görüntüleme': 'mri',
  'Genel Kan Tahlili': 'blood_panel',
  'Doktor Muayene Notu': 'doctor_visit'
};

const KEY_TO_LAB_CAT = {
  blood_level: 'İlaç Kan Düzeyi',
  eeg: 'EEG Sonucu',
  mri: 'MR / Görüntüleme',
  blood_panel: 'Genel Kan Tahlili',
  doctor_visit: 'Doktor Muayene Notu'
};

const PROFILE_LABEL_TO_KEY = {
  'Hasta Adı Soyadı': 'patientName',
  'Doğum Tarihi': 'birthDate',
  'Kan Grubu': 'bloodType',
  'Bilinen Alerjiler': 'allergies',
  'Acil Durumda Aranacak Kişi': 'emergencyContactName',
  'Acil Kişi Telefonu': 'emergencyContactPhone',
  'Takip Eden Doktor / Nörolog': 'doctorName',
  'Doktor / Hastane Telefonu': 'doctorPhone',
  'Acil Müdahale Notu': 'notes'
};

const PROFILE_KEY_TO_LABEL = {
  patientName: 'Hasta Adı Soyadı',
  birthDate: 'Doğum Tarihi',
  bloodType: 'Kan Grubu',
  allergies: 'Bilinen Alerjiler',
  emergencyContactName: 'Acil Durumda Aranacak Kişi',
  emergencyContactPhone: 'Acil Kişi Telefonu',
  doctorName: 'Takip Eden Doktor / Nörolog',
  doctorPhone: 'Doktor / Hastane Telefonu',
  notes: 'Acil Müdahale Notu'
};

function jsonResponse(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function fmtDate(val, includeTime) {
  if (val === null || val === undefined || val === '') return '';
  if (Object.prototype.toString.call(val) === '[object Date]' && !isNaN(val.getTime())) {
    const tz = Session.getScriptTimeZone() || 'Europe/Istanbul';
    return Utilities.formatDate(val, tz, includeTime ? "yyyy-MM-dd'T'HH:mm" : 'yyyy-MM-dd');
  }
  const s = String(val).trim();
  if (includeTime) return s.replace(' ', 'T').slice(0, 16);
  return s.slice(0, 10);
}

function toBool(val) {
  if (typeof val === 'boolean') return val;
  const s = String(val || '').trim().toLowerCase();
  return s === 'evet' || s === 'true' || s === '1';
}

function doGet(e) {
  try {
    const token = (e && e.parameter && e.parameter.token) || '';
    if (!token || token !== SECRET_TOKEN) {
      return jsonResponse({ ok: false, error: 'Yetkisiz erişim (Geçersiz token).' });
    }

    const ss = SpreadsheetApp.getActiveSpreadsheet();

    // 1. Events
    const evSheet = ss.getSheetByName(SHEET_EVENTS);
    const evRows = evSheet ? evSheet.getDataRange().getValues() : [];
    const events = [];
    for (let i = 1; i < evRows.length; i++) {
      const r = evRows[i];
      if (!r[0] && !r[1]) continue;
      const typeRaw = String(r[2] || '').trim();
      events.push({
        id: String(r[0] || ('ev_' + i)),
        dateTime: fmtDate(r[1], true),
        type: EVENT_TYPE_TO_KEY[typeRaw] || (KEY_TO_EVENT_TYPE[typeRaw] ? typeRaw : 'other'),
        durationMinutes: r[3] === '' ? '' : String(r[3]),
        severity: String(r[4] || 'Orta'),
        consciousnessLost: toBool(r[5]),
        injury: toBool(r[6]),
        triggers: String(r[7] || '').split(',').map(s => s.trim()).filter(Boolean),
        beforeNotes: String(r[8] || ''),
        duringNotes: String(r[9] || ''),
        afterNotes: String(r[10] || ''),
        createdAt: fmtDate(r[11], false) || new Date().toISOString()
      });
    }

    // 2. Medications
    const medSheet = ss.getSheetByName(SHEET_MEDS);
    const medRows = medSheet ? medSheet.getDataRange().getValues() : [];
    const medications = [];
    for (let i = 1; i < medRows.length; i++) {
      const r = medRows[i];
      if (!r[0] && !r[1]) continue;
      medications.push({
        id: String(r[0] || ('med_' + i)),
        name: String(r[1] || ''),
        activeIngredient: String(r[2] || ''),
        form: String(r[3] || 'tablet'),
        unitStrength: Number(r[4]) || 0,
        unitLabel: String(r[5] || 'mg'),
        startDate: fmtDate(r[6], false),
        endDate: fmtDate(r[7], false) || null,
        doses: {
          morning: Number(r[8]) || 0,
          noon: Number(r[9]) || 0,
          evening: Number(r[10]) || 0,
          night: Number(r[11]) || 0
        },
        doctorNote: String(r[12] || '')
      });
    }

    // 3. Labs
    const labSheet = ss.getSheetByName(SHEET_LABS);
    const labRows = labSheet ? labSheet.getDataRange().getValues() : [];
    const labs = [];
    for (let i = 1; i < labRows.length; i++) {
      const r = labRows[i];
      if (!r[0] && !r[3]) continue;
      const catRaw = String(r[2] || '').trim();
      labs.push({
        id: String(r[0] || ('lab_' + i)),
        date: fmtDate(r[1], false),
        category: LAB_CAT_TO_KEY[catRaw] || (KEY_TO_LAB_CAT[catRaw] ? catRaw : 'blood_level'),
        title: String(r[3] || ''),
        value: String(r[4] || ''),
        unit: String(r[5] || ''),
        referenceRange: String(r[6] || ''),
        notes: String(r[7] || '')
      });
    }

    // 4. Profile
    const profSheet = ss.getSheetByName(SHEET_PROFILE);
    const profRows = profSheet ? profSheet.getDataRange().getValues() : [];
    const profile = {};
    for (let i = 1; i < profRows.length; i++) {
      const r = profRows[i];
      const label = String(r[0] || '').trim();
      const key = PROFILE_LABEL_TO_KEY[label] || label;
      if (key) {
        profile[key] = key === 'birthDate' ? fmtDate(r[1], false) : String(r[1] || '');
      }
    }

    return jsonResponse({ ok: true, events, medications, labs, profile });
  } catch (err) {
    return jsonResponse({ ok: false, error: err.message });
  }
}

function writeSheetRows(ss, sheetName, headers, rows) {
  let sheet = ss.getSheetByName(sheetName);
  if (!sheet) sheet = ss.insertSheet(sheetName);
  sheet.clearContents();
  const allRows = [headers].concat(rows);
  sheet.getRange(1, 1, allRows.length, headers.length).setValues(allRows);
}

function doPost(e) {
  try {
    const body = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    if (!body.token || body.token !== SECRET_TOKEN) {
      return jsonResponse({ ok: false, error: 'Yetkisiz erişim (Geçersiz token).' });
    }

    const ss = SpreadsheetApp.getActiveSpreadsheet();

    // 1. Events
    const evHeaders = ['Kayıt ID', 'Tarih ve Saat', 'Olay Türü', 'Süre (dk)', 'Şiddet', 'Bilinç Kaybı', 'Düşme / Yaralanma', 'Tetikleyiciler', 'Öncesi Notu', 'Sırası Notu', 'Sonrası Notu', 'Oluşturma Tarihi'];
    const evRows = (body.events || []).map(ev => [
      ev.id || '',
      String(ev.dateTime || '').replace('T', ' '),
      KEY_TO_EVENT_TYPE[ev.type] || ev.type || '',
      ev.durationMinutes || '',
      ev.severity || '',
      ev.consciousnessLost ? 'Evet' : 'Hayır',
      ev.injury ? 'Evet' : 'Hayır',
      (ev.triggers || []).join(', '),
      ev.beforeNotes || '',
      ev.duringNotes || '',
      ev.afterNotes || '',
      fmtDate(ev.createdAt, false)
    ]);
    writeSheetRows(ss, SHEET_EVENTS, evHeaders, evRows);

    // 2. Medications
    const medHeaders = ['Kayıt ID', 'İlaç Adı', 'Etken Madde', 'Form', 'Birim Güç', 'Birim', 'Başlangıç Tarihi', 'Bitiş Tarihi', 'Sabah', 'Öğle', 'Akşam', 'Gece', 'Doktor Notu'];
    const medRows = (body.medications || []).map(m => {
      const d = m.doses || {};
      return [
        m.id || '',
        m.name || '',
        m.activeIngredient || '',
        m.form || 'tablet',
        m.unitStrength || 0,
        m.unitLabel || 'mg',
        m.startDate || '',
        m.endDate || '',
        d.morning || 0,
        d.noon || 0,
        d.evening || 0,
        d.night || 0,
        m.doctorNote || ''
      ];
    });
    writeSheetRows(ss, SHEET_MEDS, medHeaders, medRows);

    // 3. Labs
    const labHeaders = ['Kayıt ID', 'Tarih', 'Kategori', 'Tetkik Başlığı', 'Sonuç Değeri', 'Birim', 'Referans Aralığı', 'Doktor Yorumu / Not'];
    const labRows = (body.labs || []).map(l => [
      l.id || '',
      l.date || '',
      KEY_TO_LAB_CAT[l.category] || l.category || '',
      l.title || '',
      l.value || '',
      l.unit || '',
      l.referenceRange || '',
      l.notes || ''
    ]);
    writeSheetRows(ss, SHEET_LABS, labHeaders, labRows);

    // 4. Profile
    const p = body.profile || {};
    const profHeaders = ['Bilgi Alanı', 'Değer'];
    const profRows = Object.keys(PROFILE_KEY_TO_LABEL).map(k => [
      PROFILE_KEY_TO_LABEL[k],
      p[k] || ''
    ]);
    writeSheetRows(ss, SHEET_PROFILE, profHeaders, profRows);

    return jsonResponse({ ok: true, syncedAt: new Date().toISOString() });
  } catch (err) {
    return jsonResponse({ ok: false, error: err.message });
  }
}
