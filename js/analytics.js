/* ==========================================================================
   TripFuture — Group Analytics, Heatmap, Budget Overlap & Smart Matcher
   ========================================================================== */
(function (global) {
  'use strict';

  const TF = (global.TripFuture = global.TripFuture || {});

  function mean(arr) {
    if (!arr.length) return 0;
    return arr.reduce((sum, v) => sum + v, 0) / arr.length;
  }

  function median(arr) {
    if (!arr.length) return 0;
    const sorted = [...arr].sort((a, b) => a - b);
    const mid = Math.floor(sorted.length / 2);
    return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
  }

  function stdDev(arr) {
    if (arr.length <= 1) return 0;
    const avg = mean(arr);
    const variance = arr.reduce((acc, v) => acc + Math.pow(v - avg, 2), 0) / arr.length;
    return Math.sqrt(variance);
  }

  function clamp(v, lo, hi) {
    return Math.max(lo, Math.min(hi, v));
  }

  function computeAxisStats(responses) {
    const { AXES } = TF.Data;
    const n = responses.length;

    const perAxis = AXES.map((axis) => {
      const entries = responses.map((r) => ({
        id: r.id,
        name: r.name,
        color: r.color,
        value: Number(r.scores && r.scores[axis.key]) || 3
      }));
      const vals = entries.map((e) => e.value);
      const avg = n ? mean(vals) : 0;
      const min = n ? Math.min(...vals) : 0;
      const max = n ? Math.max(...vals) : 0;
      const spread = n ? max - min : 0;
      const sd = n ? stdDev(vals) : 0;

      let status = 'moderate';
      if (n >= 2) {
        if (sd >= 1.05 || spread >= 3) {
          status = 'divergent';
        } else if (sd <= 0.72) {
          status = 'consensus';
        }
      } else if (n === 1) {
        status = 'single';
      }

      return {
        ...axis,
        avg,
        min,
        max,
        spread,
        stdDev: sd,
        status,
        entries
      };
    });

    const sortedByAvg = [...perAxis].sort((a, b) => b.avg - a.avg);
    const sortedByDivergence = [...perAxis].sort((a, b) => b.stdDev - a.stdDev || b.spread - a.spread);
    const sortedByConsensus = [...perAxis].sort((a, b) => a.stdDev - b.stdDev || b.avg - a.avg);

    const consensusAxes = sortedByConsensus.filter((a) => a.status === 'consensus' && a.avg >= 3.4);
    const divergentAxes = sortedByDivergence.filter((a) => a.status === 'divergent');

    // Derive editorial group travel archetype
    let archetype = 'รอข้อมูลสมาชิกกลุ่ม';
    if (n > 0) {
      const top1 = sortedByAvg[0];
      const top2 = sortedByAvg[1];
      const mapShort = {
        nature: 'สายธรรมชาติภูเขา',
        adventure: 'สายลุยผจญภัย',
        beach: 'สายทะเลเกาะ',
        chill: 'สายพักผ่อนสโลว์ไลฟ์',
        cafe: 'สายคาเฟ่ถ่ายรูป',
        food: 'สายกินตัวจริง',
        city: 'สายเมืองช้อปปิ้ง',
        culture: 'สายวัฒนธรรมเมืองเก่า'
      };
      archetype = `${mapShort[top1.key]} × ${mapShort[top2.key]}`;
    }

    return {
      count: n,
      perAxis,
      byKey: Object.fromEntries(perAxis.map((a) => [a.key, a])),
      topStrengths: sortedByAvg.slice(0, 3),
      lowInterests: sortedByAvg.slice(-2).reverse(),
      consensusAxes: consensusAxes.length ? consensusAxes.slice(0, 3) : sortedByConsensus.slice(0, 2),
      divergentAxes: divergentAxes.length ? divergentAxes.slice(0, 3) : sortedByDivergence.slice(0, 2),
      archetype
    };
  }

  function computeTraitConsensus(responses) {
    const { TRAITS } = TF.Data;
    const n = responses.length;
    const out = {};

    ['pace', 'transport', 'stay'].forEach((field) => {
      const counts = {};
      TRAITS[field].forEach((opt) => {
        counts[opt.value] = { ...opt, count: 0, pct: 0, members: [] };
      });
      responses.forEach((r) => {
        const val = r[field];
        if (counts[val]) {
          counts[val].count += 1;
          counts[val].members.push({ name: r.name, color: r.color });
        }
      });
      const list = Object.values(counts)
        .map((item) => ({ ...item, pct: n ? Math.round((item.count / n) * 100) : 0 }))
        .sort((a, b) => b.count - a.count);
      out[field] = {
        winner: list[0] && list[0].count > 0 ? list[0] : null,
        breakdown: list
      };
    });

    return out;
  }

  function computeAvailabilityHeatmap(responses) {
    const { MONTHS, SEASONS, DURATIONS } = TF.Data;
    const n = responses.length;

    const months = MONTHS.map((m) => {
      let preferredCount = 0;
      let flexCount = 0;
      const members = [];

      responses.forEach((r) => {
        const pref = Array.isArray(r.preferredMonths) && r.preferredMonths.includes(m.num);
        const avail = Array.isArray(r.months) && r.months.includes(m.num);
        if (pref) {
          preferredCount += 1;
          members.push({ id: r.id, name: r.name, color: r.color, level: 'preferred' });
        } else if (avail) {
          flexCount += 1;
          members.push({ id: r.id, name: r.name, color: r.color, level: 'available' });
        }
      });

      const totalCount = preferredCount + flexCount;
      const weightedScore = preferredCount * 2 + flexCount;
      const coveragePct = n ? Math.round((totalCount / n) * 100) : 0;

      return {
        ...m,
        preferredCount,
        flexCount,
        totalCount,
        weightedScore,
        coveragePct,
        members
      };
    });

    const maxWeighted = Math.max(1, ...months.map((m) => m.weightedScore));
    const maxCount = Math.max(0, ...months.map((m) => m.totalCount));

    months.forEach((m) => {
      m.intensity = n ? m.weightedScore / maxWeighted : 0;
      m.isBest = n > 0 && m.totalCount === maxCount && maxCount > 0;
    });

    const rankedMonths = [...months]
      .filter((m) => m.totalCount > 0)
      .sort((a, b) => b.totalCount - a.totalCount || b.preferredCount - a.preferredCount || a.num - b.num);

    // Seasons breakdown
    const seasonCounts = SEASONS.map((s) => {
      const members = responses
        .filter((r) => Array.isArray(r.seasons) && r.seasons.includes(s.value))
        .map((r) => ({ name: r.name, color: r.color }));
      return { ...s, count: members.length, pct: n ? Math.round((members.length / n) * 100) : 0, members };
    }).sort((a, b) => b.count - a.count);

    // Duration breakdown
    const durationCounts = DURATIONS.map((d) => {
      const members = responses
        .filter((r) => r.duration === d.value)
        .map((r) => ({ name: r.name, color: r.color }));
      return { ...d, count: members.length, pct: n ? Math.round((members.length / n) * 100) : 0, members };
    }).sort((a, b) => b.count - a.count);

    return {
      months,
      bestMonths: rankedMonths.slice(0, 3),
      maxCount,
      seasonCounts,
      topSeason: seasonCounts[0] && seasonCounts[0].count > 0 ? seasonCounts[0] : null,
      durationCounts,
      topDuration: durationCounts[0] && durationCounts[0].count > 0 ? durationCounts[0] : null
    };
  }

  function computeBudgetAnalysis(responses) {
    const n = responses.length;
    if (n === 0) {
      return {
        count: 0,
        entries: [],
        scaleMin: 15000,
        scaleMax: 150000,
        fullOverlap: { exists: false, low: 0, high: 0 },
        bestBand: { low: 0, high: 0, count: 0, pct: 0, members: [] },
        safeCeiling: 0,
        whoSetsCeiling: [],
        medianMin: 0,
        medianMax: 0,
        avgMin: 0,
        avgMax: 0,
        effectiveRange: [30000, 60000]
      };
    }

    const entries = responses.map((r) => {
      const rawMin = Number(r.budgetMin) || 30000;
      const rawMax = Number(r.budgetMax) || 60000;
      const min = Math.min(rawMin, rawMax);
      const max = Math.max(rawMin, rawMax);
      return { id: r.id, name: r.name, color: r.color, min, max };
    });

    const mins = entries.map((e) => e.min);
    const maxs = entries.map((e) => e.max);

    const overallMin = Math.min(...mins);
    const overallMax = Math.max(...maxs);
    const scaleMin = Math.max(10000, Math.floor((overallMin - 5000) / 5000) * 5000);
    const scaleMax = Math.max(100000, Math.ceil((overallMax + 10000) / 10000) * 10000);

    const overlapLow = Math.max(...mins);
    const overlapHigh = Math.min(...maxs);
    const hasFullOverlap = overlapLow <= overlapHigh;

    // Sweep 2,500 THB grid points to find the highest-coverage band
    const step = 2500;
    const grid = [];
    for (let p = overallMin; p <= overallMax; p += step) {
      const covered = entries.filter((e) => p >= e.min && p <= e.max);
      grid.push({ p, count: covered.length, members: covered });
    }
    const maxCoverage = Math.max(0, ...grid.map((g) => g.count));
    // Find longest contiguous run with maxCoverage
    let bestRun = [];
    let currentRun = [];
    grid.forEach((g) => {
      if (g.count === maxCoverage) {
        currentRun.push(g);
        if (currentRun.length > bestRun.length) {
          bestRun = currentRun;
        }
      } else {
        currentRun = [];
      }
    });

    const bestLow = bestRun.length ? bestRun[0].p : overlapLow;
    const bestHigh = bestRun.length ? bestRun[bestRun.length - 1].p : overlapHigh;
    const bestMembers = bestRun.length
      ? entries.filter((e) => e.min <= bestHigh && e.max >= bestLow)
      : [];

    const safeCeiling = overlapHigh;
    const whoSetsCeiling = entries.filter((e) => e.max === safeCeiling).map((e) => e.name);
    const medianMin = Math.round(median(mins) / 1000) * 1000;
    const medianMax = Math.round(median(maxs) / 1000) * 1000;

    const effectiveRange = hasFullOverlap
      ? [overlapLow, overlapHigh]
      : [Math.min(bestLow, safeCeiling), Math.max(bestHigh, safeCeiling)];

    return {
      count: n,
      entries,
      scaleMin,
      scaleMax,
      fullOverlap: {
        exists: hasFullOverlap,
        low: hasFullOverlap ? overlapLow : 0,
        high: hasFullOverlap ? overlapHigh : 0
      },
      bestBand: {
        low: hasFullOverlap ? overlapLow : bestLow,
        high: hasFullOverlap ? overlapHigh : bestHigh,
        count: hasFullOverlap ? n : maxCoverage,
        pct: Math.round(((hasFullOverlap ? n : maxCoverage) / n) * 100),
        members: hasFullOverlap ? entries : bestMembers
      },
      safeCeiling,
      whoSetsCeiling,
      medianMin,
      medianMax,
      avgMin: Math.round(mean(mins) / 1000) * 1000,
      avgMax: Math.round(mean(maxs) / 1000) * 1000,
      effectiveRange
    };
  }

  function computeDestinationStats(responses, axisStats, heatmap, budgetAnalysis) {
    const { AXES, DESTINATIONS, DEST_BY_ID, MONTHS } = TF.Data;
    const n = responses.length;

    // 1. Aggregate votes across catalog + custom countries
    const voteMap = new Map();

    function ensureVoteEntry(id, meta) {
      if (!voteMap.has(id)) {
        voteMap.set(id, {
          id,
          isCustom: !!meta.isCustom,
          flag: meta.flag || '🌍',
          nameTh: meta.nameTh,
          nameEn: meta.nameEn || '',
          region: meta.region || 'custom',
          vibeTh: meta.vibeTh || 'ปลายทางที่สมาชิกเพิ่มเอง',
          budgetMin: meta.budgetMin || null,
          budgetMax: meta.budgetMax || null,
          bestMonths: meta.bestMonths || [],
          votes: 0,
          topPickVotes: 0,
          voters: [],
          topVoters: []
        });
      }
      return voteMap.get(id);
    }

    responses.forEach((r) => {
      const selected = Array.isArray(r.countries) ? r.countries : [];
      const tops = Array.isArray(r.topPicks) ? r.topPicks : [];
      const customs = Array.isArray(r.customCountries) ? r.customCountries : [];

      selected.forEach((cid) => {
        const dest = DEST_BY_ID[cid];
        if (!dest) return;
        const entry = ensureVoteEntry(cid, dest);
        entry.votes += 1;
        entry.voters.push({ id: r.id, name: r.name, color: r.color, isTop: tops.includes(cid) });
        if (tops.includes(cid)) {
          entry.topPickVotes += 1;
          entry.topVoters.push(r.name);
        }
      });

      customs.forEach((rawName) => {
        const clean = String(rawName || '').trim();
        if (!clean) return;
        const cid = 'custom:' + clean.toLowerCase();
        const entry = ensureVoteEntry(cid, { isCustom: true, flag: '📍', nameTh: clean });
        entry.votes += 1;
        entry.voters.push({ id: r.id, name: r.name, color: r.color, isTop: tops.includes(cid) });
        if (tops.includes(cid)) {
          entry.topPickVotes += 1;
          entry.topVoters.push(r.name);
        }
      });
    });

    const votedList = Array.from(voteMap.values())
      .map((item) => ({
        ...item,
        votePct: n ? Math.round((item.votes / n) * 100) : 0,
        weightedVotes: item.votes + item.topPickVotes * 0.6
      }))
      .sort((a, b) => b.weightedVotes - a.weightedVotes || b.votes - a.votes || a.nameTh.localeCompare(b.nameTh, 'th'));

    // 2. Smart Destination Matching across entire catalog
    const groupVec = AXES.map((a) => (n ? axisStats.byKey[a.key].avg : 3));
    const groupNorm = Math.sqrt(groupVec.reduce((s, v) => s + v * v, 0)) || 1;
    const topGroupMonths = heatmap.bestMonths.map((m) => m.num);
    const activeMonths = heatmap.months.filter((m) => m.totalCount > 0);

    const [effLow, effHigh] = budgetAnalysis.effectiveRange;
    const safeCeiling = budgetAnalysis.safeCeiling || effHigh || 65000;

    const recommendedList = DESTINATIONS.map((dest) => {
      // A. Style fit (Cosine similarity + weighted closeness on high-interest axes)
      const destVec = AXES.map((a) => dest.scores[a.key] || 3);
      const destNorm = Math.sqrt(destVec.reduce((s, v) => s + v * v, 0)) || 1;
      const dot = groupVec.reduce((s, v, idx) => s + v * destVec[idx], 0);
      const cosine = dot / (groupNorm * destNorm);

      // Weighted closeness emphasizing what the group cares about most
      let wDiffSum = 0;
      let wTotal = 0;
      groupVec.forEach((gv, idx) => {
        const weight = gv >= 3.8 ? 1.8 : gv >= 3.0 ? 1.0 : 0.45;
        const diff = Math.max(0, gv - destVec[idx]); // penalize shortfall more than surplus
        const surplusPenalty = Math.max(0, destVec[idx] - gv) * 0.35;
        wDiffSum += weight * (diff + surplusPenalty);
        wTotal += weight * 4;
      });
      const closeness = 1 - clamp(wDiffSum / (wTotal || 1), 0, 1);
      const styleScore = Math.round(clamp((cosine * 0.45 + closeness * 0.55) * 100, 30, 99));

      // B. Budget fit
      let budgetScore = 80;
      let budgetStatus = 'in-budget';
      let budgetLabel = 'อยู่ในงบกลุ่ม';
      if (n > 0) {
        const destMid = (dest.budgetMin + dest.budgetMax) / 2;
        if (dest.budgetMin <= safeCeiling && destMid <= Math.max(safeCeiling, effHigh) * 1.05) {
          budgetScore = 96;
          budgetStatus = 'in-budget';
          budgetLabel = 'อยู่ในงบทุกคน';
        } else if (dest.budgetMin <= Math.max(safeCeiling, effHigh) * 1.15) {
          budgetScore = 76;
          budgetStatus = 'stretch';
          budgetLabel = 'เฉียดเพดานงบ';
        } else if (dest.budgetMin <= budgetAnalysis.medianMax * 1.2) {
          budgetScore = 58;
          budgetStatus = 'stretch';
          budgetLabel = 'ต้องขยับงบเล็กน้อย';
        } else {
          const ratio = safeCeiling / Math.max(1, dest.budgetMin);
          budgetScore = Math.round(clamp(ratio * 65, 22, 52));
          budgetStatus = 'over-budget';
          budgetLabel = 'เกินเพดานงบกลุ่ม';
        }
      }

      // C. Season / Month fit
      let seasonScore = 75;
      let matchedMonthNames = [];
      if (activeMonths.length > 0) {
        let totalWeight = 0;
        let matchedWeight = 0;
        activeMonths.forEach((m) => {
          totalWeight += m.weightedScore;
          if (dest.bestMonths.includes(m.num)) {
            matchedWeight += m.weightedScore;
          }
        });
        const topMatched = topGroupMonths.filter((mNum) => dest.bestMonths.includes(mNum));
        matchedMonthNames = topMatched.map((mNum) => MONTHS[mNum - 1].short);
        const ratio = totalWeight ? matchedWeight / totalWeight : 0;
        const topBonus = topGroupMonths.length ? (topMatched.length / topGroupMonths.length) * 0.45 : 0;
        seasonScore = Math.round(clamp((ratio * 0.65 + topBonus) * 100 + 18, 25, 99));
      }

      // D. Vote score
      const voteEntry = voteMap.get(dest.id);
      const votes = voteEntry ? voteEntry.votes : 0;
      const topPickVotes = voteEntry ? voteEntry.topPickVotes : 0;
      const voteScore = n ? Math.round(clamp(((votes + topPickVotes * 0.5) / n) * 100, 0, 100)) : 0;

      // Combine overall match score
      const matchScore = n
        ? Math.round(styleScore * 0.34 + budgetScore * 0.28 + seasonScore * 0.18 + voteScore * 0.20)
        : styleScore;

      // Build human-readable Thai reason chips
      const reasons = [];
      if (votes > 0) {
        reasons.push({
          type: 'vote',
          text: topPickVotes > 0 ? `โหวต ${votes}/${n} คน (★${topPickVotes})` : `โหวต ${votes}/${n} คน`
        });
      } else if (styleScore >= 85 && budgetStatus === 'in-budget') {
        reasons.push({ type: 'gem', text: 'ม้ามืดตรงสเปกกลุ่ม' });
      }
      reasons.push({
        type: budgetStatus === 'in-budget' ? 'budget-ok' : budgetStatus === 'stretch' ? 'budget-warn' : 'budget-over',
        text: budgetLabel
      });
      if (matchedMonthNames.length > 0) {
        reasons.push({ type: 'season', text: `สวยช่วง ${matchedMonthNames.join('·')}` });
      }
      if (styleScore >= 84) {
        reasons.push({ type: 'style', text: `ตรงสไตล์ ${styleScore}%` });
      }

      return {
        ...dest,
        votes,
        topPickVotes,
        voters: voteEntry ? voteEntry.voters : [],
        styleScore,
        budgetScore,
        seasonScore,
        voteScore,
        matchScore,
        budgetStatus,
        budgetLabel,
        matchedMonthNames,
        reasons
      };
    }).sort((a, b) => b.matchScore - a.matchScore || b.votes - a.votes || b.styleScore - a.styleScore);

    return {
      votedList,
      recommendedList,
      topMatches: recommendedList.slice(0, 6),
      hiddenGems: recommendedList.filter((d) => d.votes === 0 && d.budgetStatus !== 'over-budget').slice(0, 3)
    };
  }

  function analyzeGroup(responses) {
    const safeList = Array.isArray(responses) ? responses : [];
    const axes = computeAxisStats(safeList);
    const traits = computeTraitConsensus(safeList);
    const heatmap = computeAvailabilityHeatmap(safeList);
    const budget = computeBudgetAnalysis(safeList);
    const destinations = computeDestinationStats(safeList, axes, heatmap, budget);

    return {
      count: safeList.length,
      axes,
      traits,
      heatmap,
      budget,
      destinations
    };
  }

  TF.Analytics = {
    analyzeGroup,
    computeAxisStats,
    computeTraitConsensus,
    computeAvailabilityHeatmap,
    computeBudgetAnalysis,
    computeDestinationStats
  };
})(window);
