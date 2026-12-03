/* ==========================================================================
   TripFuture — Sharing, Chat-Code Merge, JSON/CSV (UTF-8 BOM) & Sheets Sync
   ========================================================================== */
(function (global) {
  'use strict';

  const TF = (global.TripFuture = global.TripFuture || {});

  // ---------- UTF-8 Safe Base64URL ----------
  function utf8ToBase64Url(str) {
    const bytes = new TextEncoder().encode(str);
    let bin = '';
    const chunkSize = 0x8000;
    for (let i = 0; i < bytes.length; i += chunkSize) {
      bin += String.fromCharCode.apply(null, bytes.subarray(i, i + chunkSize));
    }
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
  }

  function base64UrlToUtf8(b64url) {
    const clean = String(b64url || '').trim().replace(/-/g, '+').replace(/_/g, '/');
    const pad = clean.length % 4 ? '='.repeat(4 - (clean.length % 4)) : '';
    const bin = atob(clean + pad);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) {
      bytes[i] = bin.charCodeAt(i);
    }
    return new TextDecoder().decode(bytes);
  }

  function generateId() {
    if (typeof crypto !== 'undefined' && crypto.randomUUID) {
      return 'r-' + crypto.randomUUID().slice(0, 8);
    }
    return 'r-' + Math.random().toString(36).slice(2, 10);
  }

  // ---------- Normalization ----------
  function clampScore(v) {
    const n = Math.round(Number(v));
    if (Number.isNaN(n)) return 3;
    return Math.max(1, Math.min(5, n));
  }

  function normalizeResponse(raw, fallbackIdx) {
    const { AXES, PARTICIPANT_COLORS, DEST_BY_ID } = TF.Data;
    const src = raw || {};
    const scores = {};
    AXES.forEach((ax, idx) => {
      if (src.scores && src.scores[ax.key] != null) {
        scores[ax.key] = clampScore(src.scores[ax.key]);
      } else if (Array.isArray(src.a) && src.a[idx] != null) {
        scores[ax.key] = clampScore(src.a[idx]);
      } else {
        scores[ax.key] = 3;
      }
    });

    const rawMin = Number(src.budgetMin != null ? src.budgetMin : src.bn) || 35000;
    const rawMax = Number(src.budgetMax != null ? src.budgetMax : src.bx) || 65000;
    const budgetMin = Math.max(5000, Math.min(rawMin, rawMax));
    const budgetMax = Math.max(budgetMin, Math.max(rawMin, rawMax));

    // Months decoding from string ("0012...") or arrays
    let months = [];
    let preferredMonths = [];
    if (typeof src.m === 'string' && src.m.length === 12) {
      for (let i = 0; i < 12; i++) {
        if (src.m[i] === '2') {
          months.push(i + 1);
          preferredMonths.push(i + 1);
        } else if (src.m[i] === '1') {
          months.push(i + 1);
        }
      }
    } else {
      months = Array.isArray(src.months)
        ? [...new Set(src.months.map(Number).filter((x) => x >= 1 && x <= 12))].sort((a, b) => a - b)
        : [];
      preferredMonths = Array.isArray(src.preferredMonths)
        ? [...new Set(src.preferredMonths.map(Number).filter((x) => x >= 1 && x <= 12))].sort((a, b) => a - b)
        : [];
      // Ensure every preferred month is also in months
      preferredMonths.forEach((pm) => {
        if (!months.includes(pm)) months.push(pm);
      });
      months.sort((a, b) => a - b);
    }

    const countriesRaw = Array.isArray(src.countries) ? src.countries : Array.isArray(src.d) ? src.d : [];
    const countries = [...new Set(countriesRaw.filter((cid) => DEST_BY_ID[cid]))];

    const customRaw = Array.isArray(src.customCountries)
      ? src.customCountries
      : Array.isArray(src.cc)
      ? src.cc
      : [];
    const customCountries = [...new Set(customRaw.map((s) => String(s || '').trim()).filter(Boolean))];

    const topRaw = Array.isArray(src.topPicks) ? src.topPicks : Array.isArray(src.tp) ? src.tp : [];
    const topPicks = [...new Set(topRaw.filter(Boolean))].slice(0, 3);

    const seasonsRaw = Array.isArray(src.seasons) ? src.seasons : Array.isArray(src.se) ? src.se : [];
    const seasons = [...new Set(seasonsRaw.filter(Boolean))];

    const defaultColor = PARTICIPANT_COLORS[(fallbackIdx || 0) % PARTICIPANT_COLORS.length];

    return {
      id: String(src.id || generateId()),
      name: String(src.name || src.n || 'เพื่อนร่วมทริป').trim().slice(0, 40),
      color: /^#[0-9a-fA-F]{6}$/.test(String(src.color || src.c || ''))
        ? String(src.color || src.c)
        : defaultColor,
      scores,
      pace: String(src.pace || src.p || 'balanced'),
      transport: String(src.transport || src.t || 'flexible'),
      stay: String(src.stay || src.s || 'mid'),
      countries,
      topPicks,
      customCountries,
      months,
      preferredMonths,
      seasons,
      duration: String(src.duration || src.du || '7-9'),
      budgetMin,
      budgetMax,
      notes: String(src.notes != null ? src.notes : src.nt || '').trim().slice(0, 300),
      updatedAt: String(src.updatedAt || src.u || new Date().toISOString())
    };
  }

  // ---------- Compact Share Code Codec (TF1:... & TFG1:...) ----------
  function toCompactWire(r) {
    const { AXES } = TF.Data;
    const monthsBits = Array.from({ length: 12 }, (_, idx) => {
      const mNum = idx + 1;
      if (r.preferredMonths && r.preferredMonths.includes(mNum)) return '2';
      if (r.months && r.months.includes(mNum)) return '1';
      return '0';
    }).join('');

    return {
      id: r.id,
      n: r.name,
      c: r.color,
      a: AXES.map((ax) => clampScore(r.scores && r.scores[ax.key])),
      p: r.pace,
      t: r.transport,
      s: r.stay,
      d: r.countries || [],
      tp: r.topPicks || [],
      cc: r.customCountries || [],
      m: monthsBits,
      se: r.seasons || [],
      du: r.duration,
      bn: r.budgetMin,
      bx: r.budgetMax,
      nt: r.notes || '',
      u: r.updatedAt
    };
  }

  function encodeResponseCode(response) {
    const normalized = normalizeResponse(response);
    const wire = toCompactWire(normalized);
    return 'TF1:' + utf8ToBase64Url(JSON.stringify(wire));
  }

  function decodeResponseCode(code) {
    const trimmed = String(code || '').trim();
    const payload = trimmed.startsWith('TF1:') ? trimmed.slice(4) : trimmed;
    const parsed = JSON.parse(base64UrlToUtf8(payload));
    return normalizeResponse(parsed);
  }

  function encodeGroupCode(tripTitle, responses) {
    const wire = {
      v: 1,
      title: String(tripTitle || 'TripFuture').slice(0, 80),
      list: (responses || []).map((r) => toCompactWire(normalizeResponse(r)))
    };
    return 'TFG1:' + utf8ToBase64Url(JSON.stringify(wire));
  }

  function decodeGroupCode(code) {
    const trimmed = String(code || '').trim();
    const payload = trimmed.startsWith('TFG1:') ? trimmed.slice(5) : trimmed;
    const parsed = JSON.parse(base64UrlToUtf8(payload));
    if (!parsed || !Array.isArray(parsed.list)) {
      throw new Error('Invalid group payload');
    }
    return {
      title: parsed.title || '',
      responses: parsed.list.map((item, idx) => normalizeResponse(item, idx))
    };
  }

  function getBaseAppUrl() {
    return window.location.origin + window.location.pathname;
  }

  function buildResponseShareUrl(response) {
    const code = encodeResponseCode(response).slice(4); // strip TF1:
    return `${getBaseAppUrl()}#r=${code}`;
  }

  function buildGroupShareUrl(tripTitle, responses) {
    const code = encodeGroupCode(tripTitle, responses).slice(5); // strip TFG1:
    return `${getBaseAppUrl()}#g=${code}`;
  }

  function buildRoomInviteUrl(sheetUrl, tripId) {
    const params = new URLSearchParams();
    params.set('sheet', sheetUrl.trim());
    if (tripId && tripId.trim()) {
      params.set('trip', tripId.trim());
    }
    return `${getBaseAppUrl()}?${params.toString()}`;
  }

  /**
   * Parses messy pasted text copied from LINE / Messenger / Discord.
   * Extracts TF1:... codes, TFG1:... group codes, #r=... / ?r=... / #g=... URLs, or raw JSON.
   */
  function extractResponsesFromChatText(text) {
    const input = String(text || '').trim();
    const found = [];
    const errors = [];
    let groupTitle = '';

    if (!input) return { responses: [], errors: [], groupTitle: '' };

    // 1. Check if the entire pasted text is raw JSON
    if (input.startsWith('{') || input.startsWith('[')) {
      try {
        const res = parseGroupJSON(input);
        return { responses: res.responses, errors: [], groupTitle: res.title || '' };
      } catch (_e) {
        // Fall through to token scanning
      }
    }

    const seenTokens = new Set();

    // 2. Match TFG1: group codes & #g= / ?g= links
    const groupRegex = /(?:TFG1:|[#?&]g=)([A-Za-z0-9_-]{16,})/g;
    let match;
    while ((match = groupRegex.exec(input)) !== null) {
      const tok = 'G:' + match[1];
      if (seenTokens.has(tok)) continue;
      seenTokens.add(tok);
      try {
        const decoded = decodeGroupCode('TFG1:' + match[1]);
        if (decoded.title && !groupTitle) groupTitle = decoded.title;
        decoded.responses.forEach((r) => found.push(r));
      } catch (err) {
        errors.push('พบโค้ดกลุ่มที่ไม่สมบูรณ์ 1 รายการ');
      }
    }

    // 3. Match TF1: individual codes & #r= / ?r= links
    const singleRegex = /(?:TF1:|[#?&]r=)([A-Za-z0-9_-]{16,})/g;
    while ((match = singleRegex.exec(input)) !== null) {
      const tok = 'R:' + match[1];
      if (seenTokens.has(tok)) continue;
      seenTokens.add(tok);
      try {
        found.push(decodeResponseCode('TF1:' + match[1]));
      } catch (err) {
        errors.push('พบโค้ดรายบุคคลที่ไม่สมบูรณ์ 1 รายการ');
      }
    }

    // Deduplicate extracted list by id (last wins)
    const dedupMap = new Map();
    found.forEach((r) => dedupMap.set(r.id, r));

    return {
      responses: Array.from(dedupMap.values()),
      errors,
      groupTitle
    };
  }

  /**
   * Check current URL query/hash on page load for incoming shared data or Sheets room.
   */
  function inspectIncomingUrl() {
    const result = {
      singleResponse: null,
      groupSnapshot: null,
      sheetUrl: '',
      tripId: ''
    };

    try {
      const qs = new URLSearchParams(window.location.search);
      const hashStr = window.location.hash ? window.location.hash.slice(1) : '';
      const hs = new URLSearchParams(hashStr);

      if (qs.get('sheet')) result.sheetUrl = qs.get('sheet');
      if (qs.get('trip')) result.tripId = qs.get('trip');

      const rToken = hs.get('r') || qs.get('r');
      const gToken = hs.get('g') || qs.get('g');

      if (rToken) {
        result.singleResponse = decodeResponseCode('TF1:' + rToken);
      }
      if (gToken) {
        result.groupSnapshot = decodeGroupCode('TFG1:' + gToken);
      }
    } catch (err) {
      console.warn('TripFuture URL parse skipped:', err);
    }

    return result;
  }

  // ---------- JSON Import / Export ----------
  function triggerFileDownload(filename, content, mimeType) {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function exportGroupJSON(tripTitle, responses) {
    const payload = {
      app: 'TripFuture',
      schemaVersion: 1,
      exportedAt: new Date().toISOString(),
      tripTitle: tripTitle || 'TripFuture',
      responses: (responses || []).map((r, i) => normalizeResponse(r, i))
    };
    const dateStr = new Date().toISOString().slice(0, 10);
    triggerFileDownload(
      `tripfuture-group-${dateStr}.json`,
      JSON.stringify(payload, null, 2),
      'application/json;charset=utf-8'
    );
  }

  function parseGroupJSON(text) {
    const parsed = JSON.parse(text);
    if (Array.isArray(parsed)) {
      return { title: '', responses: parsed.map((item, i) => normalizeResponse(item, i)) };
    }
    if (parsed && Array.isArray(parsed.responses)) {
      return {
        title: parsed.tripTitle || parsed.title || '',
        responses: parsed.responses.map((item, i) => normalizeResponse(item, i))
      };
    }
    if (parsed && Array.isArray(parsed.list)) {
      return {
        title: parsed.title || '',
        responses: parsed.list.map((item, i) => normalizeResponse(item, i))
      };
    }
    if (parsed && (parsed.name || parsed.n || parsed.scores || parsed.a)) {
      return { title: '', responses: [normalizeResponse(parsed, 0)] };
    }
    throw new Error('โครงสร้างไฟล์ JSON ไม่ถูกต้อง');
  }

  // ---------- CSV Export / Import with UTF-8 BOM (Excel Thai Safe!) ----------
  function escapeCsvCell(val) {
    const s = String(val == null ? '' : val);
    if (/[",\r\n]/.test(s)) {
      return '"' + s.replace(/"/g, '""') + '"';
    }
    return s;
  }

  function buildCSVContent(responses) {
    const { AXES, DEST_BY_ID, MONTHS } = TF.Data;
    const headers = [
      'id',
      'ชื่อ',
      'สี',
      ...AXES.map((a) => a.label),
      'จังหวะทริป',
      'การเดินทาง',
      'สไตล์ที่พัก',
      'ประเทศที่อยากไป (ID)',
      'ประเทศที่อยากไป (ชื่อ)',
      'ประเทศอันดับต้นๆ',
      'ประเทศที่เพิ่มเอง',
      'เดือนที่สะดวก',
      'เดือนที่สะดวกมาก',
      'ฤดูกาลที่ชอบ',
      'จำนวนวัน',
      'งบต่ำสุด (THB)',
      'งบสูงสุด (THB)',
      'หมายเหตุ',
      'อัปเดตล่าสุด'
    ];

    const rows = [headers.map(escapeCsvCell).join(',')];

    (responses || []).forEach((r) => {
      const norm = normalizeResponse(r);
      const countryNames = norm.countries.map((id) => (DEST_BY_ID[id] ? DEST_BY_ID[id].nameTh : id));
      const monthNames = norm.months.map((m) => `${m}:${MONTHS[m - 1].short}`);
      const prefMonthNames = norm.preferredMonths.map((m) => `${m}:${MONTHS[m - 1].short}`);

      const cols = [
        norm.id,
        norm.name,
        norm.color,
        ...AXES.map((a) => norm.scores[a.key]),
        norm.pace,
        norm.transport,
        norm.stay,
        norm.countries.join('; '),
        countryNames.join('; '),
        norm.topPicks.join('; '),
        norm.customCountries.join('; '),
        monthNames.join('; '),
        prefMonthNames.join('; '),
        norm.seasons.join('; '),
        norm.duration,
        norm.budgetMin,
        norm.budgetMax,
        norm.notes,
        norm.updatedAt
      ];
      rows.push(cols.map(escapeCsvCell).join(','));
    });

    // UTF-8 BOM (\uFEFF) ensures Microsoft Excel opens Thai cleanly with zero garbled text
    return '\uFEFF' + rows.join('\r\n');
  }

  function exportGroupCSV(responses) {
    const csv = buildCSVContent(responses);
    const dateStr = new Date().toISOString().slice(0, 10);
    triggerFileDownload(`tripfuture-survey-${dateStr}.csv`, csv, 'text/csv;charset=utf-8');
  }

  /**
   * Full RFC-4180 CSV parser supporting UTF-8 BOM, quoted commas, and multiline notes.
   */
  function parseCsvRows(text) {
    const clean = String(text || '').replace(/^\uFEFF/, '');
    const rows = [];
    let row = [];
    let cell = '';
    let inQuotes = false;

    for (let i = 0; i < clean.length; i++) {
      const ch = clean[i];
      if (inQuotes) {
        if (ch === '"') {
          if (clean[i + 1] === '"') {
            cell += '"';
            i += 1;
          } else {
            inQuotes = false;
          }
        } else {
          cell += ch;
        }
      } else {
        if (ch === '"') {
          inQuotes = true;
        } else if (ch === ',') {
          row.push(cell);
          cell = '';
        } else if (ch === '\r') {
          if (clean[i + 1] === '\n') i += 1;
          row.push(cell);
          rows.push(row);
          row = [];
          cell = '';
        } else if (ch === '\n') {
          row.push(cell);
          rows.push(row);
          row = [];
          cell = '';
        } else {
          cell += ch;
        }
      }
    }
    if (cell.length > 0 || row.length > 0) {
      row.push(cell);
      rows.push(row);
    }
    return rows.filter((r) => r.some((c) => String(c).trim() !== ''));
  }

  function splitSemi(str) {
    return String(str || '')
      .split(/[;|]/)
      .map((s) => s.trim())
      .filter(Boolean);
  }

  function parseMonthList(str) {
    const { MONTHS } = TF.Data;
    const parts = splitSemi(str);
    const nums = [];
    parts.forEach((p) => {
      const leadingNum = parseInt(p, 10);
      if (!Number.isNaN(leadingNum) && leadingNum >= 1 && leadingNum <= 12) {
        nums.push(leadingNum);
        return;
      }
      const byName = MONTHS.find((m) => m.short === p || m.full === p || m.en.toLowerCase() === p.toLowerCase());
      if (byName) nums.push(byName.num);
    });
    return [...new Set(nums)].sort((a, b) => a - b);
  }

  function parseGroupCSV(text) {
    const { AXES, DESTINATIONS } = TF.Data;
    const rows = parseCsvRows(text);
    if (rows.length < 2) {
      throw new Error('ไฟล์ CSV ไม่มีข้อมูลแถวผู้ตอบ');
    }

    const headers = rows[0].map((h) => h.trim());
    const idxOf = (...candidates) => {
      for (const c of candidates) {
        const i = headers.findIndex((h) => h === c || h.toLowerCase() === c.toLowerCase());
        if (i !== -1) return i;
      }
      return -1;
    };

    const nameIdx = idxOf('ชื่อ', 'name');
    if (nameIdx === -1) {
      throw new Error('ไม่พบคอลัมน์ "ชื่อ" หรือ "name" ในไฟล์ CSV');
    }

    const idIdx = idxOf('id');
    const colorIdx = idxOf('สี', 'color');
    const paceIdx = idxOf('จังหวะทริป', 'pace');
    const transportIdx = idxOf('การเดินทาง', 'transport');
    const stayIdx = idxOf('สไตล์ที่พัก', 'stay');
    const countriesIdIdx = idxOf('ประเทศที่อยากไป (ID)', 'countries');
    const countriesNameIdx = idxOf('ประเทศที่อยากไป (ชื่อ)');
    const topPicksIdx = idxOf('ประเทศอันดับต้นๆ', 'topPicks');
    const customIdx = idxOf('ประเทศที่เพิ่มเอง', 'customCountries');
    const monthsIdx = idxOf('เดือนที่สะดวก', 'months');
    const prefMonthsIdx = idxOf('เดือนที่สะดวกมาก', 'preferredMonths');
    const seasonsIdx = idxOf('ฤดูกาลที่ชอบ', 'seasons');
    const durationIdx = idxOf('จำนวนวัน', 'duration');
    const budgetMinIdx = idxOf('งบต่ำสุด (THB)', 'budgetMin');
    const budgetMaxIdx = idxOf('งบสูงสุด (THB)', 'budgetMax');
    const notesIdx = idxOf('หมายเหตุ', 'notes');
    const updatedIdx = idxOf('อัปเดตล่าสุด', 'updatedAt');

    const axisIdxs = AXES.map((a) => ({
      key: a.key,
      idx: idxOf(a.label, a.key, a.en)
    }));

    const responses = [];
    for (let r = 1; r < rows.length; r++) {
      const cols = rows[r];
      const name = String(cols[nameIdx] || '').trim();
      if (!name) continue;

      const scores = {};
      axisIdxs.forEach(({ key, idx }) => {
        scores[key] = idx !== -1 ? clampScore(cols[idx]) : 3;
      });

      let countries = countriesIdIdx !== -1 ? splitSemi(cols[countriesIdIdx]) : [];
      if (!countries.length && countriesNameIdx !== -1) {
        const names = splitSemi(cols[countriesNameIdx]);
        names.forEach((nm) => {
          const found = DESTINATIONS.find((d) => d.nameTh === nm || d.nameEn.toLowerCase() === nm.toLowerCase());
          if (found) countries.push(found.id);
        });
      }

      responses.push(
        normalizeResponse(
          {
            id: idIdx !== -1 && cols[idIdx] ? cols[idIdx].trim() : generateId(),
            name,
            color: colorIdx !== -1 ? cols[colorIdx] : '',
            scores,
            pace: paceIdx !== -1 ? cols[paceIdx] : 'balanced',
            transport: transportIdx !== -1 ? cols[transportIdx] : 'flexible',
            stay: stayIdx !== -1 ? cols[stayIdx] : 'mid',
            countries,
            topPicks: topPicksIdx !== -1 ? splitSemi(cols[topPicksIdx]) : [],
            customCountries: customIdx !== -1 ? splitSemi(cols[customIdx]) : [],
            months: monthsIdx !== -1 ? parseMonthList(cols[monthsIdx]) : [],
            preferredMonths: prefMonthsIdx !== -1 ? parseMonthList(cols[prefMonthsIdx]) : [],
            seasons: seasonsIdx !== -1 ? splitSemi(cols[seasonsIdx]) : [],
            duration: durationIdx !== -1 ? cols[durationIdx] : '7-9',
            budgetMin: budgetMinIdx !== -1 ? Number(String(cols[budgetMinIdx]).replace(/[^\d.]/g, '')) : 35000,
            budgetMax: budgetMaxIdx !== -1 ? Number(String(cols[budgetMaxIdx]).replace(/[^\d.]/g, '')) : 65000,
            notes: notesIdx !== -1 ? cols[notesIdx] : '',
            updatedAt: updatedIdx !== -1 && cols[updatedIdx] ? cols[updatedIdx] : new Date().toISOString()
          },
          r - 1
        )
      );
    }

    if (!responses.length) {
      throw new Error('ไม่พบข้อมูลผู้ตอบที่ใช้งานได้ในไฟล์ CSV');
    }

    return responses;
  }

  // ---------- Google Sheets (Apps Script Web App) Real-time Sync ----------
  function validateScriptUrl(url) {
    const clean = String(url || '').trim();
    if (!/^https:\/\/script\.google\.com\/macros\/s\/.+\/exec(\?.*)?$/i.test(clean)) {
      throw new Error('URL ต้องเป็น Google Apps Script Web App ที่ลงท้ายด้วย /exec');
    }
    return clean;
  }

  async function sheetsGet(baseUrl, params) {
    const clean = validateScriptUrl(baseUrl);
    const url = new URL(clean);
    Object.entries(params || {}).forEach(([k, v]) => {
      if (v != null && v !== '') url.searchParams.set(k, String(v));
    });
    const res = await fetch(url.toString(), { method: 'GET', redirect: 'follow' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    if (!data || data.ok === false) {
      throw new Error((data && data.error) || 'Google Sheets ตอบกลับผิดพลาด');
    }
    return data;
  }

  async function sheetsPost(baseUrl, payload) {
    const clean = validateScriptUrl(baseUrl);
    // Use text/plain so browsers send a CORS simple request (no OPTIONS preflight rejected by Apps Script)
    const res = await fetch(clean, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(payload),
      redirect: 'follow'
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    if (!data || data.ok === false) {
      throw new Error((data && data.error) || 'บันทึกไปยัง Google Sheets ไม่สำเร็จ');
    }
    return data;
  }

  async function testSheetsConnection(url, tripId) {
    return sheetsGet(url, { action: 'ping', tripId: tripId || 'default' });
  }

  async function pullFromSheets(url, tripId) {
    const data = await sheetsGet(url, { action: 'list', tripId: tripId || 'default' });
    const list = Array.isArray(data.responses)
      ? data.responses.map((r, i) => normalizeResponse(r, i))
      : [];
    return {
      tripTitle: data.tripTitle || '',
      responses: list
    };
  }

  async function pushResponseToSheets(url, tripId, tripTitle, response) {
    return sheetsPost(url, {
      action: 'upsert',
      tripId: tripId || 'default',
      tripTitle: tripTitle || 'TripFuture',
      response: normalizeResponse(response)
    });
  }

  async function bulkPushToSheets(url, tripId, tripTitle, responses) {
    return sheetsPost(url, {
      action: 'bulkUpsert',
      tripId: tripId || 'default',
      tripTitle: tripTitle || 'TripFuture',
      responses: (responses || []).map((r, i) => normalizeResponse(r, i))
    });
  }

  async function deleteFromSheets(url, tripId, id) {
    return sheetsPost(url, {
      action: 'delete',
      tripId: tripId || 'default',
      id
    });
  }

  // Embedded copy of google-apps-script/Code.gs so users can copy directly from the UI!
  const APPS_SCRIPT_CODE = `/**
 * TripFuture — Real-Time Google Sheets Backend (Google Apps Script)
 * วิธีติดตั้ง:
 * 1. สร้าง Google Sheet ใหม่ -> เมนู ส่วนขยาย (Extensions) -> Apps Script
 * 2. วางโค้ดนี้แทนที่ทั้งหมดในไฟล์ Code.gs แล้วกดบันทึก
 * 3. กด ทำให้ใช้งานได้ (Deploy) -> การทำให้ใช้งานได้รายการใหม่ (New deployment)
 * 4. เลือกประเภท: เว็บแอป (Web app)
 *    - ดำเนินการในฐานะ (Execute as): ฉัน (Me)
 *    - ผู้ที่มีสิทธิ์เข้าถึง (Who has access): ทุกคน (Anyone)
 * 5. คัดลอก URL ที่ลงท้ายด้วย /exec มาวางในหน้า "เชื่อมต่อ Google Sheets" ของ TripFuture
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
  const split = (v) => String(v || '').split(';').map(s => s.trim()).filter(Boolean);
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
}`;

  TF.Sync = {
    generateId,
    normalizeResponse,
    encodeResponseCode,
    decodeResponseCode,
    encodeGroupCode,
    decodeGroupCode,
    buildResponseShareUrl,
    buildGroupShareUrl,
    buildRoomInviteUrl,
    extractResponsesFromChatText,
    inspectIncomingUrl,
    exportGroupJSON,
    parseGroupJSON,
    buildCSVContent,
    exportGroupCSV,
    parseGroupCSV,
    testSheetsConnection,
    pullFromSheets,
    pushResponseToSheets,
    bulkPushToSheets,
    deleteFromSheets,
    triggerFileDownload,
    APPS_SCRIPT_CODE
  };
})(window);
