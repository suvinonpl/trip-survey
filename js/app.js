/* ==========================================================================
   TripFuture — Main Application Controller
   ========================================================================== */
(function (global) {
  'use strict';

  const TF = (global.TripFuture = global.TripFuture || {});
  const STORAGE_KEY = 'tripfuture_state_v1';

  const $ = (id) => document.getElementById(id);

  function escapeHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function createEmptyDraft(colorIdx) {
    const { AXES, PARTICIPANT_COLORS } = TF.Data;
    const scores = {};
    AXES.forEach((a) => {
      scores[a.key] = 3;
    });
    return {
      id: null,
      name: '',
      color: PARTICIPANT_COLORS[(colorIdx || 0) % PARTICIPANT_COLORS.length],
      scores,
      pace: 'balanced',
      transport: 'flexible',
      stay: 'mid',
      countries: [],
      topPicks: [],
      customCountries: [],
      months: [],
      preferredMonths: [],
      seasons: [],
      duration: '7-9',
      budgetMin: 35000,
      budgetMax: 65000,
      notes: ''
    };
  }

  const state = {
    tripTitle: TF.Data.SAMPLE_GROUP_TITLE,
    responses: [],
    isSampleMode: false,
    sampleBannerDismissed: false,

    // View state
    radarMode: 'average',
    compareIds: [],
    compareShowAvg: true,
    highlightedMemberId: null,
    lockedHighlightId: null,
    selectedHeatmapMonth: null,
    destTab: 'recommended',
    collabTab: 'share',

    // Destination picker filter state
    destSearch: '',
    destRegion: 'all',

    // Form draft state
    editingId: null,
    draft: createEmptyDraft(0),

    // Modal state
    lastSharedResponse: null,
    pendingIncoming: null,

    // Google Sheets config
    sheets: {
      url: '',
      tripId: 'default',
      autoSync: true,
      connected: false,
      lastSyncedAt: ''
    }
  };

  let radarChart = null;
  let currentAnalysis = null;

  // ---------- Persistence ----------
  function saveState() {
    try {
      const payload = {
        tripTitle: state.tripTitle,
        responses: state.responses,
        isSampleMode: state.isSampleMode,
        sheets: state.sheets
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch (err) {
      console.warn('localStorage save failed:', err);
    }
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.responses)) {
          state.tripTitle = parsed.tripTitle || 'ทริปแก๊งเพื่อน 2026–2027';
          state.responses = parsed.responses.map((r, i) => TF.Sync.normalizeResponse(r, i));
          state.isSampleMode = Boolean(parsed.isSampleMode);
          if (parsed.sheets) {
            state.sheets = Object.assign({}, state.sheets, parsed.sheets);
          }
          return true;
        }
      }
    } catch (err) {
      console.warn('localStorage load failed:', err);
    }
    return false;
  }

  function loadSampleGroup(silent) {
    state.tripTitle = TF.Data.SAMPLE_GROUP_TITLE;
    state.responses = TF.Data.SAMPLE_RESPONSES.map((r, i) => TF.Sync.normalizeResponse(r, i));
    state.isSampleMode = true;
    state.sampleBannerDismissed = false;
    state.compareIds = state.responses.slice(0, 2).map((r) => r.id);
    state.highlightedMemberId = null;
    state.lockedHighlightId = null;
    saveState();
    renderAll();
    if (!silent) showToast('โหลดข้อมูลตัวอย่างกลุ่ม 5 คนเรียบร้อยแล้ว', 'success');
  }

  // ---------- Toast & Clipboard ----------
  function showToast(message, type) {
    const stack = $('toast-stack');
    if (!stack) return;
    const el = document.createElement('div');
    el.className = 'toast' + (type ? ' ' + type : '');
    el.textContent = message;
    stack.appendChild(el);
    setTimeout(() => {
      el.style.opacity = '0';
      el.style.transform = 'translateY(6px)';
      el.style.transition = 'opacity 0.2s ease, transform 0.2s ease';
      setTimeout(() => el.remove(), 220);
    }, 3000);
  }

  async function copyText(text, successMsg) {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      }
      showToast(successMsg || 'คัดลอกลงคลิปบอร์ดแล้ว', 'success');
    } catch (err) {
      showToast('คัดลอกไม่สำเร็จ กรุณากดคลุมและคัดลอกด้วยตนเอง', 'error');
    }
  }

  // ---------- Merge Helper ----------
  function mergeResponses(incomingList, replaceAll, newTitle) {
    const normalized = (incomingList || []).map((r, i) => TF.Sync.normalizeResponse(r, i));
    if (replaceAll) {
      state.responses = normalized;
    } else {
      const byId = new Map(state.responses.map((r) => [r.id, r]));
      normalized.forEach((r) => {
        byId.set(r.id, r);
      });
      state.responses = Array.from(byId.values());
    }
    if (newTitle) {
      state.tripTitle = newTitle;
    }
    state.isSampleMode = false;
    ensureCompareIds();
    saveState();
    renderAll();
  }

  function ensureCompareIds() {
    const validIds = new Set(state.responses.map((r) => r.id));
    state.compareIds = state.compareIds.filter((id) => validIds.has(id));
    if (state.compareIds.length === 0 && state.responses.length > 0) {
      state.compareIds = state.responses.slice(0, Math.min(2, state.responses.length)).map((r) => r.id);
    }
    if (state.highlightedMemberId && !validIds.has(state.highlightedMemberId)) {
      state.highlightedMemberId = null;
      state.lockedHighlightId = null;
    }
  }

  // ==========================================================================
  // RENDERING — OVERVIEW, RADAR, INSIGHTS & ROSTER
  // ==========================================================================
  function renderTopbarAndBanner() {
    const n = state.responses.length;
    const countEl = $('topbar-member-count');
    if (countEl) {
      countEl.innerHTML = `<span class="member-pill-dot"></span><span>${n} คน</span>`;
    }
    const titleInput = $('trip-title-input');
    if (titleInput && document.activeElement !== titleInput) {
      titleInput.value = state.tripTitle;
    }
    const banner = $('sample-banner');
    if (banner) {
      banner.classList.toggle('hidden', !state.isSampleMode || state.sampleBannerDismissed);
    }
    const liveBadge = $('sheets-live-badge');
    if (liveBadge) {
      liveBadge.classList.toggle('hidden', !state.sheets.connected || !state.sheets.url);
    }
  }

  function renderRadarSection() {
    ensureCompareIds();

    // Update mode tabs
    document.querySelectorAll('.mode-tab[data-mode]').forEach((btn) => {
      const active = btn.dataset.mode === state.radarMode;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-selected', String(active));
    });

    // Update Canvas
    if (radarChart) {
      radarChart.update({
        mode: state.radarMode,
        responses: state.responses,
        axisStats: currentAnalysis.axes,
        compareIds: state.compareIds,
        compareShowAvg: state.compareShowAvg,
        highlightedMemberId: state.highlightedMemberId
      });
    }

    // Render subbar (Legend / Compare selector / Hints)
    const subbar = $('radar-subbar');
    if (!subbar) return;

    if (state.responses.length === 0) {
      subbar.innerHTML = '<span class="radar-hint">ยังไม่มีข้อมูลสมาชิก — กรอกแบบสอบถามด้านล่าง หรือกดโหลดข้อมูลตัวอย่างเพื่อดูกราฟ</span>';
    } else if (state.radarMode === 'average') {
      subbar.innerHTML = `
        <div class="legend-chips">
          <span class="legend-chip active"><span class="swatch" style="background:#0F6B5E;"></span>ค่าเฉลี่ยกลุ่ม (${state.responses.length} คน)</span>
          ${state.responses.length >= 2 ? '<span class="legend-chip"><span class="swatch" style="background:rgba(15,107,94,0.22);"></span>แถบกระจาย Min–Max</span>' : ''}
        </div>
        <span class="radar-hint">วางเมาส์หรือแตะบนแกนเพื่อดูคะแนนรายคน</span>
      `;
    } else if (state.radarMode === 'overlay') {
      const chipsHtml = state.responses
        .map((r) => {
          const isFocused = state.highlightedMemberId === r.id;
          const isDimmed = Boolean(state.highlightedMemberId) && !isFocused;
          return `<button type="button" class="legend-chip ${isFocused ? 'active' : ''} ${isDimmed ? 'dimmed' : ''}" data-overlay-id="${escapeHtml(r.id)}">
            <span class="swatch" style="background:${escapeHtml(r.color)};"></span>${escapeHtml(r.name)}
          </button>`;
        })
        .join('');
      subbar.innerHTML = `
        <div class="legend-chips">${chipsHtml}</div>
        <span class="radar-hint">แตะชื่อเพื่อโฟกัสทีละคน</span>
      `;

      subbar.querySelectorAll('[data-overlay-id]').forEach((btn) => {
        const pid = btn.dataset.overlayId;
        btn.addEventListener('mouseenter', () => {
          if (!state.lockedHighlightId) {
            state.highlightedMemberId = pid;
            radarChart.update({ highlightedMemberId: pid });
          }
        });
        btn.addEventListener('mouseleave', () => {
          if (!state.lockedHighlightId) {
            state.highlightedMemberId = null;
            radarChart.update({ highlightedMemberId: null });
          }
        });
        btn.addEventListener('click', () => {
          if (state.lockedHighlightId === pid) {
            state.lockedHighlightId = null;
            state.highlightedMemberId = null;
          } else {
            state.lockedHighlightId = pid;
            state.highlightedMemberId = pid;
          }
          renderRadarSection();
        });
      });
    } else if (state.radarMode === 'compare') {
      const chipsHtml = state.responses
        .map((r) => {
          const isSel = state.compareIds.includes(r.id);
          return `<button type="button" class="legend-chip ${isSel ? 'active' : 'dimmed'}" data-compare-id="${escapeHtml(r.id)}">
            <span class="swatch" style="background:${escapeHtml(r.color)};"></span>${escapeHtml(r.name)}
          </button>`;
        })
        .join('');
      subbar.innerHTML = `
        <div class="legend-chips">${chipsHtml}</div>
        <label class="toggle-inline">
          <input type="checkbox" id="chk-compare-avg" ${state.compareShowAvg ? 'checked' : ''}> แสดงเส้นประค่าเฉลี่ยกลุ่ม
        </label>
      `;

      subbar.querySelectorAll('[data-compare-id]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const pid = btn.dataset.compareId;
          const idx = state.compareIds.indexOf(pid);
          if (idx !== -1) {
            if (state.compareIds.length > 1) {
              state.compareIds.splice(idx, 1);
            } else {
              showToast('เลือกอย่างน้อย 1 คนเพื่อเปรียบเทียบ', '');
              return;
            }
          } else {
            if (state.compareIds.length >= 4) {
              showToast('เทียบพร้อมกันได้สูงสุด 4 คน เพื่อให้อ่านกราฟง่าย', '');
              return;
            }
            state.compareIds.push(pid);
          }
          renderRadarSection();
        });
      });

      const chk = $('chk-compare-avg');
      if (chk) {
        chk.addEventListener('change', () => {
          state.compareShowAvg = chk.checked;
          renderRadarSection();
        });
      }
    } else if (state.radarMode === 'consensus') {
      subbar.innerHTML = `
        <div class="legend-chips">
          <span class="legend-chip active"><span class="swatch" style="background:#0F6B5E;"></span>✓ จุดร่วมชัดเจน (เห็นตรงกัน)</span>
          <span class="legend-chip active"><span class="swatch" style="background:#C9643B;"></span>! จุดต่างควรคุย (คะแนนกระจาย)</span>
        </div>
        <span class="radar-hint">เส้นขีดบนแกน = ช่วงต่ำสุด–สูงสุด</span>
      `;
    }

    renderInsightsPanel();
    renderRoster();
  }

  function handleRadarHover(axisIdx, pos) {
    const tip = $('radar-tooltip');
    if (!tip) return;
    if (axisIdx < 0 || !pos || state.responses.length === 0) {
      tip.classList.add('hidden');
      return;
    }

    const ax = currentAnalysis.axes.perAxis[axisIdx];
    const statusText =
      ax.status === 'consensus'
        ? 'จุดร่วมชัดเจน'
        : ax.status === 'divergent'
        ? 'ความคิดเห็นต่างกัน'
        : 'ปานกลาง';

    const membersToShow =
      state.radarMode === 'compare' && state.compareIds.length
        ? ax.entries.filter((e) => state.compareIds.includes(e.id))
        : ax.entries;

    const rowsHtml = membersToShow
      .map(
        (e) => `<div class="radar-tooltip-row">
          <span class="radar-tooltip-who"><span class="radar-tooltip-dot" style="background:${escapeHtml(e.color)};"></span>${escapeHtml(e.name)}</span>
          <strong class="tabular">${e.value} / 5</strong>
        </div>`
      )
      .join('');

    tip.innerHTML = `
      <div class="radar-tooltip-title">${escapeHtml(ax.label)}</div>
      <div class="radar-tooltip-meta tabular">เฉลี่ย ${ax.avg.toFixed(1)} · ช่วง ${ax.min}–${ax.max} · ${statusText}</div>
      <div class="radar-tooltip-rows">${rowsHtml}</div>
    `;
    tip.classList.remove('hidden');

    // Clamp tooltip cleanly inside radar-stage
    const stage = $('radar-stage');
    const stageW = stage ? stage.clientWidth : pos.width;
    const stageH = stage ? stage.clientHeight : pos.height;
    const tipW = tip.offsetWidth || 210;
    const tipH = tip.offsetHeight || 130;

    let left = pos.x + 16;
    if (left + tipW > stageW - 8) left = pos.x - tipW - 16;
    left = Math.max(8, left);

    let top = pos.y - tipH / 2;
    top = Math.max(8, Math.min(stageH - tipH - 8, top));

    tip.style.left = left + 'px';
    tip.style.top = top + 'px';
  }

  function renderInsightsPanel() {
    const panel = $('radar-insights-panel');
    if (!panel) return;

    if (state.responses.length === 0) {
      panel.innerHTML = `
        <div class="empty-state">
          <p style="font-weight:700; color:var(--ink-primary); margin-bottom:6px;">ยังไม่มีคำตอบในกลุ่มนี้</p>
          <p>เริ่มกรอกแบบสอบถามด้านล่าง หรือกด <strong>"รวมโค้ดจากแชท"</strong> เพื่อนำเข้าข้อมูลเพื่อนได้เลย</p>
        </div>
      `;
      return;
    }

    const { axes, traits } = currentAnalysis;

    let modeBodyHtml = '';

    if (state.radarMode === 'compare') {
      const selected = state.responses.filter((r) => state.compareIds.includes(r.id));
      const headCols = selected
        .map(
          (r) => `<th><span class="swatch" style="display:inline-block;background:${escapeHtml(r.color)};vertical-align:middle;margin-right:4px;"></span>${escapeHtml(r.name)}</th>`
        )
        .join('');
      const bodyRows = TF.Data.AXES.map((ax) => {
        const vals = selected.map((r) => Number(r.scores[ax.key]) || 3);
        const gap = vals.length >= 2 ? Math.max(...vals) - Math.min(...vals) : 0;
        const cells = vals.map((v) => `<td class="tabular"><strong>${v}</strong></td>`).join('');
        const gapStyle = gap >= 3 ? 'color:var(--accent-terracotta);font-weight:700;' : 'color:var(--ink-muted);';
        return `<tr>
          <td>${escapeHtml(ax.shortLabel[0])}</td>
          ${cells}
          <td class="tabular" style="${gapStyle}">${vals.length >= 2 ? 'Δ' + gap : '-'}</td>
        </tr>`;
      }).join('');

      modeBodyHtml = `
        <div class="insight-block">
          <div class="insight-block-title">
            <span>ตารางเทียบคะแนนรายคน</span>
            <span class="field-hint">Δ = ส่วนต่างสูงสุด</span>
          </div>
          <table class="compare-table">
            <thead>
              <tr><th>แกน</th>${headCols}<th>ต่าง</th></tr>
            </thead>
            <tbody>${bodyRows}</tbody>
          </table>
        </div>
      `;
    } else if (state.radarMode === 'consensus') {
      const consensusHtml = axes.consensusAxes
        .map(
          (a) => `<div class="status-item consensus">
            <span><strong>✓ ${escapeHtml(a.label)}</strong></span>
            <span class="status-badge tabular">เฉลี่ย ${a.avg.toFixed(1)} · ช่วง ${a.min}–${a.max}</span>
          </div>`
        )
        .join('');
      const divergentHtml = axes.divergentAxes
        .map(
          (a) => `<div class="status-item divergent">
            <span><strong>! ${escapeHtml(a.label)}</strong></span>
            <span class="status-badge tabular">ช่วง ${a.min}–${a.max} (SD ${a.stdDev.toFixed(2)})</span>
          </div>`
        )
        .join('');

      modeBodyHtml = `
        <div class="insight-block">
          <div class="insight-block-title"><span>จุดร่วมชัดเจน — ใส่ในแพลนได้เลย</span></div>
          <div class="status-list">${consensusHtml || '<p class="field-hint">ต้องมีอย่างน้อย 2 คนเพื่อหาจุดร่วม</p>'}</div>
        </div>
        <div class="insight-block">
          <div class="insight-block-title"><span>จุดต่างที่ควรตกลง/แบ่งวันอิสระ</span></div>
          <div class="status-list">${divergentHtml || '<p class="field-hint">ยังไม่มีแกนที่แตกต่างกันมาก</p>'}</div>
        </div>
      `;
    } else {
      // Average & Overlay mode: clean 8-axis score bars sorted highest to lowest
      const sortedAxes = [...axes.perAxis].sort((a, b) => b.avg - a.avg);
      const barsHtml = sortedAxes
        .map((a) => {
          const pct = Math.round((a.avg / 5) * 100);
          return `<div class="axis-bar-row">
            <span class="axis-bar-name" title="${escapeHtml(a.label)}">${escapeHtml(a.label)}</span>
            <div class="axis-bar-track"><div class="axis-bar-fill ${a.status === 'divergent' ? 'divergent' : ''}" style="width:${pct}%;"></div></div>
            <span class="axis-bar-val">${a.avg.toFixed(1)}</span>
          </div>`;
        })
        .join('');

      modeBodyHtml = `
        <div class="insight-block">
          <div class="insight-block-title">
            <span>คะแนนเฉลี่ย 8 แกน</span>
            <span class="field-hint">สีส้ม = ความเห็นต่าง</span>
          </div>
          <div class="axis-bar-list">${barsHtml}</div>
        </div>
      `;
    }

    // Travel traits consensus (Pace, Transport, Stay)
    const paceW = traits.pace.winner;
    const transW = traits.transport.winner;
    const stayW = traits.stay.winner;

    panel.innerHTML = `
      <div class="archetype-strip">
        <div class="archetype-label">Group Travel DNA</div>
        <div class="archetype-value">${escapeHtml(axes.archetype)}</div>
      </div>

      ${modeBodyHtml}

      <div class="insight-block">
        <div class="insight-block-title"><span>สไตล์เสริมที่เสียงส่วนใหญ่ตรงกัน</span></div>
        <div class="trait-grid">
          <div class="trait-pill">
            <div class="trait-pill-k">จังหวะทริป</div>
            <div class="trait-pill-v">${paceW ? escapeHtml(paceW.label) : '-'}</div>
            <div class="trait-pill-pct tabular">${paceW ? `${paceW.count}/${state.responses.length} คน (${paceW.pct}%)` : ''}</div>
          </div>
          <div class="trait-pill">
            <div class="trait-pill-k">การเดินทาง</div>
            <div class="trait-pill-v">${transW ? escapeHtml(transW.label) : '-'}</div>
            <div class="trait-pill-pct tabular">${transW ? `${transW.count}/${state.responses.length} คน (${transW.pct}%)` : ''}</div>
          </div>
          <div class="trait-pill">
            <div class="trait-pill-k">สไตล์ที่พัก</div>
            <div class="trait-pill-v">${stayW ? escapeHtml(stayW.label) : '-'}</div>
            <div class="trait-pill-pct tabular">${stayW ? `${stayW.count}/${state.responses.length} คน (${stayW.pct}%)` : ''}</div>
          </div>
        </div>
      </div>
    `;
  }

  function renderRoster() {
    const list = $('roster-list');
    const countEl = $('roster-count');
    if (countEl) countEl.textContent = String(state.responses.length);
    if (!list) return;

    if (state.responses.length === 0) {
      list.innerHTML = '<p class="field-hint" style="padding:8px 0;">ยังไม่มีสมาชิกในกลุ่ม</p>';
      return;
    }

    list.innerHTML = state.responses
      .map((r) => {
        const budgetText = `${TF.Data.formatShortTHB(r.budgetMin)}–${TF.Data.formatShortTHB(r.budgetMax)}`;
        const destCount = (r.countries || []).length + (r.customCountries || []).length;
        return `<div class="roster-item">
          <div class="roster-info">
            <span class="swatch" style="background:${escapeHtml(r.color)};"></span>
            <div style="min-width:0;">
              <div class="roster-name">${escapeHtml(r.name)}</div>
              <div class="roster-meta tabular">${budgetText} · ${destCount} ประเทศ · ${(r.months || []).length} เดือน</div>
            </div>
          </div>
          <div class="roster-actions">
            <button type="button" class="btn btn-ghost btn-xs" data-action="share" data-id="${escapeHtml(r.id)}" title="คัดลอกโค้ด/ลิงก์ของ ${escapeHtml(r.name)}">แชร์</button>
            <button type="button" class="btn btn-ghost btn-xs" data-action="edit" data-id="${escapeHtml(r.id)}">แก้</button>
            <button type="button" class="btn btn-danger-ghost btn-xs" data-action="delete" data-id="${escapeHtml(r.id)}" aria-label="ลบ ${escapeHtml(r.name)}">✕</button>
          </div>
        </div>`;
      })
      .join('');

    list.querySelectorAll('button[data-action]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = btn.dataset.id;
        const action = btn.dataset.action;
        const target = state.responses.find((r) => r.id === id);
        if (!target) return;

        if (action === 'edit') {
          startEditingMember(target);
        } else if (action === 'share') {
          openShareModal(target);
        } else if (action === 'delete') {
          if (!confirm(`ลบข้อมูลของ "${target.name}" ออกจากกลุ่มใช่หรือไม่?`)) return;
          state.responses = state.responses.filter((r) => r.id !== id);
          if (state.editingId === id) resetForm();
          saveState();
          renderAll();
          showToast(`ลบข้อมูลของ ${target.name} แล้ว`, '');
          if (state.sheets.connected && state.sheets.url && state.sheets.autoSync) {
            try {
              await TF.Sync.deleteFromSheets(state.sheets.url, state.sheets.tripId, id);
            } catch (_e) {
              // Silent background fallback
            }
          }
        }
      });
    });
  }

  // ==========================================================================
  // RENDERING — 12-MONTH HEATMAP & THB BUDGET OVERLAP
  // ==========================================================================
  function renderHeatmapSection() {
    const grid = $('heatmap-grid');
    const detailBox = $('month-detail-box');
    const bestBadge = $('best-month-badge');
    const summaryRow = $('season-duration-summary');
    if (!grid) return;

    const hm = currentAnalysis.heatmap;
    const n = state.responses.length;

    if (bestBadge) {
      if (hm.bestMonths.length > 0) {
        bestBadge.textContent = `ช่วงทอง: ${hm.bestMonths.map((m) => m.short).join(' · ')}`;
        bestBadge.classList.remove('hidden');
      } else {
        bestBadge.classList.add('hidden');
      }
    }

    if (!state.selectedHeatmapMonth && hm.bestMonths.length > 0) {
      state.selectedHeatmapMonth = hm.bestMonths[0].num;
    }

    grid.innerHTML = hm.months
      .map((m) => {
        let heatClass = '';
        if (m.totalCount > 0) {
          if (m.intensity >= 0.8) heatClass = 'heat-4';
          else if (m.intensity >= 0.55) heatClass = 'heat-3';
          else if (m.intensity >= 0.3) heatClass = 'heat-2';
          else heatClass = 'heat-1';
        }
        const selectedStyle = state.selectedHeatmapMonth === m.num ? 'border-color: var(--ink-primary); border-width: 2px;' : '';
        return `<button type="button" class="month-cell ${heatClass} ${m.isBest ? 'is-best' : ''}" data-month="${m.num}" style="${selectedStyle}">
          <div class="month-cell-top">
            <span class="month-cell-name">${m.short}</span>
            ${m.isBest ? '<span class="month-cell-best-tag">Best</span>' : ''}
          </div>
          <div class="month-cell-count">${m.totalCount}/${n} คน</div>
          <div class="month-cell-sub">${m.preferredCount > 0 ? `★ สะดวกมาก ${m.preferredCount}` : m.totalCount > 0 ? 'พอได้' : 'ยังไม่มีคนเลือก'}</div>
        </button>`;
      })
      .join('');

    grid.querySelectorAll('.month-cell').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.selectedHeatmapMonth = Number(btn.dataset.month);
        renderHeatmapSection();
      });
    });

    if (detailBox) {
      const activeMonth = hm.months.find((m) => m.num === state.selectedHeatmapMonth);
      if (!activeMonth || n === 0) {
        detailBox.textContent = 'คลิกที่เดือนใดก็ได้ด้านบนเพื่อดูว่าใครสะดวกบ้าง';
      } else if (activeMonth.members.length === 0) {
        detailBox.innerHTML = `<strong>${activeMonth.full}:</strong> ยังไม่มีสมาชิกเลือกเดือนนี้`;
      } else {
        const chips = activeMonth.members
          .map(
            (mem) => `<span class="voter-tag"><span class="swatch" style="width:7px;height:7px;background:${escapeHtml(mem.color)};"></span>${escapeHtml(mem.name)}${mem.level === 'preferred' ? ' ★' : ''}</span>`
          )
          .join(' ');
        detailBox.innerHTML = `<div style="margin-bottom:5px;"><strong>${activeMonth.full} (${activeMonth.totalCount}/${n} คน):</strong></div><div class="voter-dots">${chips}</div>`;
      }
    }

    if (summaryRow) {
      const topS = hm.topSeason;
      const topD = hm.topDuration;
      summaryRow.innerHTML = `
        <div class="mini-summary-box">
          <div class="mini-summary-label">ฤดูกาลยอดนิยม</div>
          <div class="mini-summary-val">${topS ? escapeHtml(topS.label) : 'ยังไม่ระบุ'}</div>
          <div class="mini-summary-sub tabular">${topS ? `${topS.count}/${n} คน (${topS.months})` : ''}</div>
        </div>
        <div class="mini-summary-box">
          <div class="mini-summary-label">จำนวนวันที่กลุ่มเห็นตรงกัน</div>
          <div class="mini-summary-val">${topD ? escapeHtml(topD.label) : 'ยังไม่ระบุ'}</div>
          <div class="mini-summary-sub tabular">${topD ? `${topD.count}/${n} คน · ${escapeHtml(topD.sub)}` : ''}</div>
        </div>
      `;
    }
  }

  function renderBudgetSection() {
    const kpiRow = $('budget-kpi-row');
    const ticksEl = $('budget-axis-ticks');
    const barsEl = $('budget-bars-area');
    const adviceEl = $('budget-advice');
    if (!kpiRow || !barsEl) return;

    const b = currentAnalysis.budget;
    const { formatTHB, formatShortTHB } = TF.Data;

    if (b.count === 0) {
      kpiRow.innerHTML = '';
      ticksEl.innerHTML = '';
      barsEl.innerHTML = '<div class="empty-state">ยังไม่มีข้อมูลงบประมาณสมาชิก</div>';
      adviceEl.textContent = 'เมื่อมีสมาชิกกรอกงบ ระบบจะคำนวณช่วงงบทับซ้อนและจับคู่ประเทศให้โดยอัตโนมัติ';
      return;
    }

    const overlapCardClass = b.fullOverlap.exists ? 'highlight' : 'warn';
    const overlapTitle = b.fullOverlap.exists ? 'ช่วงงบทับซ้อนทุกคน' : `ช่วงงบที่ตรงกันมากสุด (${b.bestBand.count}/${b.count})`;
    const overlapVal = b.fullOverlap.exists
      ? `${formatShortTHB(b.fullOverlap.low)} – ${formatShortTHB(b.fullOverlap.high)}`
      : `${formatShortTHB(b.bestBand.low)} – ${formatShortTHB(b.bestBand.high)}`;

    kpiRow.innerHTML = `
      <div class="kpi-box ${overlapCardClass}">
        <div class="kpi-label">${overlapTitle}</div>
        <div class="kpi-value">${overlapVal}</div>
        <div class="kpi-note">${b.fullOverlap.exists ? '100% ของกลุ่มไปได้สบาย' : `ครอบคลุม ${b.bestBand.pct}% ของกลุ่ม`}</div>
      </div>
      <div class="kpi-box">
        <div class="kpi-label">เพดานปลอดภัยสูงสุด</div>
        <div class="kpi-value">${formatTHB(b.safeCeiling)}</div>
        <div class="kpi-note">งบสูงสุดที่ทุกคนไหว (${escapeHtml(b.whoSetsCeiling.slice(0, 2).join(', '))})</div>
      </div>
      <div class="kpi-box">
        <div class="kpi-label">ค่ากลางกลุ่ม (Median)</div>
        <div class="kpi-value">${formatShortTHB(b.medianMin)} – ${formatShortTHB(b.medianMax)}</div>
        <div class="kpi-note">ค่าเฉลี่ยช่วง ${formatShortTHB(b.avgMin)}–${formatShortTHB(b.avgMax)}</div>
      </div>
    `;

    // Ticks across [scaleMin, scaleMax]
    const span = Math.max(10000, b.scaleMax - b.scaleMin);
    const tickCount = 5;
    const ticks = [];
    for (let i = 0; i < tickCount; i++) {
      const val = b.scaleMin + (span * i) / (tickCount - 1);
      ticks.push(`<span>${formatShortTHB(val)}</span>`);
    }
    ticksEl.innerHTML = ticks.join('');

    // Overlap vertical band coordinates relative to bars track (78px left offset)
    const bandLow = b.fullOverlap.exists ? b.fullOverlap.low : b.bestBand.low;
    const bandHigh = b.fullOverlap.exists ? b.fullOverlap.high : b.bestBand.high;
    const leftPct = Math.max(0, Math.min(100, ((bandLow - b.scaleMin) / span) * 100));
    const rightPct = Math.max(leftPct + 1.5, Math.min(100, ((bandHigh - b.scaleMin) / span) * 100));

    const rowsHtml = b.entries
      .map((e) => {
        const l = Math.max(0, Math.min(98, ((e.min - b.scaleMin) / span) * 100));
        const w = Math.max(6, Math.min(100 - l, ((e.max - e.min) / span) * 100));
        return `<div class="budget-row">
          <div class="budget-row-name" title="${escapeHtml(e.name)}">${escapeHtml(e.name)}</div>
          <div class="budget-track">
            <div class="budget-pill" style="left:${l}%; width:${w}%; background:${escapeHtml(e.color)};" title="${escapeHtml(e.name)}: ${formatTHB(e.min)} – ${formatTHB(e.max)}">
              ${formatShortTHB(e.min)}–${formatShortTHB(e.max)}
            </div>
          </div>
        </div>`;
      })
      .join('');

    barsEl.innerHTML = `
      <div class="budget-overlap-band" style="left: calc(78px + (100% - 78px) * ${leftPct / 100}); width: calc((100% - 78px) * ${(rightPct - leftPct) / 100});"></div>
      ${rowsHtml}
    `;

    // Actionable THB advice
    const matchingCountries = currentAnalysis.destinations.topMatches
      .filter((d) => d.budgetStatus === 'in-budget')
      .slice(0, 3)
      .map((d) => `${d.flag} ${d.nameTh}`);

    if (b.fullOverlap.exists) {
      adviceEl.innerHTML = `<strong>สรุปงบกลุ่มลงตัว!</strong> ทุกคนมีช่วงงบทับซ้อนกันที่ <strong>${formatTHB(b.fullOverlap.low)} – ${formatTHB(b.fullOverlap.high)}</strong>${
        matchingCountries.length ? ` · ปลายทางที่ลงตัวในงบนี้ เช่น <strong>${matchingCountries.join(', ')}</strong>` : ''
      }`;
    } else {
      adviceEl.innerHTML = `<strong>งบมีความต่างเล็กน้อย:</strong> เพดานปลอดภัยที่ทุกคนไหวคือ <strong>${formatTHB(b.safeCeiling)}</strong> (ตั้งโดย ${escapeHtml(b.whoSetsCeiling.join(', '))}) ขณะที่คนส่วนใหญ่ (${b.bestBand.count}/${b.count} คน) อยู่ในช่วง <strong>${formatTHB(b.bestBand.low)} – ${formatTHB(b.bestBand.high)}</strong>`;
    }
  }

  // ==========================================================================
  // RENDERING — DESTINATIONS SMART MATCH & VOTE LEADERBOARD
  // ==========================================================================
  function renderDestinationsSection() {
    document.querySelectorAll('[data-dest-tab]').forEach((btn) => {
      const active = btn.dataset.destTab === state.destTab;
      btn.classList.toggle('active', active);
    });
    $('dest-panel-recommended').classList.toggle('hidden', state.destTab !== 'recommended');
    $('dest-panel-voted').classList.toggle('hidden', state.destTab !== 'voted');

    const matchGrid = $('smart-match-grid');
    const voteList = $('vote-board-list');
    const { formatShortTHB } = TF.Data;
    const { topMatches, votedList } = currentAnalysis.destinations;

    if (matchGrid) {
      if (state.responses.length === 0) {
        matchGrid.innerHTML = '<div class="empty-state" style="grid-column:1/-1;">เพิ่มข้อมูลสมาชิกอย่างน้อย 1 คน เพื่อคำนวณปลายทางที่แมตช์กับกลุ่ม</div>';
      } else {
        matchGrid.innerHTML = topMatches
          .map((d, idx) => {
            const reasonsHtml = d.reasons
              .map((rs) => `<span class="reason-chip ${escapeHtml(rs.type)}">${escapeHtml(rs.text)}</span>`)
              .join('');
            return `<article class="match-card ${idx === 0 ? 'rank-1' : ''}">
              <div class="match-card-head">
                <div class="match-country">
                  <span class="match-flag">${d.flag}</span>
                  <div>
                    <div class="match-name">${idx === 0 ? '🏆 ' : ''}${escapeHtml(d.nameTh)}</div>
                    <div class="match-en">${escapeHtml(d.nameEn)}</div>
                  </div>
                </div>
                <span class="match-score-pill" title="คะแนนความเข้ากันรวม">Match ${d.matchScore}%</span>
              </div>
              <p class="match-vibe">${escapeHtml(d.vibeTh)}</p>
              <div class="reason-chips">${reasonsHtml}</div>
              <div class="match-meta-row">
                <span>งบเฉลี่ย <strong>${formatShortTHB(d.budgetMin)}–${formatShortTHB(d.budgetMax)}</strong></span>
                <span>สไตล์ ${d.styleScore}% · เวลา ${d.seasonScore}%</span>
              </div>
            </article>`;
          })
          .join('');
      }
    }

    if (voteList) {
      if (votedList.length === 0) {
        voteList.innerHTML = '<div class="empty-state" style="grid-column:1/-1;">ยังไม่มีการโหวตประเทศในกลุ่ม</div>';
      } else {
        voteList.innerHTML = votedList
          .map((item, idx) => {
            const voterTags = item.voters
              .map(
                (v) => `<span class="voter-tag"><span class="swatch" style="width:7px;height:7px;background:${escapeHtml(v.color)};"></span>${escapeHtml(v.name)}${v.isTop ? ' ★' : ''}</span>`
              )
              .join('');
            const budgetInfo = item.budgetMin
              ? ` · งบ ~${formatShortTHB(item.budgetMin)}–${formatShortTHB(item.budgetMax)}`
              : ' · เพิ่มเอง';
            return `<div class="vote-row-card">
              <div style="min-width:0;">
                <div style="font-weight:700; font-size:15px;">
                  #${idx + 1} ${item.flag} ${escapeHtml(item.nameTh)}
                  ${item.topPickVotes > 0 ? `<span class="reason-chip gem" style="margin-left:6px;">★ Top Pick ${item.topPickVotes}</span>` : ''}
                </div>
                <div style="font-size:12px; color:var(--ink-muted); margin-top:2px;">${escapeHtml(item.vibeTh)}${budgetInfo}</div>
                <div class="voter-dots">${voterTags}</div>
              </div>
              <div style="text-align:right; flex-shrink:0;">
                <div class="tabular" style="font-size:18px; font-weight:700; color:var(--accent-teal);">${item.votes}/${state.responses.length}</div>
                <div class="tabular" style="font-size:11.5px; color:var(--ink-muted);">${item.votePct}%</div>
              </div>
            </div>`;
          })
          .join('');
      }
    }
  }

  // ==========================================================================
  // RENDERING — INTERACTIVE SURVEY FORM & LIVE MINI-RADAR
  // ==========================================================================
  function renderSurveyControls() {
    const { AXES, SCALE_LABELS, STYLE_PRESETS, TRAITS, MONTHS, SEASONS, DURATIONS, BUDGET_PRESETS, PARTICIPANT_COLORS, REGIONS } = TF.Data;
    const d = state.draft;

    // Name & Notes
    const nameInput = $('input-name');
    if (nameInput && nameInput.value !== d.name) nameInput.value = d.name;
    const notesInput = $('survey-notes');
    if (notesInput && notesInput.value !== d.notes) notesInput.value = d.notes;

    // Editing indicator
    const editInd = $('editing-indicator');
    const editName = $('editing-name-label');
    const heading = $('survey-form-heading');
    const saveBtn = $('btn-save-response');
    if (state.editingId) {
      editInd.classList.remove('hidden');
      editName.textContent = d.name || 'สมาชิก';
      heading.textContent = `แก้ไขแบบสอบถามของ ${d.name || 'สมาชิก'}`;
      saveBtn.textContent = 'อัปเดตข้อมูล';
    } else {
      editInd.classList.add('hidden');
      heading.textContent = 'กรอกแบบสอบถามสไตล์การเที่ยวของคุณ';
      saveBtn.textContent = 'บันทึกเข้ากลุ่ม';
    }

    // Color picker
    const colorWrap = $('color-picker');
    colorWrap.innerHTML = PARTICIPANT_COLORS.map(
      (hex) => `<button type="button" class="color-swatch-btn ${d.color === hex ? 'active' : ''}" data-color="${hex}" style="background:${hex};" aria-label="สี ${hex}"></button>`
    ).join('');
    colorWrap.querySelectorAll('.color-swatch-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.draft.color = btn.dataset.color;
        renderSurveyControls();
      });
    });

    // Traits (Pace, Transport, Stay)
    function renderTraitGroup(elId, field, options) {
      const el = $(elId);
      el.innerHTML = options
        .map(
          (opt) => `<button type="button" class="choice-card ${d[field] === opt.value ? 'active' : ''}" data-val="${opt.value}">
            <div class="choice-card-title">${escapeHtml(opt.label)}</div>
            <div class="choice-card-sub">${escapeHtml(opt.sub)}</div>
          </button>`
        )
        .join('');
      el.querySelectorAll('.choice-card').forEach((btn) => {
        btn.addEventListener('click', () => {
          state.draft[field] = btn.dataset.val;
          renderTraitGroup(elId, field, options);
        });
      });
    }

    renderTraitGroup('trait-pace-picker', 'pace', TRAITS.pace);
    renderTraitGroup('trait-transport-picker', 'transport', TRAITS.transport);
    renderTraitGroup('trait-stay-picker', 'stay', TRAITS.stay);

    // Style Presets
    const presetBar = $('style-presets-bar');
    presetBar.innerHTML =
      '<span class="field-hint">ตั้งต้นด่วน:</span>' +
      STYLE_PRESETS.map((p) => `<button type="button" class="preset-btn" data-preset="${p.id}">${escapeHtml(p.label)}</button>`).join('');
    presetBar.querySelectorAll('.preset-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const preset = STYLE_PRESETS.find((p) => p.id === btn.dataset.preset);
        if (!preset) return;
        state.draft.scores = Object.assign({}, preset.scores);
        renderAxisRatings();
        updateMiniPreview();
      });
    });

    renderAxisRatings();

    // Regions filter pills
    const regPills = $('region-pills');
    regPills.innerHTML = REGIONS.map(
      (reg) => `<button type="button" class="region-pill ${state.destRegion === reg.id ? 'active' : ''}" data-region="${reg.id}">${escapeHtml(reg.label)}</button>`
    ).join('');
    regPills.querySelectorAll('.region-pill').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.destRegion = btn.dataset.region;
        renderDestinationPicker();
        regPills.querySelectorAll('.region-pill').forEach((b) => b.classList.toggle('active', b.dataset.region === state.destRegion));
      });
    });

    renderDestinationPicker();

    // 12-Month Picker (3-state: unselected -> available -> preferred)
    const monthGrid = $('month-picker-grid');
    monthGrid.innerHTML = MONTHS.map((m) => {
      const isPref = d.preferredMonths.includes(m.num);
      const isAvail = d.months.includes(m.num);
      const cls = isPref ? 'state-preferred' : isAvail ? 'state-available' : '';
      const sub = isPref ? 'สะดวกมาก ★' : isAvail ? 'สะดวก ✓' : 'ว่างไหม?';
      return `<button type="button" class="month-pick-btn ${cls}" data-m="${m.num}">
        <span class="month-pick-label">${m.short}</span>
        <span class="month-pick-state">${sub}</span>
      </button>`;
    }).join('');
    monthGrid.querySelectorAll('.month-pick-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const mNum = Number(btn.dataset.m);
        const isPref = d.preferredMonths.includes(mNum);
        const isAvail = d.months.includes(mNum);
        if (!isAvail) {
          d.months.push(mNum);
        } else if (!isPref) {
          d.preferredMonths.push(mNum);
        } else {
          d.months = d.months.filter((x) => x !== mNum);
          d.preferredMonths = d.preferredMonths.filter((x) => x !== mNum);
        }
        d.months.sort((a, b) => a - b);
        d.preferredMonths.sort((a, b) => a - b);
        renderSurveyControls();
      });
    });

    // Season Multi-Picker
    const seasonEl = $('season-picker');
    seasonEl.innerHTML = SEASONS.map(
      (s) => `<button type="button" class="choice-card ${d.seasons.includes(s.value) ? 'active' : ''}" data-season="${s.value}">
        <div class="choice-card-title">${escapeHtml(s.label)}</div>
        <div class="choice-card-sub">${escapeHtml(s.months)}</div>
      </button>`
    ).join('');
    seasonEl.querySelectorAll('.choice-card').forEach((btn) => {
      btn.addEventListener('click', () => {
        const val = btn.dataset.season;
        if (d.seasons.includes(val)) {
          d.seasons = d.seasons.filter((x) => x !== val);
        } else {
          d.seasons.push(val);
        }
        btn.classList.toggle('active', d.seasons.includes(val));
      });
    });

    // Duration Single-Picker
    const durEl = $('duration-picker');
    durEl.innerHTML = DURATIONS.map(
      (dur) => `<button type="button" class="choice-card ${d.duration === dur.value ? 'active' : ''}" data-dur="${dur.value}">
        <div class="choice-card-title">${escapeHtml(dur.label)}</div>
        <div class="choice-card-sub">${escapeHtml(dur.sub)}</div>
      </button>`
    ).join('');
    durEl.querySelectorAll('.choice-card').forEach((btn) => {
      btn.addEventListener('click', () => {
        d.duration = btn.dataset.dur;
        durEl.querySelectorAll('.choice-card').forEach((b) => b.classList.toggle('active', b.dataset.dur === d.duration));
      });
    });

    // Budget Presets & Sliders
    const bPresetBar = $('budget-presets-bar');
    bPresetBar.innerHTML =
      '<span class="field-hint">เลือกช่วงงบด่วน:</span>' +
      BUDGET_PRESETS.map(
        (bp) => `<button type="button" class="preset-btn" data-bmin="${bp.min}" data-bmax="${bp.max}">${escapeHtml(bp.label)} (${TF.Data.formatShortTHB(bp.min)}–${TF.Data.formatShortTHB(bp.max)})</button>`
      ).join('');
    bPresetBar.querySelectorAll('.preset-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        d.budgetMin = Number(btn.dataset.bmin);
        d.budgetMax = Number(btn.dataset.bmax);
        syncBudgetSlidersUI();
        updateMiniPreview();
      });
    });

    syncBudgetSlidersUI();
    updateMiniPreview();
  }

  function renderAxisRatings() {
    const { AXES, SCALE_LABELS } = TF.Data;
    const container = $('axis-rating-list');
    const d = state.draft;

    container.innerHTML = AXES.map((ax) => {
      const val = Number(d.scores[ax.key]) || 3;
      const pills = [1, 2, 3, 4, 5]
        .map((n) => `<button type="button" class="score-pill ${val === n ? 'active' : ''}" data-axis="${ax.key}" data-score="${n}" aria-label="${escapeHtml(ax.label)} ${n} คะแนน">${n}</button>`)
        .join('');
      return `<div class="axis-rating-item">
        <div class="axis-rating-top">
          <span class="axis-rating-label">${escapeHtml(ax.label)}</span>
          <span class="axis-rating-status" id="axis-status-${ax.key}">${val}/5 · ${SCALE_LABELS[val]}</span>
        </div>
        <div class="axis-rating-desc">${escapeHtml(ax.desc)}</div>
        <div class="score-pills">${pills}</div>
      </div>`;
    }).join('');

    container.querySelectorAll('.score-pill').forEach((btn) => {
      btn.addEventListener('click', () => {
        const key = btn.dataset.axis;
        const score = Number(btn.dataset.score);
        state.draft.scores[key] = score;
        const row = btn.closest('.axis-rating-item');
        row.querySelectorAll('.score-pill').forEach((p) => p.classList.toggle('active', Number(p.dataset.score) === score));
        const stEl = $('axis-status-' + key);
        if (stEl) stEl.textContent = `${score}/5 · ${SCALE_LABELS[score]}`;
        updateMiniPreview();
      });
    });
  }

  function renderDestinationPicker() {
    const { DESTINATIONS, DEST_BY_ID, formatShortTHB } = TF.Data;
    const d = state.draft;

    // 1. Selected tray with Top 3 Star toggle
    const tray = $('selected-dest-tray');
    const selectedEntries = [
      ...d.countries.map((id) => {
        const meta = DEST_BY_ID[id];
        return meta ? { key: id, label: `${meta.flag} ${meta.nameTh}`, isCustom: false } : null;
      }).filter(Boolean),
      ...d.customCountries.map((name) => ({
        key: 'custom:' + name.toLowerCase(),
        rawName: name,
        label: `📍 ${name}`,
        isCustom: true
      }))
    ];

    if (selectedEntries.length === 0) {
      tray.innerHTML = '<span class="field-hint">ยังไม่ได้เลือกประเทศ — คลิกเลือกด้านล่างได้เลย (เลือกได้หลายประเทศ)</span>';
    } else {
      tray.innerHTML = selectedEntries
        .map((item) => {
          const isTop = d.topPicks.includes(item.key);
          return `<span class="selected-chip ${isTop ? 'is-top' : ''}">
            <button type="button" class="chip-star-btn ${isTop ? 'active' : ''}" data-star="${escapeHtml(item.key)}" title="ติดดาวประเทศอันดับต้นๆ (สูงสุด 3)">${isTop ? '★' : '☆'}</button>
            <span>${escapeHtml(item.label)}</span>
            <button type="button" class="chip-remove-btn" data-remove="${escapeHtml(item.key)}" data-custom="${item.isCustom ? escapeHtml(item.rawName) : ''}" aria-label="นำออก">✕</button>
          </span>`;
        })
        .join('');

      tray.querySelectorAll('.chip-star-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          const key = btn.dataset.star;
          if (d.topPicks.includes(key)) {
            d.topPicks = d.topPicks.filter((x) => x !== key);
          } else {
            if (d.topPicks.length >= 3) {
              showToast('ติดดาว Top Pick ได้สูงสุด 3 ประเทศ', '');
              return;
            }
            d.topPicks.push(key);
          }
          renderDestinationPicker();
        });
      });

      tray.querySelectorAll('.chip-remove-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          const key = btn.dataset.remove;
          const rawCustom = btn.dataset.custom;
          if (rawCustom) {
            d.customCountries = d.customCountries.filter((c) => c !== rawCustom);
          } else {
            d.countries = d.countries.filter((id) => id !== key);
          }
          d.topPicks = d.topPicks.filter((x) => x !== key);
          renderDestinationPicker();
          updateMiniPreview();
        });
      });
    }

    // 2. Filtered catalog grid
    const query = state.destSearch.trim().toLowerCase();
    const filtered = DESTINATIONS.filter((dest) => {
      if (state.destRegion !== 'all' && dest.region !== state.destRegion) return false;
      if (!query) return true;
      return (
        dest.nameTh.toLowerCase().includes(query) ||
        dest.nameEn.toLowerCase().includes(query) ||
        dest.vibeTh.toLowerCase().includes(query)
      );
    });

    const grid = $('dest-picker-grid');
    if (filtered.length === 0) {
      grid.innerHTML = '<div class="empty-state" style="grid-column:1/-1;">ไม่พบประเทศที่ค้นหา — พิมพ์เพิ่มประเทศเองด้านล่างได้เลย!</div>';
      return;
    }

    grid.innerHTML = filtered
      .map((dest) => {
        const isSel = d.countries.includes(dest.id);
        return `<button type="button" class="dest-option ${isSel ? 'selected' : ''}" data-dest-id="${dest.id}">
          <div class="dest-option-top">
            <span class="dest-option-name">${dest.flag} ${escapeHtml(dest.nameTh)}</span>
            <span class="dest-option-budget">${formatShortTHB(dest.budgetMin)}–${formatShortTHB(dest.budgetMax)}</span>
          </div>
          <div class="dest-option-vibe">${escapeHtml(dest.vibeTh)}</div>
        </button>`;
      })
      .join('');

    grid.querySelectorAll('.dest-option').forEach((btn) => {
      btn.addEventListener('click', () => {
        const cid = btn.dataset.destId;
        if (d.countries.includes(cid)) {
          d.countries = d.countries.filter((x) => x !== cid);
          d.topPicks = d.topPicks.filter((x) => x !== cid);
        } else {
          d.countries.push(cid);
        }
        renderDestinationPicker();
        updateMiniPreview();
      });
    });
  }

  function syncBudgetSlidersUI() {
    const d = state.draft;
    const minSlider = $('budget-min-slider');
    const maxSlider = $('budget-max-slider');
    const minDisp = $('budget-min-display');
    const maxDisp = $('budget-max-display');
    if (minSlider) minSlider.value = String(d.budgetMin);
    if (maxSlider) maxSlider.value = String(d.budgetMax);
    if (minDisp) minDisp.textContent = TF.Data.formatTHB(d.budgetMin);
    if (maxDisp) maxDisp.textContent = TF.Data.formatTHB(d.budgetMax);
  }

  function updateMiniPreview() {
    const d = state.draft;
    const canvas = $('mini-radar-canvas');
    TF.Radar.drawMiniRadar(canvas, d.scores, d.color);

    const nameEl = $('mini-preview-name');
    if (nameEl) {
      nameEl.textContent = d.name.trim()
        ? `สไตล์การเที่ยวของ ${d.name.trim()}`
        : 'ปรับคะแนน 8 แกนแล้วดูรูปทรงสดๆ';
    }
    const bEl = $('mini-preview-budget');
    if (bEl) bEl.textContent = `${TF.Data.formatTHB(d.budgetMin)} – ${TF.Data.formatTHB(d.budgetMax)}`;
    const cEl = $('mini-preview-countries');
    if (cEl) cEl.textContent = `${d.countries.length + d.customCountries.length} ประเทศ`;
    const mEl = $('mini-preview-months');
    if (mEl) mEl.textContent = `${d.months.length} เดือน`;
  }

  function startEditingMember(member) {
    state.editingId = member.id;
    state.draft = {
      id: member.id,
      name: member.name,
      color: member.color,
      scores: Object.assign({}, member.scores),
      pace: member.pace,
      transport: member.transport,
      stay: member.stay,
      countries: [...(member.countries || [])],
      topPicks: [...(member.topPicks || [])],
      customCountries: [...(member.customCountries || [])],
      months: [...(member.months || [])],
      preferredMonths: [...(member.preferredMonths || [])],
      seasons: [...(member.seasons || [])],
      duration: member.duration || '7-9',
      budgetMin: member.budgetMin,
      budgetMax: member.budgetMax,
      notes: member.notes || ''
    };
    renderSurveyControls();
    $('survey').scrollIntoView({ behavior: 'smooth', block: 'start' });
    $('input-name').focus();
  }

  function resetForm() {
    state.editingId = null;
    state.draft = createEmptyDraft(state.responses.length);
    renderSurveyControls();
  }

  async function submitSurvey(openModalAfter) {
    const name = ($('input-name').value || '').trim();
    if (!name) {
      showToast('กรุณากรอกชื่อเล่นของคุณก่อนบันทึก', 'error');
      $('input-name').focus();
      return;
    }

    state.draft.name = name;
    state.draft.notes = ($('survey-notes').value || '').trim();

    const record = TF.Sync.normalizeResponse({
      ...state.draft,
      id: state.editingId || TF.Sync.generateId(),
      updatedAt: new Date().toISOString()
    });

    const existingIdx = state.responses.findIndex((r) => r.id === record.id);
    if (existingIdx !== -1) {
      state.responses[existingIdx] = record;
    } else {
      state.responses.push(record);
    }

    state.isSampleMode = false;
    state.editingId = null;
    state.draft = createEmptyDraft(state.responses.length);
    saveState();
    renderAll();
    renderSurveyControls();

    showToast(
      existingIdx !== -1 ? `อัปเดตข้อมูลของ ${record.name} เรียบร้อยแล้ว` : `บันทึกข้อมูลของ ${record.name} เข้ากลุ่มแล้ว!`,
      'success'
    );

    // Optional real-time Google Sheets auto-sync
    if (state.sheets.connected && state.sheets.url && state.sheets.autoSync) {
      try {
        const res = await TF.Sync.pushResponseToSheets(state.sheets.url, state.sheets.tripId, state.tripTitle, record);
        if (res && Array.isArray(res.responses)) {
          state.responses = res.responses.map((r, i) => TF.Sync.normalizeResponse(r, i));
          state.sheets.lastSyncedAt = new Date().toLocaleTimeString('th-TH');
          saveState();
          renderAll();
          showToast('ซิงก์ข้อมูลขึ้น Google Sheets เรียบร้อยแล้ว', 'success');
        }
      } catch (err) {
        showToast('บันทึกในเครื่องแล้ว แต่ซิงก์ Google Sheets ไม่สำเร็จ: ' + err.message, 'error');
      }
    }

    if (openModalAfter) {
      openShareModal(record);
    } else {
      $('overview').scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

  // ==========================================================================
  // RENDERING — COLLABORATION, SHARE, EXPORT & GOOGLE SHEETS HUB
  // ==========================================================================
  function renderCollabSection() {
    document.querySelectorAll('.collab-tab').forEach((btn) => {
      const active = btn.dataset.collabTab === state.collabTab;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-selected', String(active));
    });

    $('collab-panel-share').classList.toggle('hidden', state.collabTab !== 'share');
    $('collab-panel-files').classList.toggle('hidden', state.collabTab !== 'files');
    $('collab-panel-sheets').classList.toggle('hidden', state.collabTab !== 'sheets');

    // Member selector for TF1 code generation
    const select = $('share-member-select');
    const codeOut = $('share-code-output');
    if (select && codeOut) {
      const prevVal = select.value;
      if (state.responses.length === 0) {
        select.innerHTML = '<option value="">— ยังไม่มีสมาชิก —</option>';
        codeOut.textContent = 'ยังไม่มีข้อมูลสมาชิกให้สร้างโค้ด';
      } else {
        select.innerHTML = state.responses
          .map((r) => `<option value="${escapeHtml(r.id)}">${escapeHtml(r.name)}</option>`)
          .join('');
        if (state.responses.some((r) => r.id === prevVal)) {
          select.value = prevVal;
        } else {
          select.value = state.responses[state.responses.length - 1].id;
        }
        const selectedMember = state.responses.find((r) => r.id === select.value);
        codeOut.textContent = selectedMember ? TF.Sync.encodeResponseCode(selectedMember) : '';
      }
    }

    // Google Sheets inputs & Code.gs viewer
    const urlInput = $('sheets-url-input');
    const tripInput = $('sheets-trip-id-input');
    const autoChk = $('sheets-autosync-toggle');
    if (urlInput && document.activeElement !== urlInput) urlInput.value = state.sheets.url || '';
    if (tripInput && document.activeElement !== tripInput) tripInput.value = state.sheets.tripId || 'default';
    if (autoChk) autoChk.checked = Boolean(state.sheets.autoSync);

    const statusBanner = $('sheets-status-banner');
    if (statusBanner) {
      if (state.sheets.connected && state.sheets.url) {
        statusBanner.className = 'status-banner ok';
        statusBanner.textContent = `เชื่อมต่อ Google Sheets แล้ว (ห้อง: ${state.sheets.tripId || 'default'})${
          state.sheets.lastSyncedAt ? ' · ซิงก์ล่าสุด ' + state.sheets.lastSyncedAt : ''
        }`;
      } else {
        statusBanner.classList.add('hidden');
      }
    }

    const codePre = $('apps-script-code-view');
    if (codePre && !codePre.textContent) {
      codePre.textContent = TF.Sync.APPS_SCRIPT_CODE;
    }
  }

  // ---------- Modals ----------
  function openShareModal(response) {
    state.lastSharedResponse = response;
    const code = TF.Sync.encodeResponseCode(response);
    $('share-modal-title').textContent = `แชร์ข้อมูลของ "${response.name}"`;
    $('modal-share-code').textContent = code;
    $('share-modal').classList.remove('hidden');
  }

  function closeShareModal() {
    $('share-modal').classList.add('hidden');
  }

  function openIncomingModal(incoming) {
    state.pendingIncoming = incoming;
    const body = $('incoming-modal-body');
    const title = $('incoming-modal-title');
    if (incoming.type === 'single') {
      const r = incoming.response;
      title.textContent = `พบคำตอบของ "${r.name}" จากลิงก์แชร์`;
      body.innerHTML = `สมาชิก <strong>${escapeHtml(r.name)}</strong> (งบ ${TF.Data.formatTHB(r.budgetMin)}–${TF.Data.formatTHB(r.budgetMax)}, เลือก ${(r.countries || []).length + (r.customCountries || []).length} ประเทศ) ถูกส่งเข้ามาในลิงก์นี้ คุณต้องการนำเข้าแบบใด?`;
    } else {
      title.textContent = `พบข้อมูลกลุ่ม "${incoming.title || 'TripFuture'}" (${incoming.responses.length} คน)`;
      const names = incoming.responses.map((r) => escapeHtml(r.name)).join(', ');
      body.innerHTML = `ลิงก์นี้มีข้อมูลสมาชิก <strong>${incoming.responses.length} คน</strong> (${names}) คุณต้องการรวมเข้ากับกลุ่มปัจจุบัน หรือเปิดแทนที่ทั้งหมด?`;
    }
    $('incoming-modal').classList.remove('hidden');
  }

  function closeIncomingModal() {
    $('incoming-modal').classList.add('hidden');
    state.pendingIncoming = null;
    if (window.location.hash) {
      history.replaceState(null, '', window.location.pathname + window.location.search);
    }
  }

  // ==========================================================================
  // MASTER RENDER & EVENT BINDING
  // ==========================================================================
  function renderAll() {
    currentAnalysis = TF.Analytics.analyzeGroup(state.responses);
    renderTopbarAndBanner();
    renderRadarSection();
    renderHeatmapSection();
    renderBudgetSection();
    renderDestinationsSection();
    renderCollabSection();
  }

  function bindGlobalEvents() {
    // Editable Trip Title
    $('trip-title-input').addEventListener('input', (e) => {
      state.tripTitle = e.target.value.trim() || 'ทริปแก๊งเพื่อน';
      saveState();
    });

    // Sample banner buttons
    $('btn-start-fresh').addEventListener('click', () => {
      state.tripTitle = 'ทริปแก๊งเพื่อนของเรา';
      state.responses = [];
      state.isSampleMode = false;
      state.compareIds = [];
      state.selectedHeatmapMonth = null;
      saveState();
      renderAll();
      showToast('เริ่มทริปใหม่เรียบร้อย! กรอกข้อมูลคนแรกได้เลย', 'success');
      $('survey').scrollIntoView({ behavior: 'smooth' });
    });

    $('btn-dismiss-sample-banner').addEventListener('click', () => {
      state.sampleBannerDismissed = true;
      renderTopbarAndBanner();
    });

    $('btn-load-sample').addEventListener('click', () => loadSampleGroup(false));

    $('btn-clear-all').addEventListener('click', () => {
      if (state.responses.length === 0) return;
      if (!confirm('ล้างข้อมูลสมาชิกทั้งหมดในหน้านี้ใช่หรือไม่?')) return;
      state.responses = [];
      state.isSampleMode = false;
      state.compareIds = [];
      state.selectedHeatmapMonth = null;
      saveState();
      renderAll();
      showToast('ล้างข้อมูลทั้งหมดแล้ว', '');
    });

    // Hero quick buttons
    $('btn-hero-merge-chat').addEventListener('click', () => {
      state.collabTab = 'share';
      renderCollabSection();
      $('sync').scrollIntoView({ behavior: 'smooth' });
      setTimeout(() => $('chat-merge-input').focus(), 350);
    });

    $('btn-hero-copy-group').addEventListener('click', () => {
      if (state.responses.length === 0) {
        showToast('ยังไม่มีข้อมูลสมาชิกสำหรับแชร์ลิงก์กลุ่ม', 'error');
        return;
      }
      const url = TF.Sync.buildGroupShareUrl(state.tripTitle, state.responses);
      copyText(url, 'คัดลอกลิงก์สรุปทั้งกลุ่มแล้ว ส่งเข้าแชทได้เลย!');
    });

    // Radar mode tabs
    document.querySelectorAll('.mode-tab[data-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.radarMode = btn.dataset.mode;
        state.highlightedMemberId = null;
        state.lockedHighlightId = null;
        renderRadarSection();
      });
    });

    // Export PNG
    $('btn-export-png').addEventListener('click', () => {
      if (state.responses.length === 0) {
        showToast('ต้องมีข้อมูลอย่างน้อย 1 คนก่อนบันทึกรูปกราฟ PNG', 'error');
        return;
      }
      TF.Radar.exportRadarPNG({
        tripTitle: state.tripTitle,
        mode: state.radarMode,
        responses: state.responses,
        analysis: currentAnalysis,
        compareIds: state.compareIds,
        compareShowAvg: state.compareShowAvg
      });
      showToast('บันทึกรูปกราฟแปดเหลี่ยม PNG เรียบร้อยแล้ว!', 'success');
    });

    // Destination summary tabs
    document.querySelectorAll('[data-dest-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.destTab = btn.dataset.destTab;
        renderDestinationsSection();
      });
    });

    // Survey Form live inputs
    $('input-name').addEventListener('input', (e) => {
      state.draft.name = e.target.value;
      updateMiniPreview();
    });

    $('survey-notes').addEventListener('input', (e) => {
      state.draft.notes = e.target.value;
    });

    $('dest-search').addEventListener('input', (e) => {
      state.destSearch = e.target.value;
      renderDestinationPicker();
    });

    function addCustomCountry() {
      const inp = $('custom-country-input');
      const val = (inp.value || '').trim();
      if (!val) return;
      if (!state.draft.customCountries.some((c) => c.toLowerCase() === val.toLowerCase())) {
        state.draft.customCountries.push(val);
        showToast(`เพิ่ม "${val}" ในรายการประเทศของคุณแล้ว`, 'success');
      }
      inp.value = '';
      renderDestinationPicker();
      updateMiniPreview();
    }

    $('btn-add-custom-country').addEventListener('click', addCustomCountry);
    $('custom-country-input').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        addCustomCountry();
      }
    });

    // Budget sliders with clean min <= max sync
    $('budget-min-slider').addEventListener('input', (e) => {
      const v = Number(e.target.value);
      state.draft.budgetMin = v;
      if (state.draft.budgetMax < v) state.draft.budgetMax = v;
      syncBudgetSlidersUI();
      updateMiniPreview();
    });

    $('budget-max-slider').addEventListener('input', (e) => {
      const v = Number(e.target.value);
      state.draft.budgetMax = v;
      if (state.draft.budgetMin > v) state.draft.budgetMin = v;
      syncBudgetSlidersUI();
      updateMiniPreview();
    });

    $('survey-form').addEventListener('submit', (e) => {
      e.preventDefault();
      submitSurvey(false);
    });

    $('btn-save-and-share').addEventListener('click', () => submitSurvey(true));
    $('btn-reset-form').addEventListener('click', () => {
      resetForm();
      showToast('รีเซ็ตฟอร์มเรียบร้อย', '');
    });
    $('btn-cancel-edit').addEventListener('click', () => resetForm());

    // Collab tabs
    document.querySelectorAll('.collab-tab').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.collabTab = btn.dataset.collabTab;
        renderCollabSection();
      });
    });

    // Share tab actions
    $('share-member-select').addEventListener('change', (e) => {
      const member = state.responses.find((r) => r.id === e.target.value);
      $('share-code-output').textContent = member ? TF.Sync.encodeResponseCode(member) : '';
    });

    $('btn-copy-member-code').addEventListener('click', () => {
      const member = state.responses.find((r) => r.id === $('share-member-select').value);
      if (!member) return showToast('ยังไม่มีสมาชิกให้คัดลอก', 'error');
      copyText(TF.Sync.encodeResponseCode(member), `คัดลอกโค้ดของ ${member.name} แล้ว`);
    });

    $('btn-copy-member-link').addEventListener('click', () => {
      const member = state.responses.find((r) => r.id === $('share-member-select').value);
      if (!member) return showToast('ยังไม่มีสมาชิกให้คัดลอก', 'error');
      copyText(TF.Sync.buildResponseShareUrl(member), `คัดลอกลิงก์ส่วนตัวของ ${member.name} แล้ว`);
    });

    $('btn-copy-group-url').addEventListener('click', () => {
      if (state.responses.length === 0) return showToast('ยังไม่มีข้อมูลสมาชิก', 'error');
      copyText(TF.Sync.buildGroupShareUrl(state.tripTitle, state.responses), 'คัดลอกลิงก์สรุปทั้งกลุ่มแล้ว');
    });

    // Batch chat code extractor preview & merge
    $('chat-merge-input').addEventListener('input', (e) => {
      const prev = $('chat-merge-preview');
      const txt = e.target.value.trim();
      if (!txt) {
        prev.classList.add('hidden');
        return;
      }
      const res = TF.Sync.extractResponsesFromChatText(txt);
      if (res.responses.length > 0) {
        prev.className = 'status-banner ok';
        prev.textContent = `ตรวจพบ ${res.responses.length} คน: ${res.responses.map((r) => r.name).join(', ')}`;
      } else {
        prev.className = 'status-banner err';
        prev.textContent = 'ยังไม่พบโค้ด TF1:... หรือลิงก์ TripFuture ในข้อความนี้';
      }
    });

    $('btn-parse-merge-chat').addEventListener('click', () => {
      const txt = $('chat-merge-input').value.trim();
      if (!txt) return showToast('กรุณาวางข้อความแชทที่มีโค้ดเพื่อนก่อน', 'error');
      const res = TF.Sync.extractResponsesFromChatText(txt);
      if (res.responses.length === 0) {
        return showToast('ไม่พบโค้ด TF1:... หรือลิงก์ TripFuture ที่ถูกต้อง', 'error');
      }
      const replaceIfOnlySample = state.isSampleMode;
      mergeResponses(res.responses, replaceIfOnlySample, res.groupTitle || undefined);
      $('chat-merge-input').value = '';
      $('chat-merge-preview').classList.add('hidden');
      showToast(`นำเข้าและรวมข้อมูลสำเร็จ ${res.responses.length} คน!`, 'success');
      $('overview').scrollIntoView({ behavior: 'smooth' });
    });

    $('btn-clear-chat-box').addEventListener('click', () => {
      $('chat-merge-input').value = '';
      $('chat-merge-preview').classList.add('hidden');
    });

    // Files Tab (JSON & UTF-8 BOM CSV)
    $('btn-export-csv').addEventListener('click', () => {
      if (state.responses.length === 0) return showToast('ยังไม่มีข้อมูลให้ส่งออก CSV', 'error');
      TF.Sync.exportGroupCSV(state.responses);
      showToast('ดาวน์โหลดไฟล์ CSV (UTF-8 BOM เปิดภาษาไทยใน Excel ได้เลย)', 'success');
    });

    $('btn-export-json').addEventListener('click', () => {
      if (state.responses.length === 0) return showToast('ยังไม่มีข้อมูลให้ส่งออก JSON', 'error');
      TF.Sync.exportGroupJSON(state.tripTitle, state.responses);
      showToast('ดาวน์โหลดไฟล์ JSON สำรองข้อมูลแล้ว', 'success');
    });

    const fileInput = $('file-import-input');
    const dropZone = $('file-drop-zone');

    function handleImportedFile(file) {
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const text = String(reader.result || '');
          const modeEl = document.querySelector('input[name="import-mode"]:checked');
          const replaceAll = modeEl && modeEl.value === 'replace';
          let imported = [];
          let title = '';

          if (file.name.toLowerCase().endsWith('.csv') || (!text.trim().startsWith('{') && !text.trim().startsWith('['))) {
            imported = TF.Sync.parseGroupCSV(text);
          } else {
            const parsed = TF.Sync.parseGroupJSON(text);
            imported = parsed.responses;
            title = parsed.title;
          }

          mergeResponses(imported, replaceAll || state.isSampleMode, title || undefined);
          showToast(`นำเข้าข้อมูลจาก ${file.name} สำเร็จ (${imported.length} คน)`, 'success');
          $('overview').scrollIntoView({ behavior: 'smooth' });
        } catch (err) {
          showToast('นำเข้าไฟล์ไม่สำเร็จ: ' + err.message, 'error');
        }
      };
      reader.readAsText(file, 'UTF-8');
    }

    $('btn-trigger-file-import').addEventListener('click', () => fileInput.click());
    fileInput.addEventListener('change', (e) => {
      if (e.target.files && e.target.files[0]) {
        handleImportedFile(e.target.files[0]);
        e.target.value = '';
      }
    });

    dropZone.addEventListener('dragover', (e) => {
      e.preventDefault();
      dropZone.style.borderColor = 'var(--accent-teal)';
    });
    dropZone.addEventListener('dragleave', () => {
      dropZone.style.borderColor = '';
    });
    dropZone.addEventListener('drop', (e) => {
      e.preventDefault();
      dropZone.style.borderColor = '';
      if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0]) {
        handleImportedFile(e.dataTransfer.files[0]);
      }
    });

    // Google Sheets Real-Time Sync Tab
    $('sheets-autosync-toggle').addEventListener('change', (e) => {
      state.sheets.autoSync = e.target.checked;
      saveState();
    });

    $('btn-sheets-connect').addEventListener('click', async () => {
      const url = $('sheets-url-input').value.trim();
      const tripId = $('sheets-trip-id-input').value.trim() || 'default';
      try {
        showToast('กำลังทดสอบเชื่อมต่อ Google Sheets...', '');
        await TF.Sync.testSheetsConnection(url, tripId);
        state.sheets.url = url;
        state.sheets.tripId = tripId;
        state.sheets.connected = true;
        state.sheets.lastSyncedAt = new Date().toLocaleTimeString('th-TH');
        saveState();
        renderAll();
        showToast('เชื่อมต่อ Google Sheets สำเร็จ! พร้อมซิงก์แบบ Real-time', 'success');
      } catch (err) {
        showToast('เชื่อมต่อไม่สำเร็จ: ' + err.message, 'error');
      }
    });

    $('btn-sheets-pull').addEventListener('click', async () => {
      const url = $('sheets-url-input').value.trim() || state.sheets.url;
      const tripId = $('sheets-trip-id-input').value.trim() || state.sheets.tripId || 'default';
      try {
        const res = await TF.Sync.pullFromSheets(url, tripId);
        state.sheets.url = url;
        state.sheets.tripId = tripId;
        state.sheets.connected = true;
        state.sheets.lastSyncedAt = new Date().toLocaleTimeString('th-TH');
        if (res.responses.length > 0) {
          mergeResponses(res.responses, true, res.tripTitle || undefined);
          showToast(`ดึงข้อมูลล่าสุดจาก Google Sheets แล้ว (${res.responses.length} คน)`, 'success');
        } else {
          saveState();
          renderAll();
          showToast('เชื่อมต่อสำเร็จ แต่ยังไม่มีข้อมูลในห้องนี้บน Sheet', '');
        }
      } catch (err) {
        showToast('ดึงข้อมูลไม่สำเร็จ: ' + err.message, 'error');
      }
    });

    $('btn-sheets-push-all').addEventListener('click', async () => {
      const url = $('sheets-url-input').value.trim() || state.sheets.url;
      const tripId = $('sheets-trip-id-input').value.trim() || state.sheets.tripId || 'default';
      if (state.responses.length === 0) return showToast('ยังไม่มีข้อมูลสมาชิกให้ส่งขึ้น Sheet', 'error');
      try {
        const res = await TF.Sync.bulkPushToSheets(url, tripId, state.tripTitle, state.responses);
        state.sheets.url = url;
        state.sheets.tripId = tripId;
        state.sheets.connected = true;
        state.sheets.lastSyncedAt = new Date().toLocaleTimeString('th-TH');
        if (res && Array.isArray(res.responses)) {
          mergeResponses(res.responses, true, res.tripTitle || undefined);
        } else {
          saveState();
          renderAll();
        }
        showToast('ส่งข้อมูลสมาชิกทุกคนขึ้น Google Sheets เรียบร้อยแล้ว', 'success');
      } catch (err) {
        showToast('ส่งข้อมูลไม่สำเร็จ: ' + err.message, 'error');
      }
    });

    $('btn-copy-room-invite').addEventListener('click', () => {
      const url = $('sheets-url-input').value.trim() || state.sheets.url;
      const tripId = $('sheets-trip-id-input').value.trim() || state.sheets.tripId || 'default';
      if (!url) return showToast('กรุณากรอก Apps Script Web App URL ก่อน', 'error');
      const inviteUrl = TF.Sync.buildRoomInviteUrl(url, tripId);
      copyText(inviteUrl, 'คัดลอกลิงก์ชวนเพื่อนเข้าห้อง Sheets แล้ว!');
    });

    $('btn-sheets-disconnect').addEventListener('click', () => {
      state.sheets.url = '';
      state.sheets.connected = false;
      state.sheets.lastSyncedAt = '';
      saveState();
      renderAll();
      showToast('ยกเลิกการเชื่อมต่อ Google Sheets แล้ว', '');
    });

    $('btn-copy-code-gs').addEventListener('click', () => {
      copyText(TF.Sync.APPS_SCRIPT_CODE, 'คัดลอกโค้ด Code.gs เรียบร้อยแล้ว');
    });

    $('btn-download-code-gs').addEventListener('click', () => {
      TF.Sync.triggerFileDownload('Code.gs', TF.Sync.APPS_SCRIPT_CODE, 'text/plain;charset=utf-8');
      showToast('ดาวน์โหลดไฟล์ Code.gs แล้ว', 'success');
    });

    // Post-Submit Share Modal
    $('btn-close-share-modal').addEventListener('click', closeShareModal);
    $('btn-modal-done').addEventListener('click', () => {
      closeShareModal();
      $('overview').scrollIntoView({ behavior: 'smooth' });
    });
    $('share-modal').addEventListener('click', (e) => {
      if (e.target === $('share-modal')) closeShareModal();
    });

    $('btn-modal-copy-code').addEventListener('click', () => {
      if (!state.lastSharedResponse) return;
      copyText(TF.Sync.encodeResponseCode(state.lastSharedResponse), 'คัดลอกโค้ด TF1 เรียบร้อยแล้ว');
    });

    $('btn-modal-copy-link').addEventListener('click', () => {
      if (!state.lastSharedResponse) return;
      copyText(TF.Sync.buildResponseShareUrl(state.lastSharedResponse), 'คัดลอกลิงก์ส่วนตัวเรียบร้อยแล้ว');
    });

    $('btn-modal-copy-line').addEventListener('click', () => {
      if (!state.lastSharedResponse) return;
      const r = state.lastSharedResponse;
      const code = TF.Sync.encodeResponseCode(r);
      const msg = `✈️ TripFuture ของ ${r.name} (งบ ${TF.Data.formatShortTHB(r.budgetMin)}–${TF.Data.formatShortTHB(r.budgetMax)})\nก๊อปโค้ดนี้ไปรวมกราฟกลุ่มได้เลย:\n${code}`;
      copyText(msg, 'คัดลอกข้อความพร้อมส่ง LINE แล้ว!');
    });

    // Incoming Shared URL Modal
    $('btn-close-incoming-modal').addEventListener('click', closeIncomingModal);
    $('btn-incoming-cancel').addEventListener('click', closeIncomingModal);
    $('btn-incoming-merge').addEventListener('click', () => {
      if (!state.pendingIncoming) return;
      const inc = state.pendingIncoming;
      const list = inc.type === 'single' ? [inc.response] : inc.responses;
      mergeResponses(list, state.isSampleMode, inc.title || undefined);
      showToast(`นำเข้าและรวมข้อมูล ${list.length} คนเรียบร้อย!`, 'success');
      closeIncomingModal();
    });
    $('btn-incoming-replace').addEventListener('click', () => {
      if (!state.pendingIncoming) return;
      const inc = state.pendingIncoming;
      const list = inc.type === 'single' ? [inc.response] : inc.responses;
      mergeResponses(list, true, inc.title || undefined);
      showToast(`เปิดข้อมูลที่แชร์มาเรียบร้อย (${list.length} คน)`, 'success');
      closeIncomingModal();
    });
  }

  // ==========================================================================
  // BOOTSTRAP
  // ==========================================================================
  async function init() {
    radarChart = new TF.Radar.OctagonRadarChart($('main-radar-canvas'), {
      onHoverAxis: handleRadarHover
    });

    const hadSaved = loadState();
    const incoming = TF.Sync.inspectIncomingUrl();

    if (!hadSaved && !incoming.groupSnapshot && !incoming.sheetUrl) {
      loadSampleGroup(true);
    }

    bindGlobalEvents();
    renderSurveyControls();
    renderAll();

    // Auto-connect if opened via Room Invite URL (?sheet=...&trip=...)
    if (incoming.sheetUrl) {
      state.sheets.url = incoming.sheetUrl;
      state.sheets.tripId = incoming.tripId || 'default';
      state.sheets.connected = true;
      state.sheets.autoSync = true;
      saveState();
      renderAll();
      try {
        const pulled = await TF.Sync.pullFromSheets(state.sheets.url, state.sheets.tripId);
        state.sheets.lastSyncedAt = new Date().toLocaleTimeString('th-TH');
        if (pulled.responses.length > 0) {
          mergeResponses(pulled.responses, true, pulled.tripTitle || undefined);
          showToast(`เชื่อมต่อห้อง Google Sheets "${state.sheets.tripId}" (${pulled.responses.length} คน)`, 'success');
        } else {
          state.responses = [];
          state.isSampleMode = false;
          saveState();
          renderAll();
          showToast(`เชื่อมต่อห้อง Google Sheets "${state.sheets.tripId}" แล้ว — เริ่มกรอกข้อมูลคนแรกได้เลย!`, 'success');
        }
      } catch (err) {
        showToast('เชื่อมต่อ Google Sheets จากลิงก์ไม่สำเร็จ: ' + err.message, 'error');
      }
    }

    // Handle incoming shared single response (#r=...) or group snapshot (#g=...)
    if (incoming.groupSnapshot) {
      if (!hadSaved) {
        mergeResponses(incoming.groupSnapshot.responses, true, incoming.groupSnapshot.title || 'ทริปกลุ่มที่แชร์มา');
        history.replaceState(null, '', window.location.pathname + window.location.search);
        showToast(`เปิดสรุปทริปกลุ่มแล้ว (${incoming.groupSnapshot.responses.length} คน)`, 'success');
      } else {
        openIncomingModal({
          type: 'group',
          title: incoming.groupSnapshot.title,
          responses: incoming.groupSnapshot.responses
        });
      }
    } else if (incoming.singleResponse) {
      openIncomingModal({
        type: 'single',
        response: incoming.singleResponse
      });
    }
  }

  document.addEventListener('DOMContentLoaded', init);
})(window);
