(function () {
  "use strict";

  const numberFmt = new Intl.NumberFormat("pl-PL");
  const pctFmt = new Intl.NumberFormat("pl-PL", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const numFmt = new Intl.NumberFormat("pl-PL", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  let chartInstances = [];
  let pageData = null;

  const dateFmt = (iso) => {
    if (!iso) return "–";
    const [y, m, d] = iso.split("-");
    return `${d}.${m}.${y}`;
  };

  const fmtInt = (n) => (n === null || n === undefined ? "–" : numberFmt.format(n));
  const fmtNum = (n) => (n === null || n === undefined ? "–" : numFmt.format(n));
  const fmtPct = (n) => {
    if (n === null || n === undefined) return "–";
    const sign = n > 0 ? "+" : "";
    return sign + pctFmt.format(n) + "%";
  };

  function trendClass(n) {
    if (n === null || n === undefined) return "trend-flat";
    if (n > 1) return "trend-up";
    if (n < -1) return "trend-down";
    return "trend-flat";
  }

  function trendWord(n) {
    if (n === null || n === undefined) return "brak porównania";
    if (n > 1) return "wzrost";
    if (n < -1) return "spadek";
    return "stabilnie";
  }

  function escapeHtml(value) {
    return String(value ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function locationYearLink(slug, year, label) {
    return `<a href="../../lokalizacje/${slug}/${year}/index.html" target="_blank" rel="noopener">${escapeHtml(label)}</a>`;
  }

  function setText(id, text) {
    const el = document.getElementById(id);
    if (el) el.textContent = text;
  }

  function setHtml(id, html) {
    const el = document.getElementById(id);
    if (el) el.innerHTML = html;
  }

  function cssVar(name) {
    return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  }

  function palette() {
    return {
      textSecondary: cssVar("--text-secondary"),
      gridline: cssVar("--gridline"),
      series1: cssVar("--series-1"),
      series2: cssVar("--series-2"),
      series3: cssVar("--series-3"),
      series4: cssVar("--series-4"),
    };
  }

  function destroyCharts() {
    chartInstances.forEach((chart) => chart.destroy());
    chartInstances = [];
  }

  function baseOptions() {
    const c = palette();
    return {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { labels: { color: c.textSecondary } },
      },
      scales: {
        x: { ticks: { color: c.textSecondary, maxRotation: 0 }, grid: { color: c.gridline } },
        y: { ticks: { color: c.textSecondary }, grid: { color: c.gridline }, beginAtZero: true },
      },
    };
  }

  function makeChart(id, config) {
    const canvas = document.getElementById(id);
    if (!canvas || typeof Chart === "undefined") return;
    chartInstances.push(new Chart(canvas, config));
  }

  function kpiTile(label, value, sub) {
    return `<article class="kpi-tile"><div class="kpi-value">${escapeHtml(value)}</div><div class="kpi-label">${escapeHtml(label)}</div>${sub ? `<div class="kpi-sub">${sub}</div>` : ""}</article>`;
  }

  function renderKpis(items) {
    const grid = document.getElementById("kpi-grid");
    if (!grid) return;
    grid.innerHTML = items.map((item) => kpiTile(item.label, item.value, item.sub || "")).join("");
  }

  function yoySub(delta) {
    if (delta === null || delta === undefined) return "";
    return `<span class="${trendClass(delta)}">${fmtPct(delta)} r/r</span>`;
  }

  function makeSortableTable(tableId, rows, columns, options) {
    const table = document.getElementById(tableId);
    if (!table || !rows) return;
    const tbody = table.querySelector("tbody");
    const ths = table.querySelectorAll("thead th[data-key]");
    const collapseAfter = options && options.collapseAfter;
    const filterInput = options && options.filterInput;
    const filterFn = options && options.filterFn;
    let sortKey = table.dataset.defaultSort || null;
    let sortDir = table.dataset.defaultDir || "desc";
    let expanded = false;
    let query = "";

    let toggleBtn = null;
    if (collapseAfter) {
      toggleBtn = document.createElement("button");
      toggleBtn.type = "button";
      toggleBtn.className = "table-expand-toggle";
      const scrollWrap = table.closest(".table-scroll") || table.parentElement;
      scrollWrap.insertAdjacentElement("afterend", toggleBtn);
      toggleBtn.addEventListener("click", () => {
        expanded = !expanded;
        render();
      });
    }

    function filtered() {
      if (!query || !filterFn) return rows.slice();
      return rows.filter((row) => filterFn(row, query));
    }

    function render() {
      let sorted = filtered();
      if (sortKey) {
        sorted.sort((a, b) => {
          const av = a[sortKey];
          const bv = b[sortKey];
          let cmp;
          const aMissing = av === null || av === undefined || av === "";
          const bMissing = bv === null || bv === undefined || bv === "";
          if (aMissing && bMissing) cmp = 0;
          else if (aMissing) cmp = 1;
          else if (bMissing) cmp = -1;
          else if (typeof av === "number" && typeof bv === "number") cmp = av - bv;
          else cmp = String(av).localeCompare(String(bv), "pl");
          if (aMissing || bMissing) return cmp;
          return sortDir === "asc" ? cmp : -cmp;
        });
      }
      const visible = collapseAfter && !expanded ? sorted.slice(0, collapseAfter) : sorted;
      tbody.innerHTML = visible
        .map((row) => {
          const cells = columns
            .map((col) => {
              const raw = col.render ? col.render(row) : escapeHtml(row[col.key]);
              const cls = col.cellClass ? col.cellClass(row) : "";
              return `<td${cls ? ` class="${cls}"` : ""}>${raw}</td>`;
            })
            .join("");
          const attrs = options && options.rowAttrs ? options.rowAttrs(row) : "";
          return `<tr${attrs}>${cells}</tr>`;
        })
        .join("");
      ths.forEach((th) => {
        th.classList.remove("sorted-asc", "sorted-desc");
        if (th.dataset.key === sortKey) th.classList.add(sortDir === "asc" ? "sorted-asc" : "sorted-desc");
      });
      if (toggleBtn) {
        const hidden = Math.max(sorted.length - (collapseAfter || 0), 0);
        toggleBtn.hidden = !collapseAfter || sorted.length <= collapseAfter;
        toggleBtn.textContent = expanded ? "Zwiń tabelę" : `Pokaż wszystkie (${fmtInt(sorted.length)})`;
        if (!expanded && hidden === 0) toggleBtn.hidden = true;
      }
    }

    ths.forEach((th) => {
      th.style.cursor = "pointer";
      th.addEventListener("click", () => {
        const key = th.dataset.key;
        if (sortKey === key) sortDir = sortDir === "asc" ? "desc" : "asc";
        else {
          sortKey = key;
          sortDir = "desc";
        }
        render();
      });
    });

    if (filterInput) {
      filterInput.addEventListener("input", () => {
        query = filterInput.value.trim().toLowerCase();
        expanded = false;
        render();
      });
    }

    render();
  }

  function renderYoyTable(rows) {
    const table = document.getElementById("yoy-table");
    if (!table) return;
    const tbody = table.querySelector("tbody");
    if (!rows || !rows.length) {
      tbody.innerHTML = `<tr><td colspan="5">To pierwszy rok w danych, więc nie ma porównania rok do roku.</td></tr>`;
      return;
    }
    tbody.innerHTML = rows
      .map(
        (row) =>
          `<tr><td>${escapeHtml(row.label)}</td><td>${escapeHtml(row.prev)}</td><td>${escapeHtml(row.now)}</td><td class="${trendClass(row.delta)}">${fmtPct(row.delta)}</td><td>${escapeHtml(trendWord(row.delta))}</td></tr>`
      )
      .join("");
  }

  function renderNarrative(paragraphs) {
    const box = document.getElementById("narrative");
    if (!box) return;
    box.innerHTML = (paragraphs || []).map((p) => `<p>${p}</p>`).join("");
  }

  function renderHighlights(items) {
    const list = document.getElementById("highlights-list");
    if (!list) return;
    list.innerHTML = (items || []).map((item) => `<li>${item}</li>`).join("");
  }

  function renderYearChips(years, current, hrefFor) {
    const box = document.getElementById("year-chips");
    if (!box) return;
    box.innerHTML = years
      .map((year) => {
        const cls = year === current ? "is-current" : "";
        return `<a class="${cls}" href="${hrefFor(year)}">${year}</a>`;
      })
      .join("");
  }

  function fillYearChrome(data) {
    setText("brand-year", String(data.year));
    setText("hero-year", String(data.year));
    setText("year-banner-label", `${data.title || "Rocznik"} — ${data.year}`);
    if (data.name) {
      setText("brand-label", data.name);
      setText("hero-name", data.name);
    }
  }

  function drawBar(id, labels, values, label, color) {
    const c = palette();
    makeChart(id, {
      type: "bar",
      data: {
        labels,
        datasets: [{ label, data: values, backgroundColor: color || c.series1 }],
      },
      options: baseOptions(),
    });
  }

  function drawLine(id, labels, datasets) {
    makeChart(id, {
      type: "line",
      data: { labels, datasets },
      options: Object.assign(baseOptions(), { elements: { point: { radius: 0 } } }),
    });
  }

  function renderRoot(data) {
    const latest = data.latest;
    setText("hero-eyebrow", `${data.first_date} → ${data.last_date}`);
    setText(
      "hero-lede",
      `${fmtInt(data.editions)} edycji, ${fmtInt(data.starts)} ukończonych biegów i ${fmtInt(data.locations)} lokalizacji. Ostatnia edycja w danych: ${dateFmt(data.last_date)}.`
    );
    setText("kpi-caption", `Rok ${latest.year}: ${dateFmt(latest.first_date)} – ${dateFmt(latest.last_date)}.`);
    renderKpis([
      { label: "Ukończone biegi", value: fmtInt(latest.starts), sub: yoySub(latest.starts_yoy) },
      { label: "Edycje", value: fmtInt(latest.editions), sub: yoySub(latest.editions_yoy) },
      { label: "Lokalizacje", value: fmtInt(latest.locations), sub: yoySub(latest.locations_yoy) },
      { label: "Średnia na edycję", value: fmtNum(latest.avg), sub: yoySub(latest.avg_yoy) },
      { label: "Mediana na edycję", value: fmtNum(latest.median) },
      { label: "Wolontariusze", value: fmtInt(latest.volunteers), sub: yoySub(latest.volunteers_yoy) },
    ]);
    const card = document.getElementById("latest-year-card");
    if (card) card.href = `polska/${latest.year}/index.html`;
    setText("latest-year-title", `Rok ${latest.year}`);
    renderYearChips(data.years, latest.year, (year) => `polska/${year}/index.html`);
  }

  function renderPolandIndex(data) {
    setText("hero-eyebrow", `${data.first_date} → ${data.last_date}`);
    setText(
      "hero-lede",
      `Od pierwszej edycji w Gdyni do ${fmtInt(data.latest.starts)} ukończonych biegów w ${data.latest.year}.`
    );
    renderKpis([
      { label: "Lata", value: String(data.years.length) },
      { label: "Edycje łącznie", value: fmtInt(data.editions) },
      { label: "Ukończone biegi", value: fmtInt(data.starts) },
      { label: "Lokalizacje", value: fmtInt(data.locations) },
      { label: "Ostatni rok", value: fmtInt(data.latest.starts), sub: "ukończone biegi" },
    ]);
    drawPolandIndexCharts(data);
    if (window.AttendanceCharts) {
      AttendanceCharts.drawYearlyCombo(data.yearly, data.year);
      AttendanceCharts.renderHeatmaps(data.months || [], data.year, data.report_month, true);
    }
    makeSortableTable(
      "avg-median-table",
      data.yearly,
      [
        { key: "year" },
        { key: "avg", render: (r) => fmtNum(r.avg) },
        { key: "avg_yoy", render: (r) => `<span class="${trendClass(r.avg_yoy)}">${fmtPct(r.avg_yoy)}</span>` },
        { key: "median", render: (r) => fmtNum(r.median) },
        { key: "median_yoy", render: (r) => `<span class="${trendClass(r.median_yoy)}">${fmtPct(r.median_yoy)}</span>` },
      ]
    );
    makeSortableTable(
      "years-table",
      data.yearly.map((row) => Object.assign({}, row, { report: row.year })),
      [
        { key: "year" },
        { key: "editions", render: (r) => fmtInt(r.editions) },
        { key: "locations", render: (r) => fmtInt(r.locations) },
        { key: "starts", render: (r) => fmtInt(r.starts) },
        { key: "avg", render: (r) => fmtNum(r.avg) },
        { key: "median", render: (r) => fmtNum(r.median) },
        { key: "starts_yoy", render: (r) => `<span class="${trendClass(r.starts_yoy)}">${fmtPct(r.starts_yoy)}</span>` },
        { key: "report", render: (r) => `<a href="${r.year}/index.html">Rocznik ${r.year} →</a>` },
      ]
    );
  }

  function drawPolandIndexCharts(data) {
    const labels = data.yearly.map((row) => String(row.year));
    const c = palette();
    drawBar("chart-yearly-locations", labels, data.yearly.map((row) => row.locations), "Lokalizacje", c.series3);
    makeChart("chart-yearly-volunteers", {
      type: "line",
      data: {
        labels,
        datasets: [
          { label: "Średnia", data: data.yearly.map((row) => row.vol_avg), borderColor: c.series3, tension: 0.2 },
          { label: "Mediana", data: data.yearly.map((row) => row.vol_median), borderColor: c.series4, tension: 0.2 },
        ],
      },
      options: baseOptions(),
    });
  }

  function hexToRgb(hex) {
    const h = hex.replace("#", "");
    const n = parseInt(h.length === 3 ? h.split("").map((c) => c + c).join("") : h, 16);
    return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
  }

  function polandYearKpis(data) {
    return [
      { label: "Ukończone biegi", value: fmtInt(data.kpis.starts), sub: yoySub(data.kpis.starts_yoy) },
      { label: "Edycje", value: fmtInt(data.kpis.editions), sub: yoySub(data.kpis.editions_yoy) },
      { label: "Lokalizacje", value: fmtInt(data.kpis.locations), sub: yoySub(data.kpis.locations_yoy) },
      { label: "Średnia na edycję", value: fmtNum(data.kpis.avg), sub: yoySub(data.kpis.avg_yoy) },
      { label: "Mediana na edycję", value: fmtNum(data.kpis.median) },
      { label: "Wolontariusze", value: fmtInt(data.kpis.volunteers), sub: yoySub(data.kpis.volunteers_yoy) },
    ];
  }

  function drawPolandYearCharts(data) {
    const c = palette();
    if (window.EditionsYearChart && document.getElementById("chart-editions-in-year")) {
      EditionsYearChart.renderPoland(data);
    }
    if (document.getElementById("chart-months-yoy")) {
      makeChart("chart-months-yoy", {
        type: "bar",
        data: {
          labels: data.months.map((m) => m.label),
          datasets: [
            { label: String(data.year), data: data.months.map((m) => m.starts), backgroundColor: c.series1 },
            {
              label: String(data.year - 1),
              data: data.months.map((m) => m.prev_starts),
              backgroundColor: c.series2,
            },
          ],
        },
        options: baseOptions(),
      });
    }
    if (document.getElementById("chart-top-locations")) {
      const top = data.ranking.slice(0, 15);
      makeChart("chart-top-locations", {
        type: "bar",
        data: {
          labels: top.map((row) => row.name),
          datasets: [{ label: "Starty", data: top.map((row) => row.starts), backgroundColor: c.series1 }],
        },
        options: Object.assign(baseOptions(), { indexAxis: "y" }),
      });
    }
    if (document.getElementById("chart-vol-months")) {
      drawBar(
        "chart-vol-months",
        data.months.map((m) => m.label),
        data.months.map((m) => m.volunteers),
        "Dyżury",
        c.series3
      );
    }
    if (document.getElementById("chart-vol-locations")) {
      const top = data.ranking.slice().sort((a, b) => b.volunteers - a.volunteers).slice(0, 12);
      makeChart("chart-vol-locations", {
        type: "bar",
        data: {
          labels: top.map((row) => row.name),
          datasets: [{ label: "Dyżury", data: top.map((row) => row.volunteers), backgroundColor: c.series3 }],
        },
        options: Object.assign(baseOptions(), { indexAxis: "y" }),
      });
    }
  }

  function renderPolandYear(data) {
    fillYearChrome(data);
    setText("hero-eyebrow", `${dateFmt(data.kpis.first_date)} → ${dateFmt(data.kpis.last_date)}`);
    setText(
      "hero-lede",
      `${fmtInt(data.kpis.editions)} edycji w ${fmtInt(data.kpis.locations)} lokalizacjach, ${fmtInt(data.kpis.starts)} ukończonych biegów.`
    );
    renderYearChips(data.years, data.year, (year) => `../${year}/index.html`);
    renderKpis(polandYearKpis(data));
    renderHighlights(data.highlights);
    const note = document.getElementById("covid-note");
    if (note && data.covid_note) {
      note.hidden = false;
      note.textContent = data.covid_note;
    }
    setText("page-title", `${data.year} — parkrun Polska`);
    setText("page-lede", data.page_lede || "");
    renderYoyTable(data.yoy);
    renderNarrative(data.narrative);
    drawPolandYearCharts(data);
    if (window.AttendanceCharts) AttendanceCharts.renderHistoria(data);

    makeSortableTable("top-editions-table", data.top_editions, [
      { key: "location", render: (r) => locationYearLink(r.slug, data.year, r.location) },
      { key: "edition", render: (r) => `#${r.edition}` },
      { key: "date", render: (r) => dateFmt(r.date) },
      { key: "finishers", render: (r) => fmtInt(r.finishers) },
      { key: "volunteers", render: (r) => fmtInt(r.volunteers) },
    ]);

    const editionRows = window.EditionsYearChart
      ? EditionsYearChart.enrichEditions(data.editions)
      : data.editions;
    const rankingRows = window.EditionsYearChart
      ? EditionsYearChart.enrichLocations(data.ranking)
      : data.ranking;
    const editionSearch = document.getElementById("edition-search");
    makeSortableTable(
      "editions-table",
      editionRows,
      [
        { key: "date", render: (r) => dateFmt(r.date) },
        { key: "location", render: (r) => locationYearLink(r.slug, data.year, r.location) },
        { key: "edition", render: (r) => `#${r.edition}` },
        {
          key: "finishers",
          render: (r) => fmtInt(r.finishers),
          cellClass: (r) => (r._peakAttendance ? "edition-cell-peak-attendance" : ""),
        },
        { key: "volunteers", render: (r) => fmtInt(r.volunteers) },
        { key: "first_male", render: (r) => escapeHtml(r.first_male || "–") },
        {
          key: "first_male_seconds",
          render: (r) => escapeHtml(r.first_male_time || "–"),
          cellClass: (r) => (r._bestTimeM ? "edition-cell-best-m" : ""),
        },
        { key: "first_female", render: (r) => escapeHtml(r.first_female || "–") },
        {
          key: "first_female_seconds",
          render: (r) => escapeHtml(r.first_female_time || "–"),
          cellClass: (r) => (r._bestTimeF ? "edition-cell-best-f" : ""),
        },
      ],
      {
        collapseAfter: 40,
        filterInput: editionSearch,
        filterFn: (row, q) =>
          [row.location, row.date, row.first_male, row.first_female].join(" ").toLowerCase().includes(q),
        rowAttrs: (row) => (row._peakAttendance ? ' class="edition-row-peak-attendance"' : ""),
      }
    );

    const locationSearch = document.getElementById("location-search");
    makeSortableTable(
      "ranking-table",
      rankingRows,
      [
        { key: "rank" },
        { key: "name", render: (r) => locationYearLink(r.slug, data.year, r.name) },
        { key: "editions", render: (r) => fmtInt(r.editions) },
        {
          key: "starts",
          render: (r) => fmtInt(r.starts),
          cellClass: (r) => (r._topStarts ? "edition-cell-peak-attendance" : ""),
        },
        { key: "avg", render: (r) => fmtNum(r.avg) },
        { key: "avg_yoy", render: (r) => `<span class="${trendClass(r.avg_yoy)}">${fmtPct(r.avg_yoy)}</span>` },
        {
          key: "max_p",
          render: (r) =>
            r.max_p == null
              ? "–"
              : `<span title="#${r.max_edition} · ${dateFmt(r.max_date)}">${fmtInt(r.max_p)}</span>`,
          cellClass: (r) => (r._peakAttendance ? "edition-cell-peak-attendance" : ""),
        },
        {
          key: "best_m_seconds",
          render: (r) =>
            r.best_m_time
              ? `<span title="${escapeHtml(r.best_m_name)}">${escapeHtml(r.best_m_time)}</span>`
              : "–",
          cellClass: (r) => (r._bestTimeM ? "edition-cell-best-m" : ""),
        },
        {
          key: "best_f_seconds",
          render: (r) =>
            r.best_f_time
              ? `<span title="${escapeHtml(r.best_f_name)}">${escapeHtml(r.best_f_time)}</span>`
              : "–",
          cellClass: (r) => (r._bestTimeF ? "edition-cell-best-f" : ""),
        },
        { key: "volunteers", render: (r) => fmtInt(r.volunteers) },
        { key: "starts_yoy", render: (r) => `<span class="${trendClass(r.starts_yoy)}">${fmtPct(r.starts_yoy)}</span>` },
      ],
      {
        filterInput: locationSearch,
        filterFn: (row, q) => row.name.toLowerCase().includes(q),
        rowAttrs: (row) => (row._topStarts || row._peakAttendance ? ' class="edition-row-peak-attendance"' : ""),
      }
    );

    makeSortableTable("top-vol-table", data.top_volunteer_editions, [
      { key: "location", render: (r) => locationYearLink(r.slug, data.year, r.location) },
      { key: "edition", render: (r) => `#${r.edition}` },
      { key: "date", render: (r) => dateFmt(r.date) },
      { key: "volunteers", render: (r) => fmtInt(r.volunteers) },
      { key: "finishers", render: (r) => fmtInt(r.finishers) },
    ]);

    if (window.LocationRankGrid) LocationRankGrid.render(data);
  }

  function renderLocations(data) {
    setText("page-lede", `${fmtInt(data.locations.length)} lokalizacji z edycjami. Ostatnia edycja: ${dateFmt(data.last_date)}.`);
    const search = document.getElementById("location-search");
    makeSortableTable(
      "locations-table",
      data.locations,
      [
        { key: "name", render: (r) => `<a href="${r.slug}/index.html" target="_blank" rel="noopener">${escapeHtml(r.name)}</a>` },
        { key: "first_date", render: (r) => dateFmt(r.first_date) },
        { key: "last_date", render: (r) => dateFmt(r.last_date) },
        { key: "editions", render: (r) => fmtInt(r.editions) },
        { key: "starts", render: (r) => fmtInt(r.starts) },
        { key: "report", render: (r) => `<a href="${r.slug}/index.html" target="_blank" rel="noopener">Otwórz →</a>` },
      ],
      {
        filterInput: search,
        filterFn: (row, q) => row.name.toLowerCase().includes(q),
      }
    );
  }

  function renderLocationIndex(data) {
    setText("brand-label", data.name);
    setText("hero-title", data.name);
    setText("hero-eyebrow", `${dateFmt(data.first_date)} → ${dateFmt(data.last_date)}`);
    setText(
      "hero-lede",
      `${fmtInt(data.editions)} edycji i ${fmtInt(data.starts)} ukończonych biegów od startu parkrunu.`
    );
    renderYearChips(data.years, data.years[data.years.length - 1], (year) => `${year}/index.html`);
    renderKpis([
      { label: "Edycje", value: fmtInt(data.editions) },
      { label: "Ukończone biegi", value: fmtInt(data.starts) },
      { label: "Średnia na edycję", value: fmtNum(data.avg) },
      { label: "Wolontariusze", value: fmtInt(data.volunteers) },
      { label: "Ostatni rok", value: fmtInt(data.latest.starts), sub: yoySub(data.latest.starts_yoy) },
    ]);
    drawLocationIndexCharts(data);
    if (window.AttendanceCharts) {
      AttendanceCharts.drawYearlyCombo(data.yearly, data.year);
      AttendanceCharts.renderHeatmaps(data.heatmap || [], data.year, data.report_month, true);
    }
    makeSortableTable(
      "avg-median-table",
      data.yearly,
      [
        { key: "year" },
        { key: "avg", render: (r) => fmtNum(r.avg) },
        { key: "avg_yoy", render: (r) => `<span class="${trendClass(r.avg_yoy)}">${fmtPct(r.avg_yoy)}</span>` },
        { key: "median", render: (r) => fmtNum(r.median) },
        { key: "median_yoy", render: (r) => `<span class="${trendClass(r.median_yoy)}">${fmtPct(r.median_yoy)}</span>` },
      ]
    );
    makeSortableTable("years-table", data.yearly, [
      { key: "year" },
      { key: "editions", render: (r) => fmtInt(r.editions) },
      { key: "starts", render: (r) => fmtInt(r.starts) },
      { key: "avg", render: (r) => fmtNum(r.avg) },
      { key: "median", render: (r) => fmtNum(r.median) },
      { key: "starts_yoy", render: (r) => `<span class="${trendClass(r.starts_yoy)}">${fmtPct(r.starts_yoy)}</span>` },
      { key: "report", render: (r) => `<a href="${r.year}/index.html">Rocznik ${r.year} →</a>` },
    ]);
  }

  function drawLocationIndexCharts(data) {
    const labels = data.yearly.map((row) => String(row.year));
    const c = palette();
    makeChart("chart-yearly-volunteers", {
      type: "line",
      data: {
        labels,
        datasets: [
          { label: "Średnia", data: data.yearly.map((row) => row.vol_avg), borderColor: c.series3, tension: 0.2 },
          { label: "Mediana", data: data.yearly.map((row) => row.vol_median), borderColor: c.series4, tension: 0.2 },
        ],
      },
      options: baseOptions(),
    });
  }

  function locationYearKpis(data) {
    return [
      { label: "Ukończone biegi", value: fmtInt(data.kpis.starts), sub: yoySub(data.kpis.starts_yoy) },
      { label: "Edycje", value: fmtInt(data.kpis.editions), sub: yoySub(data.kpis.editions_yoy) },
      { label: "Średnia na edycję", value: fmtNum(data.kpis.avg), sub: yoySub(data.kpis.avg_yoy) },
      { label: "Mediana", value: fmtNum(data.kpis.median) },
      { label: "Min / max", value: `${fmtInt(data.kpis.min_p)} / ${fmtInt(data.kpis.max_p)}` },
      { label: "Wolontariusze", value: fmtInt(data.kpis.volunteers), sub: yoySub(data.kpis.volunteers_yoy) },
    ];
  }

  function renderLocationYear(data) {
    fillYearChrome(data);
    setText("hero-eyebrow", `${dateFmt(data.kpis.first_date)} → ${dateFmt(data.kpis.last_date)}`);
    setText(
      "hero-lede",
      `Edycje #${data.kpis.first_edition}–#${data.kpis.last_edition}, ${fmtInt(data.kpis.starts)} ukończonych biegów.`
    );
    renderYearChips(data.years, data.year, (year) => `../${year}/index.html`);
    renderKpis(locationYearKpis(data));
    renderHighlights(data.highlights);
    const note = document.getElementById("covid-note");
    if (note && data.covid_note) {
      note.hidden = false;
      note.textContent = data.covid_note;
    }
    setText("page-title", `${data.name} — ${data.year}`);
    setText("page-lede", data.page_lede || "");
    renderYoyTable(data.yoy);
    renderNarrative(data.narrative);

    drawLocationYearCharts(data);
    if (window.AttendanceCharts) AttendanceCharts.renderHistoria(data);

    const editionRows = window.EditionsYearChart
      ? EditionsYearChart.enrichEditions(data.editions)
      : data.editions;
    makeSortableTable(
      "editions-table",
      editionRows,
      [
        { key: "date", render: (r) => dateFmt(r.date) },
        { key: "edition", render: (r) => `#${r.edition}` },
        {
          key: "finishers",
          render: (r) => fmtInt(r.finishers),
          cellClass: (r) => (r._peakAttendance ? "edition-cell-peak-attendance" : ""),
        },
        { key: "volunteers", render: (r) => fmtInt(r.volunteers) },
        { key: "first_male", render: (r) => escapeHtml(r.first_male || "–") },
        {
          key: "first_male_seconds",
          render: (r) => escapeHtml(r.first_male_time || "–"),
          cellClass: (r) => (r._bestTimeM ? "edition-cell-best-m" : ""),
        },
        { key: "first_female", render: (r) => escapeHtml(r.first_female || "–") },
        {
          key: "first_female_seconds",
          render: (r) => escapeHtml(r.first_female_time || "–"),
          cellClass: (r) => (r._bestTimeF ? "edition-cell-best-f" : ""),
        },
      ],
      { rowAttrs: (row) => (row._peakAttendance ? ' class="edition-row-peak-attendance"' : "") }
    );
  }

  function drawLocationYearCharts(data) {
    const c = palette();
    if (window.EditionsYearChart && document.getElementById("chart-editions-in-year")) {
      EditionsYearChart.renderLocation(data);
    }
    if (document.getElementById("chart-editions")) {
      drawLine(
        "chart-editions",
        data.editions.map((row) => dateFmt(row.date)),
        [{ label: "Osoby", data: data.editions.map((row) => row.finishers), borderColor: c.series1, tension: 0.15 }]
      );
    }
    if (document.getElementById("chart-volunteers")) {
      drawLine(
        "chart-volunteers",
        data.editions.map((row) => dateFmt(row.date)),
        [{ label: "Wolontariusze", data: data.editions.map((row) => row.volunteers), borderColor: c.series3, tension: 0.15 }]
      );
    }
  }

  function dataPath() {
    return document.body.dataset.manifest || "data.json";
  }

  function renderAll(data) {
    destroyCharts();
    const scope = document.body.dataset.scope;
    if (scope === "root") renderRoot(data);
    else if (scope === "poland") renderPolandIndex(data);
    else if (scope === "poland-year") renderPolandYear(data);
    else if (scope === "locations") renderLocations(data);
    else if (scope === "location") renderLocationIndex(data);
    else if (scope === "location-year") renderLocationYear(data);
  }

  function redrawCharts(data) {
    destroyCharts();
    const scope = document.body.dataset.scope;
    if (scope === "poland") {
      drawPolandIndexCharts(data);
      if (window.AttendanceCharts) {
        AttendanceCharts.drawYearlyCombo(data.yearly, data.year);
        AttendanceCharts.renderHeatmaps(data.months || [], data.year, data.report_month, false);
      }
    } else if (scope === "poland-year") {
      drawPolandYearCharts(data);
      if (window.AttendanceCharts) AttendanceCharts.redrawHistoria(data);
    } else if (scope === "location") {
      drawLocationIndexCharts(data);
      if (window.AttendanceCharts) {
        AttendanceCharts.drawYearlyCombo(data.yearly, data.year);
        AttendanceCharts.renderHeatmaps(data.heatmap || [], data.year, data.report_month, false);
      }
    } else if (scope === "location-year") {
      drawLocationYearCharts(data);
      if (window.AttendanceCharts) AttendanceCharts.redrawHistoria(data);
    }
  }

  function initThemeToggle(onThemeChange) {
    const btn = document.getElementById("theme-toggle");
    if (!btn) return;
    const stored = localStorage.getItem("parkrun-theme");
    if (stored) document.documentElement.setAttribute("data-theme", stored);
    const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
    const effective = stored || (prefersDark ? "dark" : "light");
    btn.textContent = effective === "dark" ? "☀️" : "🌙";
    btn.addEventListener("click", () => {
      const current = document.documentElement.getAttribute("data-theme");
      const darkNow = current === "dark" || (!current && window.matchMedia("(prefers-color-scheme: dark)").matches);
      const next = darkNow ? "light" : "dark";
      document.documentElement.setAttribute("data-theme", next);
      localStorage.setItem("parkrun-theme", next);
      btn.textContent = next === "dark" ? "☀️" : "🌙";
      onThemeChange();
    });
  }

  function initStaticNavHighlight() {
    const here = location.pathname.split("/").pop() || "index.html";
    document.querySelectorAll(".site-nav a[href]").forEach((link) => {
      const href = link.getAttribute("href").split("?")[0].split("/").pop();
      if (href === here) link.classList.add("active");
    });
  }

  function initBackToTop() {
    const btn = document.getElementById("back-to-top");
    if (!btn) return;
    window.addEventListener("scroll", () => {
      btn.classList.toggle("is-visible", window.scrollY > 400);
    });
    btn.addEventListener("click", () => window.scrollTo({ top: 0, behavior: "smooth" }));
  }

  function boot() {
    initStaticNavHighlight();
    initBackToTop();
    if (window.AttendanceCharts) {
      AttendanceCharts.bind({
        palette,
        cssVar,
        hexToRgb,
        makeChart,
        fmtInt,
        fmtNum,
        fmtPct,
        escapeHtml,
        makeSortableTable,
        trendClass,
      });
    }
    if (window.EditionsYearChart) {
      EditionsYearChart.bind({
        cssVar,
        makeChart,
        fmtInt,
        fmtNum,
        escapeHtml,
      });
    }
    if (window.LocationRankGrid) {
      LocationRankGrid.bind({
        fmtInt,
        escapeHtml,
        dateFmt,
        locationLink: (slug, year, label) => locationYearLink(slug, year, label),
      });
    }
    initThemeToggle(() => {
      if (pageData) redrawCharts(pageData);
    });
    fetch(dataPath())
      .then((r) => {
        if (!r.ok) throw new Error("Nie udało się wczytać danych");
        return r.json();
      })
      .then((data) => {
        pageData = data;
        renderAll(data);
      })
      .catch((err) => {
        const main = document.querySelector("main .container") || document.querySelector("main");
        if (main) main.insertAdjacentHTML("afterbegin", `<p class="note-box">${escapeHtml(err.message)}</p>`);
      });
  }

  document.addEventListener("DOMContentLoaded", boot);
})();
