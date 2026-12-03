/**
 * TripFuture — Real-Time Google Sheets Backend (Google Apps Script)
 *
 * วิธีติดตั้ง (Setup Guide):
 * 1. สร้าง Google Sheet ใหม่ -> เมนู ส่วนขยาย (Extensions) -> Apps Script
 * 2. วางโค้ดนี้แทนที่ทั้งหมดในไฟล์ Code.gs แล้วกดบันทึก (Ctrl+S / Cmd+S)
 * 3. กด ทำให้ใช้งานได้ (Deploy) -> การทำให้ใช้งานได้รายการใหม่ (New deployment)
 * 4. เลือกประเภท: เว็บแอป (Web app)
 *    - ดำเนินการในฐานะ (Execute as): ฉัน (Me)
 *    - ผู้ที่มีสิทธิ์เข้าถึง (Who has access): ทุกคน (Anyone)
 * 5. คัดลอก URL ที่ลงท้ายด้วย /exec มาวางในหน้า "เชื่อมต่อ Google Sheets" ของ TripFuture
 *
 * Endpoints:
 * - GET  ?action=ping&tripId=xxx     -> Health check
 * - GET  ?action=list&tripId=xxx     -> List all responses for a trip room
 * - POST { action: 'upsert', tripId, tripTitle, response }
 * - POST { action: 'bulkUpsert', tripId, tripTitle, responses }
 * - POST { action: 'delete', tripId, id }
 */

const SHEET_NAME = 'TripFuture_Responses';
const HEADERS = [
  'tripId', 'id', 'name', 'color',
  'nature', 'adventure', 'beach', 'chill', 'cafe', 'food', 'city', 'culture',
  'pace', 'transport', 'stay',
  'countries', 'topPicks', 'customCountries',
  'months', 'preferredMonths', 'seasons', 'duration',
  'budgetMin', 'budgetMax', 'notes', 'tripTitle', 'updatedAt', 'rawJson'
];

function getOrCreateSheet_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName(SHEET_NAME);
  if (!sheet) {
    sheet = ss.insertSheet(SHEET_NAME);
    sheet.getRange(1, 1, 1, HEADERS.length).setValues([HEADERS]);
    sheet.setFrozenRows(1);
    sheet.getRange(1, 1, 1, HEADERS.length)
      .setFontWeight('bold')
      .setBackground('#0F6B5E')
      .setFontColor('#FFFFFF');
  }
  return sheet;
}

function jsonOut_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function rowToResponse_(row) {
  const rawIdx = HEADERS.indexOf('rawJson');
  if (row[rawIdx]) {
    try {
      return JSON.parse(row[rawIdx]);
    } catch (_e) {}
  }
  const get = (k) => row[HEADERS.indexOf(k)];
  const split = (v) => String(v || '').split(';').map((s) => s.trim()).filter(Boolean);
  return {
    id: String(get('id') || ''),
    name: String(get('name') || ''),
    color: String(get('color') || '#0F6B5E'),
    scores: {
      nature: Number(get('nature')) || 3,
      adventure: Number(get('adventure')) || 3,
      beach: Number(get('beach')) || 3,
      chill: Number(get('chill')) || 3,
      cafe: Number(get('cafe')) || 3,
      food: Number(get('food')) || 3,
      city: Number(get('city')) || 3,
      culture: Number(get('culture')) || 3
    },
    pace: String(get('pace') || 'balanced'),
    transport: String(get('transport') || 'flexible'),
    stay: String(get('stay') || 'mid'),
    countries: split(get('countries')),
    topPicks: split(get('topPicks')),
    customCountries: split(get('customCountries')),
    months: split(get('months')).map(Number).filter(Boolean),
    preferredMonths: split(get('preferredMonths')).map(Number).filter(Boolean),
    seasons: split(get('seasons')),
    duration: String(get('duration') || '7-9'),
    budgetMin: Number(get('budgetMin')) || 35000,
    budgetMax: Number(get('budgetMax')) || 65000,
    notes: String(get('notes') || ''),
    updatedAt: String(get('updatedAt') || new Date().toISOString())
  };
}

