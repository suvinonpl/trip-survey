/* ==========================================================================
   TripFuture — Interactive Octagon Radar Chart & High-Res PNG Exporter
   Supports 4 modes: average | overlay | compare | consensus
   ========================================================================== */
(function (global) {
  'use strict';

  const TF = (global.TripFuture = global.TripFuture || {});

  const FONT_FAMILY = "'IBM Plex Sans Thai', 'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, sans-serif";

  function hexToRgba(hex, alpha) {
    const clean = String(hex || '#0F6B5E').replace('#', '');
    const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
    const num = parseInt(full, 16);
    if (Number.isNaN(num)) return `rgba(15, 107, 94, ${alpha})`;
    const r = (num >> 16) & 255;
    const g = (num >> 8) & 255;
    const b = num & 255;
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  }

  function axisAngle(idx, total) {
    return -Math.PI / 2 + (idx * 2 * Math.PI) / total;
  }

  function polarPoint(cx, cy, radius, angle) {
    return {
      x: cx + Math.cos(angle) * radius,
      y: cy + Math.sin(angle) * radius
    };
  }

  function roundRectPath(ctx, x, y, w, h, r) {
    const radius = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.arcTo(x + w, y, x + w, y + h, radius);
    ctx.arcTo(x + w, y + h, x, y + h, radius);
    ctx.arcTo(x, y + h, x, y, radius);
    ctx.arcTo(x, y, x + w, y, radius);
    ctx.closePath();
  }

  /**
   * Core octagon drawing function shared by live canvas and high-res PNG exporter.
   */
  function drawOctagonCore(ctx, opts) {
    const {
      cx,
      cy,
      radius,
      axes,
      axisStats,
      responses,
      mode,
      compareIds,
      compareShowAvg,
      highlightedMemberId,
      hoveredAxisIdx,
      compact,
      exportScale
    } = opts;

    const scale = exportScale || 1;
    const nAxes = axes.length; // 8
    const levels = 5;

    // 1. Concentric octagonal web rings with subtle alternating paper tints
    for (let lv = levels; lv >= 1; lv--) {
      const r = (radius * lv) / levels;
      ctx.beginPath();
      for (let i = 0; i < nAxes; i++) {
        const pt = polarPoint(cx, cy, r, axisAngle(i, nAxes));
        if (i === 0) ctx.moveTo(pt.x, pt.y);
        else ctx.lineTo(pt.x, pt.y);
      }
      ctx.closePath();
      ctx.fillStyle = lv % 2 === 1 ? 'rgba(15, 107, 94, 0.032)' : 'rgba(255, 255, 255, 0.72)';
      ctx.fill();
      ctx.strokeStyle = lv === levels ? 'rgba(24, 36, 32, 0.22)' : 'rgba(24, 36, 32, 0.10)';
      ctx.lineWidth = (lv === levels ? 1.4 : 1) * scale;
      ctx.stroke();
    }

    // 2. Radial spokes
    for (let i = 0; i < nAxes; i++) {
      const angle = axisAngle(i, nAxes);
      const outer = polarPoint(cx, cy, radius, angle);
      const isHovered = hoveredAxisIdx === i;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(outer.x, outer.y);
      ctx.strokeStyle = isHovered ? 'rgba(15, 107, 94, 0.45)' : 'rgba(24, 36, 32, 0.11)';
      ctx.lineWidth = (isHovered ? 2 : 1) * scale;
      ctx.stroke();
    }

    // 3. Level numbers (1–5) tucked cleanly along subtle offset angle
    if (!compact) {
      ctx.save();
      ctx.font = `500 ${10.5 * scale}px ${FONT_FAMILY}`;
      ctx.fillStyle = 'rgba(85, 102, 96, 0.72)';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const labelAngle = axisAngle(0, nAxes) + 0.15;
      for (let lv = 1; lv <= levels; lv++) {
        const pt = polarPoint(cx, cy, (radius * lv) / levels, labelAngle);
        ctx.fillText(String(lv), pt.x, pt.y);
      }
      ctx.restore();
    }

    const hasData = responses && responses.length > 0;

    // Helper to build polygon points for an array of 8 values
    function valuesToPoints(vals) {
      return vals.map((v, idx) => {
        const clamped = Math.max(0, Math.min(5, Number(v) || 0));
        return polarPoint(cx, cy, (radius * clamped) / 5, axisAngle(idx, nAxes));
      });
    }

    function drawPolygon(points, strokeColor, fillColor, lineWidth, dashed) {
      if (!points.length) return;
      ctx.save();
      ctx.beginPath();
      points.forEach((pt, idx) => {
        if (idx === 0) ctx.moveTo(pt.x, pt.y);
        else ctx.lineTo(pt.x, pt.y);
      });
      ctx.closePath();
      if (fillColor) {
        ctx.fillStyle = fillColor;
        ctx.fill();
      }
      if (dashed) {
        ctx.setLineDash([6 * scale, 4 * scale]);
      }
      ctx.strokeStyle = strokeColor;
      ctx.lineWidth = lineWidth * scale;
      ctx.lineJoin = 'round';
      ctx.stroke();
      ctx.restore();
    }

    function drawNodes(points, color, nodeRadius, ringColor) {
      points.forEach((pt, idx) => {
        const isHov = hoveredAxisIdx === idx;
        ctx.save();
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, (isHov ? nodeRadius + 2.2 : nodeRadius) * scale, 0, Math.PI * 2);
        ctx.fillStyle = ringColor || '#FFFFFF';
        ctx.fill();
        ctx.lineWidth = (isHov ? 3 : 2.2) * scale;
        ctx.strokeStyle = color;
        ctx.stroke();
        ctx.restore();
      });
    }

    // 4. Data series according to active mode
    if (hasData) {
      const avgVals = axisStats.perAxis.map((a) => a.avg);
      const minVals = axisStats.perAxis.map((a) => a.min);
      const maxVals = axisStats.perAxis.map((a) => a.max);

      if (mode === 'average') {
        // Subtle spread band (max outer ring + min inner ring) when > 1 person
        if (responses.length >= 2) {
          const maxPts = valuesToPoints(maxVals);
          const minPts = valuesToPoints(minVals);
          ctx.save();
          ctx.beginPath();
          maxPts.forEach((pt, i) => (i === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y)));
          ctx.closePath();
          // Cut out inner min polygon using evenodd fill rule for true min-max ribbon!
          minPts.forEach((pt, i) => (i === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y)));
          ctx.closePath();
          ctx.fillStyle = 'rgba(15, 107, 94, 0.085)';
          ctx.fill('evenodd');
          ctx.restore();
        }

        const avgPts = valuesToPoints(avgVals);
        drawPolygon(avgPts, '#0F6B5E', 'rgba(15, 107, 94, 0.22)', 2.8, false);
        drawNodes(avgPts, '#0F6B5E', 4.6, '#FFFFFF');

        // Draw crisp score pills near vertices when not compact
        if (!compact) {
          avgPts.forEach((pt, i) => {
            const valText = avgVals[i].toFixed(1);
            const ang = axisAngle(i, nAxes);
            const offsetPt = polarPoint(pt.x, pt.y, 15 * scale, ang);
            ctx.save();
            ctx.font = `600 ${10.5 * scale}px ${FONT_FAMILY}`;
            const tw = ctx.measureText(valText).width;
            const pw = tw + 10 * scale;
            const ph = 17 * scale;
            roundRectPath(ctx, offsetPt.x - pw / 2, offsetPt.y - ph / 2, pw, ph, 8 * scale);
            ctx.fillStyle = hoveredAxisIdx === i ? '#0F6B5E' : 'rgba(255, 255, 255, 0.94)';
            ctx.fill();
            ctx.strokeStyle = hoveredAxisIdx === i ? '#0F6B5E' : 'rgba(15, 107, 94, 0.28)';
            ctx.lineWidth = 1 * scale;
            ctx.stroke();
            ctx.fillStyle = hoveredAxisIdx === i ? '#FFFFFF' : '#0F6B5E';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(valText, offsetPt.x, offsetPt.y + 0.5 * scale);
            ctx.restore();
          });
        }
      } else if (mode === 'overlay') {
        const hasHighlight = Boolean(highlightedMemberId);
        // Draw non-highlighted members first, then highlighted member on top
        const ordered = [...responses].sort((a, b) => {
          if (a.id === highlightedMemberId) return 1;
          if (b.id === highlightedMemberId) return -1;
          return 0;
        });

        ordered.forEach((person) => {
          const isFocus = !hasHighlight || person.id === highlightedMemberId;
          const vals = axes.map((ax) => Number(person.scores && person.scores[ax.key]) || 3);
          const pts = valuesToPoints(vals);
          const fillAlpha = hasHighlight ? (isFocus ? 0.24 : 0.03) : 0.10;
          const strokeAlpha = hasHighlight ? (isFocus ? 1 : 0.22) : 0.85;
          const lw = hasHighlight && isFocus ? 3.2 : 2.0;

          drawPolygon(pts, hexToRgba(person.color, strokeAlpha), hexToRgba(person.color, fillAlpha), lw, false);
          if (isFocus) {
            drawNodes(pts, person.color, hasHighlight ? 4.5 : 3.2, '#FFFFFF');
          }
        });
      } else if (mode === 'compare') {
        if (compareShowAvg) {
          const avgPts = valuesToPoints(avgVals);
          drawPolygon(avgPts, 'rgba(24, 36, 32, 0.45)', 'rgba(24, 36, 32, 0.05)', 2.0, true);
        }
        const selected = responses.filter((r) => compareIds && compareIds.includes(r.id));
        const activeList = selected.length ? selected : responses.slice(0, 2);

        activeList.forEach((person) => {
          const vals = axes.map((ax) => Number(person.scores && person.scores[ax.key]) || 3);
          const pts = valuesToPoints(vals);
          drawPolygon(pts, person.color, hexToRgba(person.color, 0.16), 2.8, false);
          drawNodes(pts, person.color, 4.4, '#FFFFFF');
        });
      } else if (mode === 'consensus') {
        const avgPts = valuesToPoints(avgVals);
        drawPolygon(avgPts, '#0F6B5E', 'rgba(15, 107, 94, 0.14)', 2.4, false);

        // Draw min–max whisker ranges along each spoke + color-coded status nodes
        axisStats.perAxis.forEach((ax, i) => {
          const ang = axisAngle(i, nAxes);
          const minPt = polarPoint(cx, cy, (radius * ax.min) / 5, ang);
          const maxPt = polarPoint(cx, cy, (radius * ax.max) / 5, ang);
          const avgPt = avgPts[i];

          let statusColor = '#556660';
          if (ax.status === 'consensus') statusColor = '#0F6B5E';
          else if (ax.status === 'divergent') statusColor = '#C9643B';

          // Min-Max Whisker bar
          if (responses.length >= 2 && ax.spread > 0) {
            ctx.save();
            ctx.beginPath();
            ctx.moveTo(minPt.x, minPt.y);
            ctx.lineTo(maxPt.x, maxPt.y);
            ctx.strokeStyle = hexToRgba(statusColor, 0.62);
            ctx.lineWidth = (ax.status === 'divergent' ? 4.2 : 2.6) * scale;
            ctx.lineCap = 'round';
            ctx.stroke();

            // End caps
            [minPt, maxPt].forEach((endPt) => {
              ctx.beginPath();
              ctx.arc(endPt.x, endPt.y, 3 * scale, 0, Math.PI * 2);
              ctx.fillStyle = statusColor;
              ctx.fill();
            });
            ctx.restore();
          }

          // Average vertex node with consensus/divergence badge
          ctx.save();
          const rNode = (hoveredAxisIdx === i ? 9.5 : 8) * scale;
          ctx.beginPath();
          ctx.arc(avgPt.x, avgPt.y, rNode, 0, Math.PI * 2);
          ctx.fillStyle = statusColor;
          ctx.fill();
          ctx.lineWidth = 2 * scale;
          ctx.strokeStyle = '#FFFFFF';
          ctx.stroke();

          ctx.font = `700 ${9.5 * scale}px ${FONT_FAMILY}`;
          ctx.fillStyle = '#FFFFFF';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          const symbol = ax.status === 'consensus' ? '✓' : ax.status === 'divergent' ? '!' : '·';
          ctx.fillText(symbol, avgPt.x, avgPt.y + 0.5 * scale);
          ctx.restore();
        });
      }
    }

    // 5. Axis labels around octagon perimeter
    const labelOffset = (compact ? 18 : 28) * scale;
    const labelFontSize = (compact ? 10.5 : 12.5) * scale;

    for (let i = 0; i < nAxes; i++) {
      const ax = axes[i];
      const stat = axisStats && axisStats.perAxis ? axisStats.perAxis[i] : null;
      const angle = axisAngle(i, nAxes);
      const pt = polarPoint(cx, cy, radius + labelOffset, angle);
      const isHovered = hoveredAxisIdx === i;

      ctx.save();
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);

      let align = 'center';
      if (cos > 0.25) align = 'left';
      else if (cos < -0.25) align = 'right';

      let baseline = 'middle';
      if (sin < -0.75) baseline = 'bottom';
      else if (sin > 0.75) baseline = 'top';

      ctx.textAlign = align;
      ctx.textBaseline = baseline;

      let textColor = isHovered ? '#0F6B5E' : '#182420';
      if (mode === 'consensus' && stat) {
        if (stat.status === 'consensus') textColor = '#0F6B5E';
        else if (stat.status === 'divergent') textColor = '#B54B24';
      }

      ctx.font = `${isHovered ? 700 : 600} ${labelFontSize}px ${FONT_FAMILY}`;
      ctx.fillStyle = textColor;

      const lines = ax.shortLabel || [ax.label];
      const lineH = labelFontSize * 1.24;

      // Adjust vertical block anchor cleanly for multi-line labels
      const hasConsensusTag = !compact && mode === 'consensus' && stat && responses.length >= 2;
      let startY = pt.y;
      if (lines.length === 2) {
        if (baseline === 'bottom') startY = pt.y - lineH - (hasConsensusTag ? 13 * scale : 0);
        else if (baseline === 'middle') startY = pt.y - lineH * 0.5;
      } else if (baseline === 'bottom' && hasConsensusTag) {
        startY = pt.y - 13 * scale;
      }

      lines.forEach((line, idx) => {
        ctx.fillText(line, pt.x, startY + idx * lineH);
      });

      // Subtle consensus tag under label in consensus mode (non-compact)
      if (hasConsensusTag) {
        ctx.font = `600 ${9.5 * scale}px ${FONT_FAMILY}`;
        ctx.fillStyle = stat.status === 'consensus' ? '#0F6B5E' : stat.status === 'divergent' ? '#C9643B' : '#6A7B75';
        const tagY = startY + lines.length * lineH + (baseline === 'bottom' ? 1 * scale : 2 * scale);
        const tagText =
          stat.status === 'consensus'
            ? `ร่วมกัน (${stat.avg.toFixed(1)})`
            : stat.status === 'divergent'
            ? `ต่างกัน (${stat.min}–${stat.max})`
            : `เฉลี่ย ${stat.avg.toFixed(1)}`;
        ctx.fillText(tagText, pt.x, tagY);
      }
      ctx.restore();
    }
  }

  /**
   * Interactive Main Octagon Radar Controller
   */
  class OctagonRadarChart {
    constructor(canvas, options) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.onHoverAxis = (options && options.onHoverAxis) || function () {};
      this.state = {
        mode: 'average',
        responses: [],
        axisStats: null,
        compareIds: [],
        compareShowAvg: true,
        highlightedMemberId: null,
        hoveredAxisIdx: -1
      };
      this.geometry = { cx: 0, cy: 0, radius: 100 };

      this._bindEvents();
      this._observeResize();
    }

    _bindEvents() {
      const handlePointer = (clientX, clientY) => {
        const rect = this.canvas.getBoundingClientRect();
        const x = clientX - rect.left;
        const y = clientY - rect.top;
        const idx = this._hitTestAxis(x, y);
        if (idx !== this.state.hoveredAxisIdx) {
          this.state.hoveredAxisIdx = idx;
          this.render();
        }
        this.onHoverAxis(idx, { x, y, width: rect.width, height: rect.height });
      };

      this.canvas.addEventListener('mousemove', (e) => handlePointer(e.clientX, e.clientY));
      this.canvas.addEventListener('mouseleave', () => {
        if (this.state.hoveredAxisIdx !== -1) {
          this.state.hoveredAxisIdx = -1;
          this.render();
        }
        this.onHoverAxis(-1, null);
      });
      this.canvas.addEventListener('click', (e) => handlePointer(e.clientX, e.clientY));
    }

    _observeResize() {
      if (typeof ResizeObserver !== 'undefined') {
        this._ro = new ResizeObserver(() => this.render());
        this._ro.observe(this.canvas.parentElement || this.canvas);
      } else {
        window.addEventListener('resize', () => this.render());
      }
    }

    _hitTestAxis(x, y) {
      const { cx, cy, radius } = this.geometry;
      const dx = x - cx;
      const dy = y - cy;
      const dist = Math.sqrt(dx * dx + dy * dy);
      if (dist < 14 || dist > radius + 76) return -1;

      let ang = Math.atan2(dy, dx) + Math.PI / 2;
      if (ang < 0) ang += Math.PI * 2;
      const step = (Math.PI * 2) / TF.Data.AXES.length;
      const idx = Math.round(ang / step) % TF.Data.AXES.length;
      return idx;
    }

    update(nextState) {
      Object.assign(this.state, nextState);
      this.render();
    }

    render() {
      const container = this.canvas.parentElement;
      const cssWidth = Math.max(280, Math.floor((container ? container.clientWidth : 460)));
      const cssHeight = Math.min(480, Math.max(330, Math.round(cssWidth * 0.86)));
      const dpr = Math.min(window.devicePixelRatio || 1, 2.5);

      if (this.canvas.width !== Math.round(cssWidth * dpr) || this.canvas.height !== Math.round(cssHeight * dpr)) {
        this.canvas.width = Math.round(cssWidth * dpr);
        this.canvas.height = Math.round(cssHeight * dpr);
        this.canvas.style.width = cssWidth + 'px';
        this.canvas.style.height = cssHeight + 'px';
      }

      const ctx = this.ctx;
      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, cssWidth, cssHeight);

      const isNarrow = cssWidth < 400;
      const padX = isNarrow ? 74 : 106;
      const padY = isNarrow ? 58 : 70;
      const radius = Math.max(70, Math.min(cssWidth / 2 - padX, cssHeight / 2 - padY));
      const cx = cssWidth / 2;
      const cy = cssHeight / 2 + 2;

      this.geometry = { cx, cy, radius };

      drawOctagonCore(ctx, {
        cx,
        cy,
        radius,
        axes: TF.Data.AXES,
        axisStats: this.state.axisStats,
        responses: this.state.responses,
        mode: this.state.mode,
        compareIds: this.state.compareIds,
        compareShowAvg: this.state.compareShowAvg,
        highlightedMemberId: this.state.highlightedMemberId,
        hoveredAxisIdx: this.state.hoveredAxisIdx,
        compact: isNarrow,
        exportScale: 1
      });

      ctx.restore();
    }
  }

  /**
   * Compact Live Personal Octagon Preview inside the Survey Form
   */
  function drawMiniRadar(canvas, scores, color) {
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const cssSize = 256;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (canvas.width !== cssSize * dpr || canvas.height !== cssSize * dpr) {
      canvas.width = cssSize * dpr;
      canvas.height = cssSize * dpr;
      canvas.style.width = cssSize + 'px';
      canvas.style.height = cssSize + 'px';
    }

    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, cssSize, cssSize);

    const cx = cssSize / 2;
    const cy = cssSize / 2;
    const radius = 72;
    const axes = TF.Data.AXES;

    const fakeResponse = [{ id: 'draft', name: 'คุณ', color: color || '#0F6B5E', scores }];
    const fakeStats = TF.Analytics.computeAxisStats(fakeResponse);

    drawOctagonCore(ctx, {
      cx,
      cy,
      radius,
      axes,
      axisStats: fakeStats,
      responses: fakeResponse,
      mode: 'overlay',
      compareIds: [],
      compareShowAvg: false,
      highlightedMemberId: 'draft',
      hoveredAxisIdx: -1,
      compact: true,
      exportScale: 0.92
    });

    ctx.restore();
  }

  /**
   * High-Resolution Publication-Grade PNG Export (1600 x 1080)
   */
  function exportRadarPNG(params) {
    const {
      tripTitle,
      mode,
      responses,
      analysis,
      compareIds,
      compareShowAvg
    } = params;

    const W = 1600;
    const H = 1080;
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');

    // Warm editorial paper canvas
    ctx.fillStyle = '#F8F6F1';
    ctx.fillRect(0, 0, W, H);

    // Inner elevated sheet
    roundRectPath(ctx, 44, 44, W - 88, H - 88, 28);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
    ctx.strokeStyle = 'rgba(24, 36, 32, 0.10)';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Header bar
    const modeNames = {
      average: 'ค่าเฉลี่ยกลุ่ม (Group Average)',
      overlay: 'ซ้อนทุกคน (All Members Overlay)',
      compare: 'เทียบรายคน (Compare)',
      consensus: 'สรุปจุดร่วม-จุดต่าง (Consensus & Divergence)'
    };

    ctx.fillStyle = '#0F6B5E';
    ctx.font = `700 22px ${FONT_FAMILY}`;
    ctx.fillText('TRIPFUTURE  •  GROUP TRAVEL RADAR', 90, 108);

    ctx.fillStyle = '#182420';
    ctx.font = `700 40px ${FONT_FAMILY}`;
    ctx.fillText(tripTitle || 'TripFuture — แผนทริปกลุ่ม', 90, 160);

    const todayStr = new Date().toLocaleDateString('th-TH', {
      year: 'numeric',
      month: 'short',
      day: 'numeric'
    });
    ctx.fillStyle = '#556660';
    ctx.font = `500 21px ${FONT_FAMILY}`;
    ctx.fillText(
      `โหมด: ${modeNames[mode] || mode}   •   สมาชิก ${responses.length} คน   •   ${todayStr}`,
      90,
      198
    );

    // Subtle divider line
    ctx.beginPath();
    ctx.moveTo(90, 224);
    ctx.lineTo(W - 90, 224);
    ctx.strokeStyle = 'rgba(24, 36, 32, 0.09)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Left Column: Crisp Octagon Radar Chart
    drawOctagonCore(ctx, {
      cx: 485,
      cy: 576,
      radius: 244,
      axes: TF.Data.AXES,
      axisStats: analysis.axes,
      responses,
      mode,
      compareIds,
      compareShowAvg,
      highlightedMemberId: null,
      hoveredAxisIdx: -1,
      compact: false,
      exportScale: 1.46
    });

    // Right Column: Summary Metrics & Highlights
    const rx = 960;
    const rw = 550;

    // Archetype card
    roundRectPath(ctx, rx, 260, rw, 94, 16);
    ctx.fillStyle = '#F2F7F5';
    ctx.fill();
    ctx.fillStyle = '#0F6B5E';
    ctx.font = `600 18px ${FONT_FAMILY}`;
    ctx.fillText('สไตล์เด่นของกลุ่ม', rx + 24, 294);
    ctx.fillStyle = '#182420';
    ctx.font = `700 26px ${FONT_FAMILY}`;
    ctx.fillText(analysis.axes.archetype, rx + 24, 332);

    // 8-Axis scores bar list
    ctx.fillStyle = '#182420';
    ctx.font = `700 21px ${FONT_FAMILY}`;
    ctx.fillText('คะแนนเฉลี่ย 8 แกน (เต็ม 5)', rx, 396);

    let y = 426;
    analysis.axes.perAxis.forEach((ax) => {
      ctx.fillStyle = '#2B3A35';
      ctx.font = `500 18px ${FONT_FAMILY}`;
      ctx.fillText(ax.label, rx, y);

      // Bar track
      const barX = rx + 235;
      const barW = 220;
      roundRectPath(ctx, barX, y - 13, barW, 14, 7);
      ctx.fillStyle = '#ECEAE4';
      ctx.fill();

      // Bar fill
      const fillW = Math.max(10, (ax.avg / 5) * barW);
      roundRectPath(ctx, barX, y - 13, fillW, 14, 7);
      ctx.fillStyle =
        mode === 'consensus' && ax.status === 'divergent' ? '#C9643B' : '#0F6B5E';
      ctx.fill();

      // Score value
      ctx.fillStyle = '#182420';
      ctx.font = `700 18px ${FONT_FAMILY}`;
      ctx.textAlign = 'right';
      ctx.fillText(ax.avg.toFixed(1), rx + rw, y);
      ctx.textAlign = 'left';

      y += 42;
    });

    // Bottom Key Summary Box: Best Months, Budget Overlap, Top Destinations
    const boxY = 780;
    roundRectPath(ctx, rx, boxY, rw, 200, 16);
    ctx.fillStyle = '#FAF8F4';
    ctx.fill();
    ctx.strokeStyle = 'rgba(24, 36, 32, 0.08)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    const bestMonthsStr = analysis.heatmap.bestMonths.length
      ? analysis.heatmap.bestMonths.map((m) => `${m.short} (${m.totalCount}/${responses.length})`).join(' · ')
      : 'ยังไม่ระบุ';

    const budgetStr = analysis.budget.fullOverlap.exists
      ? `${TF.Data.formatTHB(analysis.budget.fullOverlap.low)} – ${TF.Data.formatTHB(analysis.budget.fullOverlap.high)} (ทับซ้อนทุกคน)`
      : analysis.budget.count
      ? `${TF.Data.formatTHB(analysis.budget.bestBand.low)} – ${TF.Data.formatTHB(analysis.budget.bestBand.high)} (${analysis.budget.bestBand.count}/${responses.length} คน)`
      : 'ยังไม่ระบุ';

    const topDestStr = analysis.destinations.topMatches.length
      ? analysis.destinations.topMatches.slice(0, 3).map((d) => `${d.nameTh} (${d.matchScore}%)`).join(' · ')
      : 'ยังไม่ระบุ';

    const rows = [
      { label: 'เดือนที่ว่างตรงกัน:', value: bestMonthsStr },
      { label: 'ช่วงงบประมาณกลุ่ม:', value: budgetStr },
      { label: 'ปลายทางแนะนำ:', value: topDestStr }
    ];

    let ry = boxY + 42;
    rows.forEach((row) => {
      ctx.fillStyle = '#556660';
      ctx.font = `600 17px ${FONT_FAMILY}`;
      ctx.fillText(row.label, rx + 22, ry);
      ctx.fillStyle = '#182420';
      ctx.font = `700 18px ${FONT_FAMILY}`;
      ctx.fillText(row.value, rx + 22, ry + 26);
      ry += 56;
    });

    // Participant color legend footer on left side
    let lx = 90;
    const ly = 975;
    const legendList =
      mode === 'compare' && compareIds && compareIds.length
        ? responses.filter((r) => compareIds.includes(r.id))
        : responses;

    legendList.slice(0, 8).forEach((person) => {
      ctx.beginPath();
      ctx.arc(lx + 8, ly - 5, 7, 0, Math.PI * 2);
      ctx.fillStyle = person.color;
      ctx.fill();

      ctx.fillStyle = '#182420';
      ctx.font = `600 17px ${FONT_FAMILY}`;
      ctx.fillText(person.name, lx + 22, ly);
      lx += ctx.measureText(person.name).width + 44;
    });

    // Trigger download
    const isoDate = new Date().toISOString().slice(0, 10);
    const link = document.createElement('a');
    link.download = `tripfuture-radar-${isoDate}.png`;
    link.href = canvas.toDataURL('image/png');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }

  TF.Radar = {
    OctagonRadarChart,
    drawMiniRadar,
    exportRadarPNG
  };
})(window);
