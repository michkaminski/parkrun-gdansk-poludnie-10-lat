(function (global) {
  "use strict";

  let d = null;

  function deps() {
    if (!d) throw new Error("initAttendanceAnalytics() not called");
    return d;
  }

  const HEATMAP_RGB_LO = { r: 230, g: 247, b: 239 };
  const HEATMAP_RGB_HI = { r: 13, g: 107, b: 92 };

  const ATTENDANCE_COMBO_LABELS_PARTICIPANT = {
    barSum: "Suma uczestników",
    ySum: "Suma uczestników",
    tooltipSum: "Suma",
  };

  const ATTENDANCE_COMBO_LABELS_VOLUNTEER = {
    barSum: "Suma slotów wolontariatu",
    ySum: "Suma slotów wolontariatu",
    tooltipSum: "Suma",
  };

  const heatmapParticipantState = { cache: null, selection: { metric: "total", year: null, month: null } };
  const heatmapVolunteerState = { cache: null, selection: { metric: "total", year: null, month: null } };

  const HEATMAP_UI_PARTICIPANT = {
    sectionId: "attendance-heatmaps",
    totalGrid: "heatmap-total",
    avgGrid: "heatmap-avg",
    legendTotal: "heatmap-legend-total",
    legendAvg: "heatmap-legend-avg",
    tableTotal: "table-heatmap-total",
    tableAvg: "table-heatmap-avg",
    detailId: "heatmap-detail",
    state: heatmapParticipantState,
    copy: {
      sumNoun: "uczestników",
      sumDetail: "Suma uczestników",
      recordTotal: "rekord sumy uczestników w danym miesiącu kalendarzowym (remisy)",
      recordAvg: "rekord średniej na edycję w danym miesiącu kalendarzowym (remisy)",
      yoyMetricTotal: "sumy uczestników",
      yoyMetricAvg: "średniej na edycję",
      reportMonthNote: "miesiąc tego raportu",
    },
  };

  const HEATMAP_UI_VOLUNTEER = {
    sectionId: "volunteer-attendance-heatmaps",
    totalGrid: "heatmap-volunteer-total",
    avgGrid: "heatmap-volunteer-avg",
    legendTotal: "heatmap-volunteer-legend-total",
    legendAvg: "heatmap-volunteer-legend-avg",
    tableTotal: "table-heatmap-volunteer-total",
    tableAvg: "table-heatmap-volunteer-avg",
    detailId: "volunteer-heatmap-detail",
    state: heatmapVolunteerState,
    copy: {
      sumNoun: "slotów wolontariatu",
      sumDetail: "Suma slotów wolontariatu",
      recordTotal: "rekord sumy slotów wolontariatu w danym miesiącu kalendarzowym (remisy)",
      recordAvg: "rekord średniej wolontariatu na edycję w danym miesiącu kalendarzowym (remisy)",
      yoyMetricTotal: "sumy slotów wolontariatu",
      yoyMetricAvg: "średniej wolontariatu na edycję",
      reportMonthNote: "ostatni miesiąc objęty rocznikiem",
    },
  };

  function avgPerEditionFromMonth(m) {
    if (typeof m.avg_per_edition === "number") return m.avg_per_edition;
    const n = m.editions_count;
    if (n > 0 && typeof m.total_participants === "number") {
      return Math.round((m.total_participants / n) * 10) / 10;
    }
    return null;
  }

  function medianPerEditionFromMonth(m) {
    if (typeof m.median_per_edition === "number") return m.median_per_edition;
    return null;
  }

  function renderAttendanceComboChart(canvasId, chartKey, slice, meta, labels, options) {
    const { charts, destroyChart, cssVar, numberFmt } = deps();
    const opts = options || {};
    const highlightBar =
      opts.highlightBar || ((m) => m.year === meta.year && m.month === meta.month);
    const tooltipTitle = opts.tooltipTitle || ((m) => m.month_label || "");
    const ctx = document.getElementById(canvasId);
    if (!ctx || typeof Chart === "undefined" || !slice?.length) return;
    destroyChart(chartKey);

    const values = slice.map((m) => m.total_participants);
    const avgValues = slice.map(avgPerEditionFromMonth);
    const medianValues = slice.map(medianPerEditionFromMonth);
    const hasAvgLine = avgValues.some((v) => v != null);
    const hasMedianLine = medianValues.some((v) => v != null);

    const gridline = cssVar("--gridline");
    const textMuted = cssVar("--text-muted");
    const seriesColor = cssVar("--series-1");
    const series2 = cssVar("--series-2");
    const series3 = cssVar("--series-3");
    const goldColor = cssVar("--brand-gold");
    const bgColors = opts.barColors
      ? slice.map(opts.barColors)
      : slice.map((m) => (highlightBar(m) ? goldColor : seriesColor));

    const labelSet = opts.labels || {};
    const barSumLabel = labelSet.barSum || "Suma uczestników";
    const ySumTitle = labelSet.ySum || "Suma uczestników";
    const tooltipSumPrefix = labelSet.tooltipSum || "Suma";

    const datasets = [
      {
        type: "bar",
        label: barSumLabel,
        data: values,
        backgroundColor: bgColors,
        borderRadius: 4,
        maxBarThickness: 40,
        yAxisID: "y",
        order: 3,
      },
    ];
    if (hasAvgLine) {
      datasets.push({
        type: "line",
        label: "Średnia na edycję",
        data: avgValues,
        borderColor: series2,
        backgroundColor: series2,
        borderWidth: 2.5,
        pointRadius: 4,
        pointHoverRadius: 6,
        pointBackgroundColor: cssVar("--surface-1") || "#fcfcfb",
        pointBorderColor: series2,
        pointBorderWidth: 2,
        tension: 0.25,
        yAxisID: "y1",
        order: 1,
      });
    }
    if (opts.medianLine !== false && hasMedianLine) {
      datasets.push({
        type: "line",
        label: "Mediana na edycję",
        data: medianValues,
        borderColor: series3,
        backgroundColor: series3,
        borderWidth: 2.5,
        borderDash: [6, 4],
        pointRadius: 4,
        pointHoverRadius: 6,
        pointBackgroundColor: cssVar("--surface-1") || "#fcfcfb",
        pointBorderColor: series3,
        pointBorderWidth: 2,
        tension: 0.25,
        yAxisID: "y1",
        order: 2,
      });
    }

    const hasRightAxis = hasAvgLine || (opts.medianLine !== false && hasMedianLine);
    charts[chartKey] = new Chart(ctx, {
      type: "bar",
      data: { labels, datasets },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: { mode: "index", intersect: false },
        plugins: {
          legend: {
            display: hasRightAxis,
            position: "top",
            align: "end",
            labels: { color: textMuted, boxWidth: 12, padding: 14, font: { size: 11 } },
          },
          tooltip: {
            callbacks: {
              title: (items) => {
                const i = items[0]?.dataIndex;
                return i >= 0 ? tooltipTitle(slice[i]) : "";
              },
              label: (item) => {
                const i = item.dataIndex;
                const eds = slice[i]?.editions_count;
                const edsNote = eds != null ? ` (${eds} ed.)` : "";
                if (item.dataset.yAxisID === "y1") {
                  const prefix =
                    item.dataset.label === "Mediana na edycję" ? "Mediana na edycję" : "Średnia na edycję";
                  return `${prefix}: ${numberFmt.format(item.parsed.y)}${edsNote}`;
                }
                return `${tooltipSumPrefix}: ${numberFmt.format(item.parsed.y)}${edsNote}`;
              },
            },
          },
        },
        scales: {
          x: {
            grid: { display: false },
            ticks: { color: textMuted, maxRotation: 0, autoSkip: false },
          },
          y: {
            position: "left",
            title: {
              display: true,
              text: ySumTitle,
              color: textMuted,
              font: { size: 11, weight: "500" },
            },
            grid: { color: gridline, drawTicks: false },
            ticks: { color: textMuted },
            beginAtZero: true,
          },
          y1: {
            position: "right",
            display: hasRightAxis,
            title: {
              display: true,
              text: "Na edycję (śr. / med.)",
              color: textMuted,
              font: { size: 11, weight: "500" },
            },
            grid: { drawOnChartArea: false },
            ticks: { color: textMuted },
            beginAtZero: true,
          },
        },
      },
    });
  }

  function formatHeatmapMetric(metric, value) {
    const { numberFmt } = deps();
    if (value == null) return "–";
    if (metric === "total") return numberFmt.format(Math.round(value));
    return Number(value).toFixed(1).replace(".", ",");
  }

  function heatmapYoyCell(pct) {
    if (pct == null) return "Brak danych";
    const cls = pct >= 0 ? "heatmap-yoy-up" : "heatmap-yoy-down";
    const sign = pct > 0 ? "+" : "";
    return `<span class="${cls}">${sign}${pct.toLocaleString("pl-PL")}&nbsp;%</span>`;
  }

  function heatmapRatio(value, min, max) {
    if (max <= min) return 0.5;
    return (value - min) / (max - min);
  }

  function heatmapBg(ratio) {
    const t = Math.max(0, Math.min(1, ratio));
    const r = Math.round(HEATMAP_RGB_LO.r + (HEATMAP_RGB_HI.r - HEATMAP_RGB_LO.r) * t);
    const g = Math.round(HEATMAP_RGB_LO.g + (HEATMAP_RGB_HI.g - HEATMAP_RGB_LO.g) * t);
    const b = Math.round(HEATMAP_RGB_LO.b + (HEATMAP_RGB_HI.b - HEATMAP_RGB_LO.b) * t);
    return `rgb(${r}, ${g}, ${b})`;
  }

  function heatmapInk(ratio) {
    return ratio > 0.52 ? "#ffffff" : "#0b0b0b";
  }

  function findHeatmapDataCell(model, year, month) {
    const row = model.rows.find((r) => r.year === year);
    const cell = row?.cells[month - 1];
    return cell?.state === "data" ? cell : null;
  }

  function renderYearlyAttendanceTable(yearlyAttendance, tableId) {
    const { makeSortableTable } = deps();
    if (!yearlyAttendance?.length) return;
    const avgRender = (r) => formatHeatmapMetric("avg", r.avg_per_edition);
    const medianRender = (r) => formatHeatmapMetric("avg", r.median_per_edition);
    makeSortableTable(
      tableId || "table-yearly-attendance",
      yearlyAttendance,
      [
        { key: "year" },
        { key: "total_participants", render: (r) => deps().numberFmt.format(r.total_participants) },
        { key: "editions_count" },
        { key: "avg_per_edition", render: avgRender },
        { key: "median_per_edition", render: medianRender },
        { key: "yoy_total_pct", render: (r) => heatmapYoyCell(r.yoy_total_pct) },
        { key: "yoy_avg_pct", render: (r) => heatmapYoyCell(r.yoy_avg_pct) },
      ],
      { collapseAfter: 15 }
    );
  }

  function renderLast12MonthsChart(monthlyCumulative, meta, chartOpts) {
    if (!monthlyCumulative?.length) return;
    const { SHORT_MONTH_PL } = deps();
    const opts = chartOpts || {};
    const slice = monthlyCumulative.slice(-12);
    const labels = slice.map((m) => `${SHORT_MONTH_PL[m.month - 1]} ${String(m.year).slice(-2)}`);
    renderAttendanceComboChart(
      opts.canvasId || "chart-last-12-months",
      opts.chartKey || "last12",
      slice,
      meta,
      labels,
      { labels: opts.comboLabels || ATTENDANCE_COMBO_LABELS_PARTICIPANT }
    );
  }

  function renderYearlyAttendanceChart(yearlyAttendance, meta, chartOpts) {
    if (!yearlyAttendance?.length) return;
    const opts = chartOpts || {};
    const labels = yearlyAttendance.map((y) => String(y.year));
    renderAttendanceComboChart(
      opts.canvasId || "chart-yearly-attendance",
      opts.chartKey || "yearlyAttendance",
      yearlyAttendance,
      meta,
      labels,
      {
        highlightBar: (m) => m.year === meta.year,
        tooltipTitle: (m) => m.month_label || `Rok ${m.year}`,
        labels: opts.comboLabels || ATTENDANCE_COMBO_LABELS_PARTICIPANT,
        medianLine: true,
      }
    );
    renderYearlyAttendanceTable(yearlyAttendance, opts.tableId || "table-yearly-attendance");
  }

  function updateHeatmapSelectionClasses(ui) {
    const section = document.getElementById(ui.sectionId);
    if (!section) return;
    const sel = ui.state.selection;
    section.querySelectorAll(".heatmap-cell[data-state='data']").forEach((el) => {
      const y = Number(el.dataset.year);
      const m = Number(el.dataset.month);
      el.classList.toggle("heatmap-cell--selected", sel.year === y && sel.month === m);
    });
  }

  function renderHeatmapDetailPanel(cell, metric, ui) {
    const { escapeHtml } = deps();
    const panel = document.getElementById(ui.detailId);
    if (!panel || !cell) return;
    const copy = ui.copy;
    const SHORT_MONTH_PL = deps().SHORT_MONTH_PL;
    const yoy = metric === "avg" ? cell.yoy_avg_pct : cell.yoy_total_pct;
    const rank = metric === "avg" ? cell.rank_avg : cell.rank_total;
    const rankOf = metric === "avg" ? cell.rank_avg_of : cell.rank_total_of;
    const bestVal = metric === "avg" ? cell.column_best_avg : cell.column_best_total;
    const bestYears = metric === "avg" ? cell.column_best_avg_years : cell.column_best_total_years;
    const metricLabel = metric === "avg" ? copy.yoyMetricAvg : copy.yoyMetricTotal;
    let yoyHtml = "Brak danych";
    if (yoy != null) {
      const cls = yoy >= 0 ? "heatmap-yoy-up" : "heatmap-yoy-down";
      const sign = yoy > 0 ? "+" : "";
      yoyHtml = `<span class="${cls}">${sign}${yoy.toLocaleString("pl-PL")}&nbsp;%</span> (r/r)`;
    }
    const rankText =
      rank != null ? `${rank}. miejsce na ${rankOf} (${SHORT_MONTH_PL[cell.month - 1]} w historii)` : "–";
    const bestYearsText = bestYears?.length ? bestYears.join(", ") : "–";
    panel.classList.add("heatmap-detail-card--open");
    panel.innerHTML = `
      <h3>${escapeHtml(cell.month_label)}</h3>
      <div class="heatmap-detail-grid">
        <div class="heatmap-detail-item">
          <span class="heatmap-detail-label">${escapeHtml(copy.sumDetail)}</span>
          <span class="heatmap-detail-value">${formatHeatmapMetric("total", cell.total_participants)}</span>
        </div>
        <div class="heatmap-detail-item">
          <span class="heatmap-detail-label">Liczba edycji</span>
          <span class="heatmap-detail-value">${deps().numberFmt.format(cell.editions_count)}</span>
        </div>
        <div class="heatmap-detail-item">
          <span class="heatmap-detail-label">Średnia na edycję</span>
          <span class="heatmap-detail-value">${formatHeatmapMetric("avg", cell.avg_per_edition)}</span>
        </div>
        <div class="heatmap-detail-item">
          <span class="heatmap-detail-label">Zmiana ${escapeHtml(metricLabel)}</span>
          <span class="heatmap-detail-value">${yoyHtml}</span>
        </div>
        <div class="heatmap-detail-item">
          <span class="heatmap-detail-label">Miejsce w historii (${SHORT_MONTH_PL[cell.month - 1]})</span>
          <span class="heatmap-detail-value">${escapeHtml(rankText)}</span>
        </div>
        <div class="heatmap-detail-item">
          <span class="heatmap-detail-label">Rekord ${SHORT_MONTH_PL[cell.month - 1]} (${metric === "avg" ? "śr." : "suma"})</span>
          <span class="heatmap-detail-value">${formatHeatmapMetric(metric, bestVal)} (${escapeHtml(bestYearsText)})</span>
        </div>
      </div>`;
  }

  function selectHeatmapCell(ui, metric, year, month) {
    const model = ui.state.cache;
    if (!model) return;
    const cell = findHeatmapDataCell(model, year, month);
    if (!cell) return;
    ui.state.selection = { metric, year, month };
    renderHeatmapDetailPanel(cell, metric, ui);
    updateHeatmapSelectionClasses(ui);
    const section = document.getElementById(ui.sectionId);
    section?.querySelectorAll(".heatmap-table-card tbody tr").forEach((tr) => {
      tr.classList.toggle(
        "heatmap-row--selected",
        Number(tr.dataset.year) === year && Number(tr.dataset.month) === month
      );
    });
  }

  function heatmapTableRows(model) {
    const rows = [];
    if (!model?.rows) return rows;
    model.rows.forEach((r) => {
      r.cells.forEach((cell, idx) => {
        if (cell.state !== "data") return;
        const calMonth = idx + 1;
        rows.push({
          year: r.year,
          month: calMonth,
          month_label: cell.month_label,
          sort_period: r.year * 100 + calMonth,
          total_participants: cell.total_participants,
          editions_count: cell.editions_count,
          avg_per_edition: cell.avg_per_edition,
          rank_total: cell.rank_total,
          rank_avg: cell.rank_avg,
          yoy_total_pct: cell.yoy_total_pct,
          yoy_avg_pct: cell.yoy_avg_pct,
        });
      });
    });
    return rows;
  }

  function bindHeatmapTableRows(tableId, metric, ui) {
    const table = document.getElementById(tableId);
    if (!table) return;
    table.querySelector("tbody")?.addEventListener("click", (ev) => {
      const tr = ev.target.closest("tr[data-year]");
      if (!tr) return;
      selectHeatmapCell(ui, metric, Number(tr.dataset.year), Number(tr.dataset.month));
    });
  }

  function renderHeatmapTables(model, ui) {
    const { makeSortableTable } = deps();
    const rows = heatmapTableRows(model);
    const rankTotalRender = (r) => (r.rank_total != null ? `${r.rank_total}.` : "–");
    const rankAvgRender = (r) => (r.rank_avg != null ? `${r.rank_avg}.` : "–");
    const avgRender = (r) => formatHeatmapMetric("avg", r.avg_per_edition);
    const heatmapRowAttrs = (r) => ({ year: r.year, month: r.month });

    makeSortableTable(
      ui.tableTotal,
      rows,
      [
        { key: "month_label" },
        { key: "year" },
        { key: "total_participants", render: (r) => deps().numberFmt.format(r.total_participants) },
        { key: "editions_count" },
        { key: "avg_per_edition", render: avgRender },
        { key: "rank_total", render: rankTotalRender },
        { key: "yoy_total_pct", render: (r) => heatmapYoyCell(r.yoy_total_pct) },
      ],
      { collapseAfter: 15, rowAttrs: heatmapRowAttrs }
    );

    makeSortableTable(
      ui.tableAvg,
      rows,
      [
        { key: "month_label" },
        { key: "year" },
        { key: "avg_per_edition", render: avgRender },
        { key: "total_participants", render: (r) => deps().numberFmt.format(r.total_participants) },
        { key: "editions_count" },
        { key: "rank_avg", render: rankAvgRender },
        { key: "yoy_avg_pct", render: (r) => heatmapYoyCell(r.yoy_avg_pct) },
      ],
      { collapseAfter: 15, rowAttrs: heatmapRowAttrs }
    );

    bindHeatmapTableRows(ui.tableTotal, "total", ui);
    bindHeatmapTableRows(ui.tableAvg, "avg", ui);
  }

  function renderHeatmapLegend(legendId, scale, metric, ui) {
    const { escapeHtml } = deps();
    const el = document.getElementById(legendId);
    if (!el || !scale) return;
    const copy = ui.copy;
    const minLabel = formatHeatmapMetric(metric, scale.min);
    const maxLabel = formatHeatmapMetric(metric, scale.max);
    const reportNote = copy.reportMonthNote || "miesiąc tego raportu";
    el.innerHTML = `
      <div class="heatmap-legend-bar" role="img" aria-label="Skala od ${minLabel} do ${maxLabel}"></div>
      <div>${minLabel} … ${maxLabel}</div>
      <ul class="heatmap-legend-notes">
        <li>Im ciemniejszy turkus, tym wyższa wartość (skala wyłącznie z miesięcy z edycjami).</li>
        <li><span class="heatmap-legend-swatch heatmap-cell--record-total" aria-hidden="true"></span> ${escapeHtml(copy.recordTotal)}.</li>
        <li><span class="heatmap-legend-swatch heatmap-cell--record-avg" aria-hidden="true"></span> ${escapeHtml(copy.recordAvg)}.</li>
        <li>Złoty obrys — ${escapeHtml(reportNote)}.</li>
        <li>„–” — miesiąc bez edycji; puste pole — miesiąc po dacie tego raportu.</li>
      </ul>`;
  }

  function renderHeatmapGrid(gridId, model, metric, ui) {
    const { escapeHtml } = deps();
    const wrap = document.getElementById(gridId);
    if (!wrap || !model?.rows?.length) return;
    const scale = model.scale[metric];
    const valueKey = metric === "avg" ? "avg_per_edition" : "total_participants";
    const labels = model.month_labels_short || deps().SHORT_MONTH_PL;
    const parts = ['<div class="heatmap-head heatmap-year" aria-hidden="true"></div>'];
    labels.forEach((lab) => {
      parts.push(`<div class="heatmap-head">${escapeHtml(lab)}</div>`);
    });
    model.rows.forEach((row) => {
      parts.push(`<div class="heatmap-year">${row.year}</div>`);
      row.cells.forEach((cell, idx) => {
        const month = idx + 1;
        if (cell.state === "future") {
          parts.push('<div class="heatmap-cell" data-state="future" aria-hidden="true"></div>');
          return;
        }
        if (cell.state === "no_data") {
          parts.push('<div class="heatmap-cell" data-state="no_data">–</div>');
          return;
        }
        const v = cell[valueKey];
        const ratio = heatmapRatio(v, scale.min, scale.max);
        const classes = ["heatmap-cell"];
        if (cell.is_report_month) classes.push("heatmap-cell--report");
        if (cell.is_best_total_month_column) classes.push("heatmap-cell--record-total");
        if (cell.is_best_avg_month_column) classes.push("heatmap-cell--record-avg");
        const recordHint = [
          cell.is_best_total_month_column ? "rekord sumy" : "",
          cell.is_best_avg_month_column ? "rekord średniej" : "",
        ]
          .filter(Boolean)
          .join(", ");
        const aria = recordHint ? `, ${recordHint}` : "";
        parts.push(
          `<button type="button" class="${classes.join(" ")}" data-state="data" data-year="${row.year}" data-month="${month}" data-metric="${metric}" aria-label="${escapeHtml(cell.month_label)}${aria}" style="background:${heatmapBg(ratio)};color:${heatmapInk(ratio)}">${formatHeatmapMetric(metric, v)}</button>`
        );
      });
    });
    wrap.innerHTML = parts.join("");
    wrap.querySelectorAll("button[data-state='data']").forEach((btn) => {
      const y = Number(btn.dataset.year);
      const m = Number(btn.dataset.month);
      const met = btn.dataset.metric;
      btn.addEventListener("click", () => selectHeatmapCell(ui, met, y, m));
    });
  }

  function renderAttendanceHeatmaps(model, ui) {
    const config = ui || HEATMAP_UI_PARTICIPANT;
    const section = document.getElementById(config.sectionId);
    if (!section || !model?.rows?.length) return;
    const detailEl = document.getElementById(config.detailId);
    if (detailEl) {
      detailEl.innerHTML = "";
      detailEl.classList.remove("heatmap-detail-card--open");
    }
    config.state.cache = model;
    renderHeatmapGrid(config.totalGrid, model, "total", config);
    renderHeatmapGrid(config.avgGrid, model, "avg", config);
    renderHeatmapLegend(config.legendTotal, model.scale.total, "total", config);
    renderHeatmapLegend(config.legendAvg, model.scale.avg, "avg", config);
    renderHeatmapTables(model, config);
    const def = model.default_selection;
    if (def?.year && def?.month) {
      selectHeatmapCell(config, "total", def.year, def.month);
    }
  }

  function initAttendanceAnalytics(ad) {
    d = ad;
  }

  global.initAttendanceAnalytics = initAttendanceAnalytics;
  global.AttendanceAnalytics = {
    renderAttendanceComboChart,
    renderLast12MonthsChart,
    renderYearlyAttendanceChart,
    renderAttendanceHeatmaps,
    formatHeatmapMetric,
    heatmapYoyCell,
    ATTENDANCE_COMBO_LABELS_PARTICIPANT,
    ATTENDANCE_COMBO_LABELS_VOLUNTEER,
    HEATMAP_UI_PARTICIPANT,
    HEATMAP_UI_VOLUNTEER,
  };
})(typeof window !== "undefined" ? window : globalThis);