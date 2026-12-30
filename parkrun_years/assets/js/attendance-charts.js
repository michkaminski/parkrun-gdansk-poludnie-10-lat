(function () {
  "use strict";

  const MONTHS = ["Styczeń", "Luty", "Marzec", "Kwiecień", "Maj", "Czerwiec", "Lipiec", "Sierpień", "Wrzesień", "Październik", "Listopad", "Grudzień"];
  const SHORT = ["Sty", "Lut", "Mar", "Kwi", "Maj", "Cze", "Lip", "Sie", "Wrz", "Paź", "Lis", "Gru"];
  const heatmapState = { model: null, selection: { metric: "total", year: null, month: null } };
  let helpers = null;

  function bind(nextHelpers) {
    helpers = nextHelpers;
  }

  function fmtInt(n) {
    return helpers.fmtInt(n);
  }

  function fmtNum(n) {
    return helpers.fmtNum(n);
  }

  function fmtPct(n) {
    return helpers.fmtPct(n);
  }

  function yoyPct(now, prev) {
    if (now == null || prev == null || prev === 0) return null;
    return ((now - prev) / prev) * 100;
  }

  function heatColor(ratio) {
    const lo = helpers.hexToRgb(helpers.cssVar("--heatmap-lo") || "#e6f7ef");
    const hi = helpers.hexToRgb(helpers.cssVar("--heatmap-hi") || "#0d6b5c");
    const t = Math.max(0, Math.min(1, ratio));
    const mix = (a, b) => Math.round(a + (b - a) * t);
    return {
      bg: `rgb(${mix(lo.r, hi.r)}, ${mix(lo.g, hi.g)}, ${mix(lo.b, hi.b)})`,
      ink: t > 0.52 ? "#ffffff" : "#0b0b0b",
    };
  }

  function drawCombo(canvasId, rows, labels, options) {
    if (!document.getElementById(canvasId) || !rows.length) return;
    const c = helpers.palette();
    const gold = helpers.cssVar("--brand-gold") || "#e0a100";
    const highlight = options.highlight || (() => false);
    helpers.makeChart(canvasId, {
      type: "bar",
      data: {
        labels,
        datasets: [
          {
            type: "bar",
            label: "Suma uczestników",
            data: rows.map((row) => row.starts),
            backgroundColor: rows.map((row) => (highlight(row) ? gold : c.series1)),
            borderRadius: 4,
            maxBarThickness: 40,
            yAxisID: "y",
            order: 3,
          },
          {
            type: "line",
            label: "Średnia na edycję",
            data: rows.map((row) => row.avg),
            borderColor: c.series2,
            backgroundColor: c.series2,
            borderWidth: 2.5,
            pointRadius: 4,
            tension: 0.25,
            yAxisID: "y1",
            order: 1,
          },
          ...(options.median
            ? [
                {
                  type: "line",
                  label: "Mediana na edycję",
                  data: rows.map((row) => row.median),
                  borderColor: c.series3,
                  backgroundColor: c.series3,
                  borderWidth: 2.5,
                  borderDash: [6, 4],
                  pointRadius: 4,
                  tension: 0.25,
                  yAxisID: "y1",
                  order: 2,
                },
              ]
            : []),
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: { mode: "index", intersect: false },
        plugins: {
          legend: { labels: { color: c.textSecondary } },
          tooltip: {
            callbacks: {
              label: (item) => {
                const row = rows[item.dataIndex];
                const eds = row.editions != null ? ` (${fmtInt(row.editions)} ed.)` : "";
                if (item.dataset.yAxisID === "y1") {
                  return `${item.dataset.label}: ${fmtNum(item.parsed.y)}${eds}`;
                }
                return `Suma: ${fmtInt(item.parsed.y)}${eds}`;
              },
            },
          },
        },
        scales: {
          x: { ticks: { color: c.textSecondary, maxRotation: 0 }, grid: { display: false } },
          y: {
            position: "left",
            beginAtZero: true,
            title: { display: true, text: "Suma uczestników", color: c.textSecondary },
            ticks: { color: c.textSecondary },
            grid: { color: c.gridline },
          },
          y1: {
            position: "right",
            beginAtZero: true,
            title: { display: true, text: "Na edycję (śr. / med.)", color: c.textSecondary },
            ticks: { color: c.textSecondary },
            grid: { drawOnChartArea: false },
          },
        },
      },
    });
  }

  function drawMonthlyCombo(months) {
    const rows = (months || []).filter((row) => row.editions > 0);
    if (!rows.length) return;
    const maxTotal = Math.max(...rows.map((row) => row.starts));
    drawCombo(
      "chart-months-in-year",
      rows,
      rows.map((row) => row.label),
      { highlight: (row) => row.starts === maxTotal, median: false }
    );
  }

  function drawYearlyCombo(yearly, year) {
    const rows = yearly || [];
    if (!rows.length) return;
    drawCombo(
      "chart-yearly-attendance",
      rows,
      rows.map((row) => String(row.year)),
      { highlight: (row) => row.year === year, median: true }
    );
  }

  function renderMonthTable(months) {
    helpers.makeSortableTable(
      "table-months-in-year",
      (months || []).filter((row) => row.editions > 0),
      [
        { key: "full_label" },
        { key: "starts", render: (r) => fmtInt(r.starts) },
        { key: "editions", render: (r) => fmtInt(r.editions) },
        { key: "avg", render: (r) => fmtNum(r.avg) },
        { key: "median", render: (r) => fmtNum(r.median) },
      ]
    );
  }

  function renderYearlyTable(yearly) {
    helpers.makeSortableTable(
      "table-yearly-attendance",
      yearly || [],
      [
        { key: "year" },
        { key: "starts", render: (r) => fmtInt(r.starts) },
        { key: "editions", render: (r) => fmtInt(r.editions) },
        { key: "avg", render: (r) => fmtNum(r.avg) },
        { key: "median", render: (r) => fmtNum(r.median) },
        { key: "starts_yoy", render: (r) => `<span class="${helpers.trendClass(r.starts_yoy)}">${fmtPct(r.starts_yoy)}</span>` },
        { key: "avg_yoy", render: (r) => `<span class="${helpers.trendClass(r.avg_yoy)}">${fmtPct(r.avg_yoy)}</span>` },
      ],
      { collapseAfter: 15 }
    );
  }

  function buildHeatmapModel(cells, reportYear, reportMonth) {
    const byKey = new Map();
    (cells || []).forEach((cell) => {
      byKey.set(`${cell.year}-${cell.month}`, cell);
    });
    const years = [...new Set((cells || []).map((cell) => cell.year))].sort((a, b) => a - b);
    const dataCells = [];
    years.forEach((year) => {
      for (let month = 1; month <= 12; month += 1) {
        const raw = byKey.get(`${year}-${month}`);
        if (!raw || raw.starts == null) continue;
        const prev = byKey.get(`${year - 1}-${month}`);
        dataCells.push({
          year,
          month,
          month_label: `${MONTHS[month - 1]} ${year}`,
          sort_period: year * 100 + month,
          starts: raw.starts,
          editions: raw.editions,
          avg: raw.avg,
          yoy_total: prev && prev.starts != null ? yoyPct(raw.starts, prev.starts) : null,
          yoy_avg: prev && prev.avg != null ? yoyPct(raw.avg, prev.avg) : null,
        });
      }
    });
    for (let month = 1; month <= 12; month += 1) {
      const column = dataCells.filter((cell) => cell.month === month);
      const bestTotal = Math.max(...column.map((cell) => cell.starts), Number.NEGATIVE_INFINITY);
      const bestAvg = Math.max(...column.map((cell) => cell.avg), Number.NEGATIVE_INFINITY);
      const byTotal = column.slice().sort((a, b) => b.starts - a.starts || a.year - b.year);
      const byAvg = column.slice().sort((a, b) => b.avg - a.avg || a.year - b.year);
      column.forEach((cell) => {
        cell.is_best_total = cell.starts === bestTotal;
        cell.is_best_avg = cell.avg === bestAvg;
        cell.rank_total = byTotal.findIndex((item) => item.year === cell.year) + 1;
        cell.rank_avg = byAvg.findIndex((item) => item.year === cell.year) + 1;
        cell.rank_of = column.length;
        cell.column_best_total = bestTotal;
        cell.column_best_avg = bestAvg;
        cell.column_best_total_years = column.filter((item) => item.starts === bestTotal).map((item) => item.year);
        cell.column_best_avg_years = column.filter((item) => item.avg === bestAvg).map((item) => item.year);
        cell.is_report_month = cell.year === reportYear && cell.month === reportMonth;
      });
    }
    const last = dataCells[dataCells.length - 1] || null;
    return {
      years,
      byKey: new Map(dataCells.map((cell) => [`${cell.year}-${cell.month}`, cell])),
      dataCells,
      defaultSelection: last,
      scaleTotal: {
        min: Math.min(...dataCells.map((cell) => cell.starts)),
        max: Math.max(...dataCells.map((cell) => cell.starts)),
      },
      scaleAvg: {
        min: Math.min(...dataCells.map((cell) => cell.avg)),
        max: Math.max(...dataCells.map((cell) => cell.avg)),
      },
    };
  }

  function renderHeatmapGrid(gridId, model, metric) {
    const wrap = document.getElementById(gridId);
    if (!wrap || !model.dataCells.length) return;
    const scale = metric === "avg" ? model.scaleAvg : model.scaleTotal;
    const parts = ['<div class="heatmap-head heatmap-year" aria-hidden="true"></div>'];
    SHORT.forEach((label) => parts.push(`<div class="heatmap-head">${label}</div>`));
    model.years.forEach((year) => {
      parts.push(`<div class="heatmap-year">${year}</div>`);
      for (let month = 1; month <= 12; month += 1) {
        const cell = model.byKey.get(`${year}-${month}`);
        if (!cell) {
          parts.push('<div class="heatmap-cell" data-state="no_data">–</div>');
          continue;
        }
        const value = metric === "avg" ? cell.avg : cell.starts;
        const ratio = scale.max <= scale.min ? 0.5 : (value - scale.min) / (scale.max - scale.min);
        const color = heatColor(ratio);
        const classes = ["heatmap-cell"];
        if (cell.is_report_month) classes.push("heatmap-cell--report");
        if (cell.is_best_total) classes.push("heatmap-cell--record-total");
        if (cell.is_best_avg) classes.push("heatmap-cell--record-avg");
        const hint = [cell.is_best_total ? "rekord sumy" : "", cell.is_best_avg ? "rekord średniej" : ""]
          .filter(Boolean)
          .join(", ");
        parts.push(
          `<button type="button" class="${classes.join(" ")}" data-state="data" data-year="${year}" data-month="${month}" data-metric="${metric}" aria-label="${helpers.escapeHtml(cell.month_label)}${hint ? ", " + hint : ""}" style="background:${color.bg};color:${color.ink}">${metric === "avg" ? fmtNum(value) : fmtInt(value)}</button>`
        );
      }
    });
    wrap.innerHTML = parts.join("");
    wrap.querySelectorAll("button[data-state='data']").forEach((btn) => {
      btn.addEventListener("click", () => selectHeatmapCell(btn.dataset.metric, Number(btn.dataset.year), Number(btn.dataset.month)));
    });
  }

  function renderHeatmapLegend(legendId, scale, metric) {
    const el = document.getElementById(legendId);
    if (!el) return;
    const minLabel = metric === "avg" ? fmtNum(scale.min) : fmtInt(scale.min);
    const maxLabel = metric === "avg" ? fmtNum(scale.max) : fmtInt(scale.max);
    el.innerHTML = `
      <div class="heatmap-legend-bar" role="img" aria-label="Skala od ${minLabel} do ${maxLabel}"></div>
      <div>${minLabel} … ${maxLabel}</div>
      <ul class="heatmap-legend-notes">
        <li>Im ciemniejszy turkus, tym wyższa wartość (skala wyłącznie z miesięcy z edycjami).</li>
        <li><span class="heatmap-legend-swatch heatmap-cell--record-total" aria-hidden="true"></span> rekord sumy w danym miesiącu kalendarzowym.</li>
        <li><span class="heatmap-legend-swatch heatmap-cell--record-avg" aria-hidden="true"></span> rekord średniej na edycję w danym miesiącu kalendarzowym.</li>
        <li>Złoty obrys — ostatni miesiąc objęty tym widokiem.</li>
        <li>„–” — miesiąc bez edycji.</li>
      </ul>`;
  }

  function yoyHtml(pct) {
    if (pct == null) return "Brak danych";
    const cls = pct >= 0 ? "heatmap-yoy-up" : "heatmap-yoy-down";
    return `<span class="${cls}">${fmtPct(pct)}</span>`;
  }

  function renderHeatmapDetail(cell, metric) {
    const panel = document.getElementById("heatmap-detail");
    if (!panel || !cell) return;
    const rank = metric === "avg" ? cell.rank_avg : cell.rank_total;
    const bestVal = metric === "avg" ? cell.column_best_avg : cell.column_best_total;
    const bestYears = metric === "avg" ? cell.column_best_avg_years : cell.column_best_total_years;
    const yoy = metric === "avg" ? cell.yoy_avg : cell.yoy_total;
    panel.classList.add("heatmap-detail-card--open");
    panel.innerHTML = `
      <h3>${helpers.escapeHtml(cell.month_label)}</h3>
      <div class="heatmap-detail-grid">
        <div class="heatmap-detail-item"><span class="heatmap-detail-label">Suma uczestników</span><span class="heatmap-detail-value">${fmtInt(cell.starts)}</span></div>
        <div class="heatmap-detail-item"><span class="heatmap-detail-label">Liczba edycji</span><span class="heatmap-detail-value">${fmtInt(cell.editions)}</span></div>
        <div class="heatmap-detail-item"><span class="heatmap-detail-label">Średnia na edycję</span><span class="heatmap-detail-value">${fmtNum(cell.avg)}</span></div>
        <div class="heatmap-detail-item"><span class="heatmap-detail-label">Zmiana ${metric === "avg" ? "średniej" : "sumy"}</span><span class="heatmap-detail-value">${yoyHtml(yoy)} (r/r)</span></div>
        <div class="heatmap-detail-item"><span class="heatmap-detail-label">Miejsce w historii (${SHORT[cell.month - 1]})</span><span class="heatmap-detail-value">${rank}. miejsce na ${cell.rank_of}</span></div>
        <div class="heatmap-detail-item"><span class="heatmap-detail-label">Rekord ${SHORT[cell.month - 1]}</span><span class="heatmap-detail-value">${metric === "avg" ? fmtNum(bestVal) : fmtInt(bestVal)} (${bestYears.join(", ")})</span></div>
      </div>`;
  }

  function markSelection() {
    const sel = heatmapState.selection;
    document.querySelectorAll("#attendance-heatmaps .heatmap-cell[data-state='data']").forEach((el) => {
      el.classList.toggle(
        "heatmap-cell--selected",
        Number(el.dataset.year) === sel.year && Number(el.dataset.month) === sel.month
      );
    });
    document.querySelectorAll("#table-heatmap-total tbody tr, #table-heatmap-avg tbody tr").forEach((row) => {
      row.classList.toggle(
        "heatmap-row--selected",
        Number(row.dataset.year) === sel.year && Number(row.dataset.month) === sel.month
      );
    });
  }

  function selectHeatmapCell(metric, year, month) {
    const cell = heatmapState.model && heatmapState.model.byKey.get(`${year}-${month}`);
    if (!cell) return;
    heatmapState.selection = { metric, year, month };
    renderHeatmapDetail(cell, metric);
    markSelection();
  }

  function bindHeatmapTables() {
    ["table-heatmap-total", "table-heatmap-avg"].forEach((tableId) => {
      const table = document.getElementById(tableId);
      if (!table || table.dataset.bound === "1") return;
      table.dataset.bound = "1";
      table.addEventListener("click", (event) => {
        const row = event.target.closest("tbody tr");
        if (!row) return;
        selectHeatmapCell(tableId.endsWith("avg") ? "avg" : "total", Number(row.dataset.year), Number(row.dataset.month));
      });
    });
  }

  function renderHeatmapTables(model) {
    helpers.makeSortableTable(
      "table-heatmap-total",
      model.dataCells,
      [
        { key: "month_label" },
        { key: "year" },
        { key: "starts", render: (r) => fmtInt(r.starts) },
        { key: "editions", render: (r) => fmtInt(r.editions) },
        { key: "avg", render: (r) => fmtNum(r.avg) },
        { key: "rank_total", render: (r) => `${r.rank_total}/${r.rank_of}` },
        { key: "yoy_total", render: (r) => yoyHtml(r.yoy_total) },
      ],
      {
        collapseAfter: 15,
        rowAttrs: (row) => ` data-year="${row.year}" data-month="${row.month}"`,
      }
    );
    helpers.makeSortableTable(
      "table-heatmap-avg",
      model.dataCells,
      [
        { key: "month_label" },
        { key: "year" },
        { key: "avg", render: (r) => fmtNum(r.avg) },
        { key: "starts", render: (r) => fmtInt(r.starts) },
        { key: "editions", render: (r) => fmtInt(r.editions) },
        { key: "rank_avg", render: (r) => `${r.rank_avg}/${r.rank_of}` },
        { key: "yoy_avg", render: (r) => yoyHtml(r.yoy_avg) },
      ],
      {
        collapseAfter: 15,
        rowAttrs: (row) => ` data-year="${row.year}" data-month="${row.month}"`,
      }
    );
    bindHeatmapTables();
  }

  function renderHeatmaps(cells, reportYear, reportMonth, fillTables) {
    if (!document.getElementById("heatmap-total")) return;
    const model = buildHeatmapModel(cells, reportYear, reportMonth);
    heatmapState.model = model;
    renderHeatmapGrid("heatmap-total", model, "total");
    renderHeatmapGrid("heatmap-avg", model, "avg");
    renderHeatmapLegend("heatmap-legend-total", model.scaleTotal, "total");
    renderHeatmapLegend("heatmap-legend-avg", model.scaleAvg, "avg");
    if (fillTables) renderHeatmapTables(model);
    const selected = heatmapState.selection.year
      ? model.byKey.get(`${heatmapState.selection.year}-${heatmapState.selection.month}`)
      : model.defaultSelection;
    if (selected) {
      selectHeatmapCell(heatmapState.selection.metric || "total", selected.year, selected.month);
    }
  }

  function renderHistoria(data) {
    drawMonthlyCombo(data.months);
    drawYearlyCombo(data.yearly, data.year);
    renderMonthTable(data.months);
    renderYearlyTable(data.yearly);
    const root = document.getElementById("cumulative-trend-explorer");
    if (root && window.CumulativeTrendChart) {
      CumulativeTrendChart.mount(root, data.monthly_cumulative, {
        year: data.year,
        report_month: data.report_month,
      });
    }
    renderHeatmaps(data.heatmap || data.months || [], data.year, data.report_month, true);
  }

  function redrawHistoria(data) {
    drawMonthlyCombo(data.months);
    drawYearlyCombo(data.yearly, data.year);
    const root = document.getElementById("cumulative-trend-explorer");
    if (root && window.CumulativeTrendChart) {
      CumulativeTrendChart.mount(root, data.monthly_cumulative, {
        year: data.year,
        report_month: data.report_month,
      });
    }
    renderHeatmaps(data.heatmap || data.months || [], data.year, data.report_month, false);
  }

  window.AttendanceCharts = {
    bind,
    drawYearlyCombo,
    renderHeatmaps,
    renderHistoria,
    redrawHistoria,
  };
})();
