(function () {
  "use strict";

  const PIVOT_YEAR = 2023;
  let active = null;

  function cssVar(name) {
    return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  }

  function filterPoints(monthly, meta) {
    const ry = meta.year;
    const rm = meta.report_month;
    return (monthly || []).filter((m) => m.year < ry || (m.year === ry && m.month <= rm));
  }

  function enrichEditionCumulative(points) {
    let sum = 0;
    let n = 0;
    return points.map((p) => {
      if (typeof p.cumulative_avg_per_edition === "number") return p;
      sum += p.total_participants || 0;
      n += p.editions_count || 0;
      return {
        ...p,
        cumulative_avg_per_edition: n ? Math.round((sum / n) * 10) / 10 : 0,
      };
    });
  }

  function monthShortLabel(point) {
    return new Intl.DateTimeFormat("pl", { month: "short", year: "numeric" }).format(
      new Date(point.year, point.month - 1, 1)
    );
  }

  function calendarGapMonths(a, b) {
    return (b.year - a.year) * 12 + (b.month - a.month);
  }

  function findPivotIndex(points) {
    const i = points.findIndex((p) => p.year >= PIVOT_YEAR);
    return i >= 0 ? i : points.length;
  }

  function findRecentStart(points) {
    const i = points.findIndex((p) => p.year >= PIVOT_YEAR);
    if (i >= 0) return i;
    return Math.max(0, points.length - 36);
  }

  function niceStep(span) {
    if (span <= 100) return 25;
    if (span <= 250) return 50;
    if (span <= 1000) return 100;
    if (span <= 5000) return 500;
    if (span <= 20000) return 2000;
    return 5000;
  }

  function yBounds(values, axisFromZero) {
    const max = Math.max(...values);
    if (axisFromZero) {
      const step = niceStep(max);
      const hi = Math.ceil(max / step) * step;
      return { lo: 0, hi: Math.max(hi, step * 2), step };
    }
    const min = Math.min(...values);
    const pad = (max - min) * 0.08 || 10;
    const rawLo = min >= 0 ? Math.max(0, min - pad) : min - pad;
    const rawHi = max + pad;
    const step = niceStep(rawHi - rawLo);
    const lo = Math.floor(rawLo / step) * step;
    const hi = Math.ceil(rawHi / step) * step;
    return { lo: min >= 0 ? Math.max(0, lo) : lo, hi, step };
  }

  function svgEsc(text) {
    return String(text ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");
  }

  function pickXLabelIndices(startIdx, endIdx, width) {
    const span = endIdx - startIdx;
    if (span <= 0) return [startIdx];
    const maxLabels = width < 400 ? 4 : width < 700 ? 6 : 8;
    const count = Math.min(maxLabels, span + 1);
    const out = [];
    for (let k = 0; k < count; k += 1) {
      const t = count === 1 ? 0 : k / (count - 1);
      out.push(Math.round(startIdx + t * span));
    }
    return [...new Set(out)];
  }

  function destroy() {
    if (!active) return;
    active.teardown();
    active = null;
  }

  function mount(root, monthlyCumulative, meta) {
    destroy();
    const points = enrichEditionCumulative(filterPoints(monthlyCumulative, meta));
    const card = root.closest(".chart-card--cumulative-trend");
    if (points.length < 2) {
      if (card) card.hidden = true;
      return;
    }
    if (card) card.hidden = false;

    const svg = root.querySelector(".cumulative-trend-svg");
    const slider = root.querySelector(".cumulative-trend-slider");
    const playBtn = root.querySelector(".cumulative-trend-play");
    const dateOut = root.querySelector(".cumulative-trend-date");
    const valEl = root.querySelector(".cumulative-trend-kpi-value");
    const pctEl = root.querySelector(".cumulative-trend-kpi-pct");
    const descEl = root.querySelector(".cumulative-trend-kpi-desc");
    const valEdEl = root.querySelector("#cumulative-trend-kpi-value-edition");
    const pctEdEl = root.querySelector("#cumulative-trend-kpi-pct-edition");
    const rangeBtns = root.querySelectorAll("[data-cumulative-range]");
    const zeroBtn = root.querySelector(".cumulative-trend-zero-btn");
    const recentBtn = root.querySelector('[data-cumulative-range="recent"]');

    const pivotIdx = findPivotIndex(points);
    const recentStart = findRecentStart(points);
    const endIdx = points.length - 1;
    if (recentBtn) {
      recentBtn.textContent = pivotIdx < points.length ? `Od ${PIVOT_YEAR}` : "Ostatnie lata";
    }

    let startIdx = 0;
    let curIdx = endIdx;
    let yZero = false;
    let timer = null;

    const padL = 52;
    const padR = 48;

    function valueAt(p, key) {
      return key === "edition" ? p.cumulative_avg_per_edition : p.cumulative_avg;
    }

    function stopPlay() {
      if (timer) clearInterval(timer);
      timer = null;
      if (playBtn) playBtn.textContent = "▶ Odtwórz";
    }

    function skipGapForward(idx) {
      let i = idx;
      while (i < endIdx) {
        const gap = calendarGapMonths(points[i], points[i + 1]);
        if (gap <= 2) break;
        i += 1;
      }
      return i;
    }

    function skipGapBackward(idx) {
      let i = idx;
      while (i > startIdx) {
        const gap = calendarGapMonths(points[i - 1], points[i]);
        if (gap <= 2) break;
        i -= 1;
      }
      return i;
    }

    function setCurIdx(idx) {
      curIdx = Math.min(endIdx, Math.max(startIdx, idx));
      slider.value = String(curIdx);
      draw();
    }

    function pctChange(cur, base) {
      if (!(base > 0)) return 0;
      return Math.round(100 * (cur / base - 1));
    }

    function formatPct(pct) {
      return `${pct >= 0 ? "+" : ""}${pct}%`;
    }

    function draw() {
      const w = svg.clientWidth || 800;
      const h = parseFloat(getComputedStyle(svg).height) || 325;
      const padT = 28;
      const padB = 36;
      const plotW = w - padL - padR;
      const plotH = h - padT - padB;
      const slice = points.slice(startIdx, endIdx + 1);
      const sliceMonthly = slice.map((p) => valueAt(p, "monthly"));
      const sliceEdition = slice.map((p) => valueAt(p, "edition"));
      const boundsL = yBounds(sliceMonthly, yZero);
      const boundsR = yBounds(sliceEdition, yZero);
      const xAt = (i) => padL + (plotW * (i - startIdx)) / (endIdx - startIdx || 1);
      const yAtL = (v) => padT + plotH - (plotH * (v - boundsL.lo)) / (boundsL.hi - boundsL.lo || 1);
      const yAtR = (v) => padT + plotH - (plotH * (v - boundsR.lo)) / (boundsR.hi - boundsR.lo || 1);
      const grid = cssVar("--gridline") || "#dfe9e7";
      const muted = cssVar("--text-secondary") || "#58717b";
      const ink = cssVar("--text-primary") || "#143544";

      const vMonth = valueAt(points[curIdx], "monthly");
      const vEd = valueAt(points[curIdx], "edition");
      const baseMonth = valueAt(points[startIdx], "monthly");
      const baseEd = valueAt(points[startIdx], "edition");
      const pctM = pctChange(vMonth, baseMonth);
      const pctE = pctChange(vEd, baseEd);

      valEl.textContent = `≈ ${Math.round(vMonth)}`;
      pctEl.textContent = formatPct(pctM);
      if (valEdEl) valEdEl.textContent = `≈ ${Math.round(vEd)}`;
      if (pctEdEl) pctEdEl.textContent = formatPct(pctE);
      const baseLabel = points[startIdx].month_label || String(points[startIdx].year);
      descEl.textContent = `Zmiana względem ${baseLabel}: zielona = średnia sumy w miesiącu, niebieska = średnia na edycję (od pierwszej edycji).`;
      dateOut.textContent = monthShortLabel(points[curIdx]);
      slider.setAttribute("aria-valuetext", dateOut.textContent);

      let parts = "";
      parts += `<defs><linearGradient id="cum-trend-grad" x1="0" x2="0" y1="0" y2="1"><stop stop-color="#00b888" stop-opacity=".32"/><stop offset="1" stop-color="#00b888" stop-opacity=".01"/></linearGradient></defs>`;

      for (let n = Math.ceil(boundsL.lo / boundsL.step) * boundsL.step; n <= boundsL.hi; n += boundsL.step) {
        const Y = yAtL(n);
        parts += `<path d="M${padL} ${Y}H${w - padR}" stroke="${grid}" fill="none"/>`;
        parts += `<text x="${padL - 8}" y="${Y + 4}" fill="${muted}" font-size="12" text-anchor="end">${n}</text>`;
      }

      for (let n = Math.ceil(boundsR.lo / boundsR.step) * boundsR.step; n <= boundsR.hi; n += boundsR.step) {
        const Y = yAtR(n);
        parts += `<text x="${w - padR + 8}" y="${Y + 4}" fill="#3d6d8c" font-size="12" text-anchor="start">${n}</text>`;
      }

      pickXLabelIndices(startIdx, endIdx, w).forEach((j) => {
        const p = points[j];
        const lbl = p.month_label || String(p.year);
        parts += `<text x="${xAt(j)}" y="${h - 8}" fill="${muted}" font-size="12" text-anchor="middle">${svgEsc(lbl)}</text>`;
      });

      if (startIdx === 0 && pivotIdx > 0 && pivotIdx <= endIdx) {
        parts += `<path d="M${xAt(pivotIdx)} ${padT}V${h - padB}" stroke="#00876b" stroke-dasharray="4 4" fill="none"/>`;
        parts += `<text x="${xAt(pivotIdx) - 6}" y="${padT - 6}" fill="#00795d" font-size="12" font-weight="700" text-anchor="end">${PIVOT_YEAR}</text>`;
      }

      function pathLine(from, to, key, yAt) {
        let d = "";
        for (let i = from; i <= to; i += 1) {
          const seg = `${xAt(i)} ${yAt(valueAt(points[i], key))}`;
          d += d ? `L${seg}` : `M${seg}`;
        }
        return d;
      }

      function drawCurve(from, to, key, yAt, color, width) {
        if (to < from) return;
        parts += `<path d="${pathLine(from, to, key, yAt)}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linejoin="round" stroke-linecap="round"/>`;
      }

      function drawWithGaps(from, to, key, yAt, color, width, dashedBridge) {
        let segStart = from;
        for (let i = from; i < to; i += 1) {
          const gap = calendarGapMonths(points[i], points[i + 1]);
          if (gap > 2) {
            drawCurve(segStart, i, key, yAt, color, width);
            if (dashedBridge) {
              parts += `<path d="M${xAt(i)} ${yAt(valueAt(points[i], key))}L${xAt(i + 1)} ${yAt(valueAt(points[i + 1], key))}" fill="none" stroke="${color}" stroke-width="${width}" stroke-dasharray="4 4"/>`;
            }
            segStart = i + 1;
          }
        }
        drawCurve(segStart, to, key, yAt, color, width);
      }

      const area =
        pathLine(startIdx, curIdx, "monthly", yAtL) + `L${xAt(curIdx)} ${h - padB}H${padL}Z`;
      parts += `<path d="${area}" fill="url(#cum-trend-grad)"/>`;

      if (curIdx < endIdx) {
        drawWithGaps(curIdx, endIdx, "monthly", yAtL, "#d4e4e0", 3, true);
        drawWithGaps(curIdx, endIdx, "edition", yAtR, "#c5d8e8", 2.5, true);
      }

      if (startIdx === 0 && pivotIdx > 0 && pivotIdx < points.length) {
        const preEnd = Math.min(curIdx, pivotIdx);
        if (preEnd >= startIdx) {
          drawWithGaps(startIdx, preEnd, "monthly", yAtL, "#518196", 3.5, true);
          drawWithGaps(startIdx, preEnd, "edition", yAtR, "#6a9ab8", 2.5, true);
        }
        if (curIdx > pivotIdx) {
          drawWithGaps(Math.max(pivotIdx, startIdx), curIdx, "monthly", yAtL, "#008565", 3.5, true);
          drawWithGaps(Math.max(pivotIdx, startIdx), curIdx, "edition", yAtR, "#2d6a9f", 2.5, true);
        }
      } else {
        drawWithGaps(startIdx, curIdx, "monthly", yAtL, "#008565", 3.5, true);
        drawWithGaps(startIdx, curIdx, "edition", yAtR, "#2d6a9f", 2.5, true);
      }

      const cx = xAt(curIdx);
      const cyM = yAtL(vMonth);
      const cyE = yAtR(vEd);
      parts += `<path d="M${cx} ${Math.min(cyM, cyE)}V${h - padB}" stroke="#df931344" stroke-dasharray="3 4" fill="none"/>`;
      parts += `<circle cx="${cx}" cy="${cyM}" r="13" fill="#ffb62b44"/>`;
      parts += `<circle cx="${cx}" cy="${cyM}" r="7" stroke="white" stroke-width="2" fill="#ffae13"/>`;
      parts += `<text x="${cx}" y="${cyM - 12}" fill="${ink}" font-size="12" font-weight="800" text-anchor="middle">${Math.round(vMonth)}</text>`;
      parts += `<circle cx="${cx}" cy="${cyE}" r="5" stroke="white" stroke-width="2" fill="#2d6a9f"/>`;
      parts += `<text x="${cx + 10}" y="${cyE + 4}" fill="#2d6a9f" font-size="11" font-weight="800" text-anchor="start">${Math.round(vEd)}</text>`;

      svg.innerHTML = parts;
    }

    function setRange(mode) {
      stopPlay();
      startIdx = mode === "recent" ? recentStart : 0;
      setCurIdx(Math.max(curIdx, startIdx));
      rangeBtns.forEach((b) => {
        const on = b.dataset.cumulativeRange === mode;
        b.classList.toggle("is-active", on);
        b.setAttribute("aria-pressed", on ? "true" : "false");
      });
      slider.min = String(startIdx);
      slider.max = String(endIdx);
    }

    function onResize() {
      draw();
    }

    function onSliderInput() {
      stopPlay();
      let i = Number(slider.value);
      i = skipGapForward(i);
      setCurIdx(i);
    }

    function onSvgPointer(e) {
      stopPlay();
      const rect = svg.getBoundingClientRect();
      const plotW = rect.width - padL - padR;
      const ratio = (e.clientX - rect.left - padL) / (plotW || 1);
      const idx = Math.round(startIdx + ratio * (endIdx - startIdx));
      setCurIdx(skipGapForward(skipGapBackward(idx)));
    }

    function onPlay() {
      if (timer) {
        stopPlay();
        return;
      }
      if (curIdx >= endIdx) setCurIdx(startIdx);
      playBtn.textContent = "Ⅱ Pauza";
      timer = setInterval(() => {
        let next = curIdx + 1;
        next = skipGapForward(next);
        if (next > endIdx) {
          stopPlay();
          return;
        }
        setCurIdx(next);
      }, startIdx > 0 ? 100 : 52);
    }

    rangeBtns.forEach((b) => {
      b.addEventListener("click", () => setRange(b.dataset.cumulativeRange));
    });
    zeroBtn.addEventListener("click", () => {
      yZero = !yZero;
      zeroBtn.setAttribute("aria-pressed", yZero ? "true" : "false");
      draw();
    });
    slider.addEventListener("input", onSliderInput);
    playBtn.addEventListener("click", onPlay);
    svg.addEventListener("pointerdown", onSvgPointer);
    window.addEventListener("resize", onResize);

    slider.min = String(startIdx);
    slider.max = String(endIdx);
    slider.value = String(curIdx);
    setRange("all");

    active = {
      teardown() {
        stopPlay();
        window.removeEventListener("resize", onResize);
        svg.removeEventListener("pointerdown", onSvgPointer);
      },
    };
  }

  window.CumulativeTrendChart = { mount, destroy };
})();