function responseToRow_(tripId, tripTitle, r) {
  const s = r.scores || {};
  return [
    tripId,
    r.id || Utilities.getUuid().slice(0, 10),
    r.name || '',
    r.color || '#0F6B5E',
    s.nature || 3, s.adventure || 3, s.beach || 3, s.chill || 3,
    s.cafe || 3, s.food || 3, s.city || 3, s.culture || 3,
    r.pace || 'balanced',
    r.transport || 'flexible',
    r.stay || 'mid',
    (r.countries || []).join('; '),
    (r.topPicks || []).join('; '),
    (r.customCountries || []).join('; '),
    (r.months || []).join('; '),
    (r.preferredMonths || []).join('; '),
    (r.seasons || []).join('; '),
    r.duration || '7-9',
    Number(r.budgetMin) || 35000,
    Number(r.budgetMax) || 65000,
    r.notes || '',
    tripTitle || '',
    r.updatedAt || new Date().toISOString(),
    JSON.stringify(r)
  ];
}

function listResponses_(tripId) {
  const sheet = getOrCreateSheet_();
  const lastRow = sheet.getLastRow();
  if (lastRow <= 1) return { tripTitle: '', responses: [] };
  const data = sheet.getRange(2, 1, lastRow - 1, HEADERS.length).getValues();
  const tripIdx = HEADERS.indexOf('tripId');
  const titleIdx = HEADERS.indexOf('tripTitle');
  let tripTitle = '';
  const responses = [];
  data.forEach((row) => {
    if (String(row[tripIdx] || 'default') === tripId && row[1]) {
      if (row[titleIdx]) tripTitle = String(row[titleIdx]);
      responses.push(rowToResponse_(row));
    }
  });
  return { tripTitle, responses };
}

function upsertOne_(sheet, tripId, tripTitle, r) {
  const rowValues = responseToRow_(tripId, tripTitle, r);
  const lastRow = sheet.getLastRow();
  if (lastRow > 1) {
    const keys = sheet.getRange(2, 1, lastRow - 1, 2).getValues();
    for (let i = 0; i < keys.length; i++) {
      if (String(keys[i][0] || 'default') === tripId && String(keys[i][1]) === String(r.id)) {
        sheet.getRange(i + 2, 1, 1, HEADERS.length).setValues([rowValues]);
        return;
      }
    }
  }
  sheet.appendRow(rowValues);
}

function doGet(e) {
  try {
    const params = (e && e.parameter) || {};
    const action = params.action || 'list';
    const tripId = String(params.tripId || 'default').trim() || 'default';

    if (action === 'ping') {
      const sheet = getOrCreateSheet_();
      return jsonOut_({
        ok: true,
        service: 'TripFuture',
        sheetName: sheet.getName(),
        tripId: tripId,
        timestamp: new Date().toISOString()
      });
    }

    const res = listResponses_(tripId);
    return jsonOut_({
      ok: true,
      tripId: tripId,
      tripTitle: res.tripTitle,
      responses: res.responses
    });
  } catch (err) {
    return jsonOut_({ ok: false, error: String(err) });
  }
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const body = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    const action = body.action || 'upsert';
    const tripId = String(body.tripId || 'default').trim() || 'default';
    const tripTitle = String(body.tripTitle || '').trim();
    const sheet = getOrCreateSheet_();

    if (action === 'upsert' && body.response) {
      upsertOne_(sheet, tripId, tripTitle, body.response);
    } else if (action === 'bulkUpsert' && Array.isArray(body.responses)) {
      body.responses.forEach((r) => upsertOne_(sheet, tripId, tripTitle, r));
    } else if (action === 'delete' && body.id) {
      const lastRow = sheet.getLastRow();
      if (lastRow > 1) {
        const keys = sheet.getRange(2, 1, lastRow - 1, 2).getValues();
        for (let i = keys.length - 1; i >= 0; i--) {
          if (String(keys[i][0] || 'default') === tripId && String(keys[i][1]) === String(body.id)) {
            sheet.deleteRow(i + 2);
          }
        }
      }
    }

    const res = listResponses_(tripId);
    return jsonOut_({
      ok: true,
      tripId: tripId,
      tripTitle: res.tripTitle,
      responses: res.responses
    });
  } catch (err) {
    return jsonOut_({ ok: false, error: String(err) });
  } finally {
    lock.releaseLock();
  }
}
