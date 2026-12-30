(function () {
  "use strict";

  let helpers = null;

  function bind(nextHelpers) {
    helpers = nextHelpers;
  }

  function parseTimeToSeconds(value) {
    if (!value || value === "–") return null;
    const parts = String(value)
      .trim()
      .split(":")
      .map((part) => parseInt(part, 10));
    if (parts.some((part) => Number.isNaN(part))) return null;
    if (parts.length === 2) return parts[0] * 60 + parts[1];
    if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
    return null;
  }

  function enrichByAttendanceAndTimes(rows, valueKey, maleSeconds, femaleSeconds) {
    if (!rows || !rows.length) return [];
    const maxAtt = Math.max(...rows.map((row) => row[valueKey] ?? 0));
    let minM = Infinity;
    let minF = Infinity;
    rows.forEach((row) => {
      const male = maleSeconds(row);
      const female = femaleSeconds(row);
      if (male != null) minM = Math.min(minM, male);
      if (female != null) minF = Math.min(minF, female);
    });
    return rows.map((row) => {
      const male = maleSeconds(row);
      const female = femaleSeconds(row);
      return {
        ...row,
        _peakAttendance: (row[valueKey] ?? 0) === maxAtt && maxAtt > 0,
        _bestTimeM: male != null && male === minM,
        _bestTimeF: female != null && female === minF,
      };
    });
  }

  function enrichEditions(editions) {
    return enrichByAttendanceAndTimes(
      editions,
      "finishers",
      (row) => row.first_male_seconds ?? parseTimeToSeconds(row.first_male_time),
      (row) => row.first_female_seconds ?? parseTimeToSeconds(row.first_female_time)
    );
  }

  function enrichDays(days) {
    return enrichByAttendanceAndTimes(
      days,
      "starts",
      (row) => row.best_m_seconds ?? parseTimeToSeconds(row.best_m_time),
      (row) => row.best_f_seconds ?? parseTimeToSeconds(row.best_f_time)
    );
  }

  function enrichLocations(ranking) {
    if (!ranking || !ranking.length) return [];
    const maxStarts = Math.max(...ranking.map((row) => row.starts ?? 0));
    const maxPeak = Math.max(...ranking.map((row) => row.max_p ?? 0));
    let minM = Infinity;
    let minF = Infinity;
    ranking.forEach((row) => {
      if (row.best_m_seconds != null) minM = Math.min(minM, row.best_m_seconds);
      if (row.best_f_seconds != null) minF = Math.min(minF, row.best_f_seconds);
    });
    return ranking.map((row) => ({
      ...row,
      _topStarts: (row.starts ?? 0) === maxStarts && maxStarts > 0,
      _peakAttendance: (row.max_p ?? 0) === maxPeak && maxPeak > 0,
      _bestTimeM: row.best_m_seconds != null && row.best_m_seconds === minM,
      _bestTimeF: row.best_f_seconds != null && row.best_f_seconds === minF,
    }));
  }

  function barColor(row, colors) {
    if (row._peakAttendance) return colors.gold;
    if (row._bestTimeM && row._bestTimeF) return colors.bestBoth;
    if (row._bestTimeM) return colors.bestM;
    if (row._bestTimeF) return colors.bestF;
    return colors.base;
  }

  function drawChart(canvasId, rows, options) {
    const canvas = document.getElementById(canvasId);
    if (!canvas || typeof Chart === "undefined" || !rows.length || !helpers) return;
    const wrap = canvas.closest(".editions-year-chart-wrap");
    if (wrap) wrap.style.height = "280px";
    const muted = helpers.cssVar("--text-muted") || helpers.cssVar("--text-secondary");
    const grid = helpers.cssVar("--gridline");
    const colors = {
      base: helpers.cssVar("--series-1"),
      gold: helpers.cssVar("--brand-gold"),
      bestM: helpers.cssVar("--brand-teal"),
      bestF: helpers.cssVar("--series-2"),
      bestBoth: helpers.cssVar("--brand-teal"),
    };
    const values = rows.map((row) => row[options.valueKey]);
    const total = values.reduce((sum, value) => sum + (value ?? 0), 0);
    const yearAvg = Math.round((total / rows.length) * 10) / 10;
    const avgLineColor = helpers.cssVar("--series-3") || helpers.cssVar("--text-secondary");
    const avgLabel = `${options.avgLabel} (${yearAvg.toLocaleString("pl-PL")})`;
    helpers.makeChart(canvasId, {
      type: "bar",
      data: {
        labels: rows.map((row) => options.label(row)),
        datasets: [
          {
            type: "bar",
            label: options.barLabel,
            data: values,
            backgroundColor: rows.map((row) => barColor(row, colors)),
            borderRadius: 3,
            maxBarThickness: options.maxBarThickness || 14,
            order: 2,
          },
          {
            type: "line",
            label: avgLabel,
            data: rows.map(() => yearAvg),
            borderColor: avgLineColor,
            backgroundColor: avgLineColor,
            borderWidth: 2.5,
            borderDash: [7, 5],
            pointRadius: 0,
            pointHitRadius: 8,
            tension: 0,
            order: 1,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: {
            display: true,
            position: "top",
            align: "end",
            labels: {
              color: muted,
              font: { size: 11, weight: "600" },
              filter: (item) => item.datasetIndex === 1,
              boxWidth: 28,
              boxHeight: 0,
              generateLabels(chart) {
                const dataset = chart.data.datasets[1];
                return [
                  {
                    text: dataset?.label || avgLabel,
                    fillStyle: "transparent",
                    strokeStyle: avgLineColor,
                    lineWidth: 2.5,
                    lineDash: [7, 5],
                    hidden: false,
                    datasetIndex: 1,
                  },
                ];
              },
            },
          },
          tooltip: {
            callbacks: {
              title: (items) => {
                const index = items[0]?.dataIndex ?? 0;
                return options.tooltipTitle(rows[index]);
              },
              label: (ctx) => {
                if (ctx.datasetIndex === 1) {
                  return `${options.avgLabel}: ${yearAvg.toLocaleString("pl-PL")}`;
                }
                const row = rows[ctx.dataIndex];
                return options.tooltipLines(row, ctx.parsed.y ?? 0);
              },
            },
          },
        },
        scales: {
          x: {
            ticks: { color: muted, maxRotation: 90, minRotation: 45, autoSkip: true, maxTicksLimit: 28 },
            grid: { display: false },
          },
          y: {
            beginAtZero: true,
            grid: { color: grid },
            ticks: { color: muted },
          },
        },
      },
    });
  }

  function editionRefs(rows) {
    return rows
      .map((row) => `#${row.edition}`)
      .sort((a, b) => parseInt(a.slice(1), 10) - parseInt(b.slice(1), 10))
      .join(", ");
  }

  function medianOfNumbers(values) {
    if (!values.length) return null;
    const sorted = values.slice().sort((a, b) => a - b);
    const mid = Math.floor(sorted.length / 2);
    if (sorted.length % 2 === 0) return (sorted[mid - 1] + sorted[mid]) / 2;
    return sorted[mid];
  }

  function renderSummary(rows, options) {
    const root = document.getElementById("editions-table-summary");
    const kpiRoot = document.getElementById("editions-table-summary-kpi");
    const notesRoot = document.getElementById("editions-table-summary-notes");
    if (!root || !kpiRoot || !notesRoot || !helpers) return;
    if (!rows.length) {
      root.hidden = true;
      return;
    }
    const counts = rows.map((row) => row.finishers ?? 0);
    const vols = rows.map((row) => row.volunteers ?? 0);
    const totalP = counts.reduce((sum, value) => sum + value, 0);
    const totalVol = vols.reduce((sum, value) => sum + value, 0);
    const avgAtt = Math.round((totalP / rows.length) * 10) / 10;
    const minAtt = Math.min(...counts);
    const maxAtt = Math.max(...counts);
    const medAtt = medianOfNumbers(counts);
    const medAttRounded = medAtt != null ? Math.round(medAtt * 10) / 10 : null;
    const minVol = Math.min(...vols);
    const maxVol = Math.max(...vols);
    const avgVol = Math.round((totalVol / rows.length) * 10) / 10;
    const peaks = rows.filter((row) => row._peakAttendance);
    const lows = rows.filter((row) => (row.finishers ?? 0) === minAtt);
    const bestMRows = rows.filter((row) => row._bestTimeM && row.first_male_time);
    const bestFRows = rows.filter((row) => row._bestTimeF && row.first_female_time);
    const aboveAvg = rows.filter((row) => (row.finishers ?? 0) > avgAtt).length;
    const belowAvg = rows.filter((row) => (row.finishers ?? 0) < avgAtt).length;
    const onAvg = rows.length - aboveAvg - belowAvg;
    const tiles = [
      { label: "Suma ukończonych biegów", value: helpers.fmtInt(totalP) },
      { label: "Średnia na edycję", value: helpers.fmtNum(avgAtt) },
      { label: "Mediana frekwencji", value: medAttRounded != null ? helpers.fmtNum(medAttRounded) : "–" },
      { label: "Min. / maks. osób", value: `${helpers.fmtInt(minAtt)} / ${helpers.fmtInt(maxAtt)}` },
      { label: "Wolontariusze łącznie", value: helpers.fmtInt(totalVol) },
      { label: "Śr. wolontariuszy / ed.", value: helpers.fmtNum(avgVol) },
    ];
    kpiRoot.innerHTML = tiles
      .map(
        (tile) =>
          `<div class="kpi-tile"><span class="kpi-value">${helpers.escapeHtml(String(tile.value))}</span><span class="kpi-label">${helpers.escapeHtml(tile.label)}</span></div>`
      )
      .join("");
    const notes = [];
    notes.push(
      `Frekwencja: ${aboveAvg} edycji powyżej średniej (${helpers.fmtNum(avgAtt)}), ` +
        `${belowAvg} poniżej${onAvg ? `, ${onAvg} równych średniej` : ""}.`
    );
    if (peaks.length) {
      notes.push(
        `Szczyt frekwencji (${helpers.fmtInt(maxAtt)} os.): ${options.peakLabel(peaks)}.` +
          (peaks.length > 1 ? " Remis — wszystkie wyróżnione w tabeli." : "")
      );
    }
    if (minAtt < maxAtt && lows.length) {
      notes.push(`Najsłabsza frekwencja (${helpers.fmtInt(minAtt)} os.): ${options.peakLabel(lows)}.`);
    }
    if (bestMRows.length) {
      notes.push(
        `Najlepszy czas mężczyzn (${bestMRows[0].first_male_time}): ${options.timeLabel(bestMRows)}.`
      );
    }
    if (bestFRows.length) {
      notes.push(
        `Najlepszy czas kobiet (${bestFRows[0].first_female_time}): ${options.timeLabel(bestFRows)}.`
      );
    }
    notes.push(`Wolontariusze na edycję: od ${helpers.fmtInt(minVol)} do ${helpers.fmtInt(maxVol)}.`);
    notesRoot.innerHTML = notes.map((line) => `<li>${helpers.escapeHtml(line)}</li>`).join("");
    root.hidden = false;
  }

  function dateFmt(iso) {
    if (!iso) return "–";
    const [year, month, day] = iso.split("-");
    return `${day}.${month}.${year}`;
  }

  function renderLocation(data) {
    const rows = enrichEditions(data.editions || []);
    drawChart("chart-editions-in-year", rows, {
      valueKey: "finishers",
      barLabel: "Uczestnicy",
      avgLabel: "Średnia w roku",
      label: (row) => `#${row.edition}`,
      tooltipTitle: (row) => (row ? `#${row.edition} · ${dateFmt(row.date)}` : ""),
      tooltipLines: (row, value) => {
        const lines = [`Uczestnicy: ${helpers.fmtInt(value)}`];
        if (row.first_male_time) lines.push(`Czas M: ${row.first_male_time}`);
        if (row.first_female_time) lines.push(`Czas K: ${row.first_female_time}`);
        return lines;
      },
    });
    renderSummary(rows, {
      peakLabel: editionRefs,
      timeLabel: (list) => `edycje ${editionRefs(list)}`,
    });
    return rows;
  }

  function renderPoland(data) {
    const days = enrichDays(data.days || []);
    drawChart("chart-editions-in-year", days, {
      valueKey: "starts",
      barLabel: "Ukończone biegi",
      avgLabel: "Średnia dnia",
      maxBarThickness: 18,
      label: (row) => dateFmt(row.date),
      tooltipTitle: (row) => (row ? dateFmt(row.date) : ""),
      tooltipLines: (row, value) => {
        const lines = [
          `Ukończone biegi: ${helpers.fmtInt(value)}`,
          `Edycje: ${helpers.fmtInt(row.editions)}`,
          `Lokalizacje: ${helpers.fmtInt(row.locations)}`,
        ];
        if (row.best_m_time) lines.push(`Najlepszy czas M: ${row.best_m_time}`);
        if (row.best_f_time) lines.push(`Najlepszy czas K: ${row.best_f_time}`);
        return lines;
      },
    });
    const editions = enrichEditions(data.editions || []);
    renderSummary(editions, {
      peakLabel: (list) =>
        list.map((row) => `${row.location} #${row.edition} (${dateFmt(row.date)})`).join(", "),
      timeLabel: (list) =>
        list.map((row) => `${row.location} #${row.edition} (${dateFmt(row.date)})`).join(", "),
    });
    return { days, editions, ranking: enrichLocations(data.ranking || []) };
  }

  window.EditionsYearChart = {
    bind,
    enrichEditions,
    enrichLocations,
    renderLocation,
    renderPoland,
  };
})();
