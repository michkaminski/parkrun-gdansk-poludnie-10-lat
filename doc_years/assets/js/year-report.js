(function () {
  "use strict";

  const numberFmt = new Intl.NumberFormat("pl-PL");
  const pctFmt = new Intl.NumberFormat("pl-PL", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const SHORT_MONTH = ["Sty", "Lut", "Mar", "Kwi", "Maj", "Cze", "Lip", "Sie", "Wrz", "Paź", "Lis", "Gru"];

  const dateFmt = (iso) => {
    if (!iso) return "–";
    const [y, m, d] = iso.split("-");
    return `${d}.${m}.${y}`;
  };
  const orDash = (v) => (v === null || v === undefined || v === "" ? "–" : v);

  function parseTimeToSeconds(t) {
    if (!t || t === "–") return null;
    const parts = String(t)
      .trim()
      .split(":")
      .map((n) => parseInt(n, 10));
    if (parts.some((n) => Number.isNaN(n))) return null;
    if (parts.length === 2) return parts[0] * 60 + parts[1];
    if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
    return null;
  }

  function escapeHtml(value) {
    return String(value ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function setText(id, text) {
    const el = document.getElementById(id);
    if (el) el.textContent = text;
  }

  function setHtml(id, html) {
    const el = document.getElementById(id);
    if (el) el.innerHTML = html;
  }

  function makeSortableTable(tableId, rows, columns, options) {
    const table = document.getElementById(tableId);
    if (!table || !rows) return;
    const tbody = table.querySelector("tbody");
    const ths = table.querySelectorAll("thead th[data-key]");
    const collapseAfter = options && options.collapseAfter;
    let sortKey = table.dataset.defaultSort || null;
    let sortDir = table.dataset.defaultDir || "desc";
    let expanded = false;

    let toggleBtn = null;
    if (collapseAfter && rows.length > collapseAfter) {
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

    function render() {
      let sorted = rows.slice();
      if (sortKey) {
        sorted.sort((a, b) => {
          const av = a[sortKey];
          const bv = b[sortKey];
          let cmp;
          if (typeof av === "number" && typeof bv === "number") cmp = av - bv;
          else cmp = String(av ?? "").localeCompare(String(bv ?? ""), "pl");
          return sortDir === "asc" ? cmp : -cmp;
        });
      }
      const visible = collapseAfter && !expanded ? sorted.slice(0, collapseAfter) : sorted;
      const rowAttrs = options && options.rowAttrs;
      const rowClassFn = options && options.rowClass;
      tbody.innerHTML = visible
        .map((row) => {
          const cells = columns
            .map((col) => {
              let value = col.render ? col.render(row) : orDash(row[col.key]);
              if (col.key === "coefficient" && typeof row.coefficient === "number") {
                value = row.coefficient.toFixed(2);
              }
              const tdClasses = [];
              if (/name|display/.test(col.key)) tdClasses.push("cell-name");
              if (col.cellClass) {
                const extra = col.cellClass(row);
                if (extra) tdClasses.push(extra);
              }
              const cls = tdClasses.length ? ` class="${tdClasses.join(" ")}"` : "";
              return `<td${cls}>${value}</td>`;
            })
            .join("");
          const extra = rowAttrs ? rowAttrs(row) : {};
          const attrStr = Object.entries(extra)
            .map(([k, v]) => ` data-${k}="${String(v).replace(/"/g, "&quot;")}"`)
            .join("");
          const rowClass = rowClassFn ? rowClassFn(row) : "";
          const trClass = rowClass ? ` class="${rowClass}"` : "";
          return `<tr${trClass}${attrStr}>${cells}</tr>`;
        })
        .join("");
      ths.forEach((th) => {
        th.classList.remove("sorted-asc", "sorted-desc");
        if (th.dataset.key === sortKey) th.classList.add(sortDir === "asc" ? "sorted-asc" : "sorted-desc");
      });
      if (toggleBtn) {
        toggleBtn.textContent = expanded ? "Zwiń ↑" : `Pokaż wszystkie ${numberFmt.format(rows.length)} →`;
      }
    }

    ths.forEach((th) => {
      th.addEventListener("click", () => {
        const key = th.dataset.key;
        if (sortKey === key) sortDir = sortDir === "asc" ? "desc" : "asc";
        else {
          sortKey = key;
          const sample = rows.find((r) => r[key] !== undefined && r[key] !== null);
          sortDir = sample && typeof sample[key] === "number" ? "desc" : "asc";
        }
        render();
      });
    });
    render();
  }

  const charts = {};
  function cssVar(name) {
    return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  }
  function destroyChart(key) {
    if (key === "cumulativeTrend" && window.CumulativeTrendChart) {
      CumulativeTrendChart.destroy();
    }
    if (charts[key]) {
      charts[key].destroy();
      charts[key] = null;
    }
  }

  const hasAttendanceAnalytics = typeof initAttendanceAnalytics === "function" && typeof AttendanceAnalytics !== "undefined";
  if (hasAttendanceAnalytics) {
    initAttendanceAnalytics({
      numberFmt,
      escapeHtml,
      makeSortableTable,
      charts,
      destroyChart,
      cssVar,
      SHORT_MONTH_PL: SHORT_MONTH,
    });
  }

  const HEATMAP_UI_YEAR = hasAttendanceAnalytics
    ? {
        ...AttendanceAnalytics.HEATMAP_UI_PARTICIPANT,
        copy: {
          ...AttendanceAnalytics.HEATMAP_UI_PARTICIPANT.copy,
          reportMonthNote: "ostatni miesiąc objęty rocznikiem",
        },
      }
    : null;

  function initThemeToggle() {
    const btn = document.getElementById("theme-toggle");
    if (!btn) return;
    const stored = localStorage.getItem("parkrun-year-theme");
    if (stored) document.documentElement.setAttribute("data-theme", stored);
    const dark =
      stored === "dark" ||
      (!stored && window.matchMedia("(prefers-color-scheme: dark)").matches);
    btn.textContent = dark ? "☀️" : "🌙";
    btn.addEventListener("click", () => {
      const isDark = document.documentElement.getAttribute("data-theme") === "dark";
      const next = isDark ? "light" : "dark";
      document.documentElement.setAttribute("data-theme", next);
      localStorage.setItem("parkrun-year-theme", next);
      btn.textContent = next === "dark" ? "☀️" : "🌙";
    });
  }

  function markActiveNav() {
    const page = document.body.dataset.page;
    if (!page) return;
    document.querySelectorAll(".site-nav a").forEach((a) => {
      const dp = a.dataset.page;
      if (dp) {
        a.classList.toggle("nav-active", dp === page);
        return;
      }
      const href = (a.getAttribute("href") || "").replace(/^\.\//, "");
      const match = href === `${page}.html` || (page === "index" && href === "index.html");
      a.classList.toggle("nav-active", match);
    });
  }

  function renderHeader(meta) {
    const label = meta.year_label || `Rok ${meta.year}`;
    setText("brand-year", String(meta.year));
    setText("brand-label", `parkrun ${meta.location_name}`);
    setText("year-banner-label", `Rocznik — ${label} · ${meta.location_name}`);
    setText("hero-year", String(meta.year));
    const sectionLabel = document.body.dataset.sectionLabel;
    if (sectionLabel) {
      document.title = `${sectionLabel} — ${label} · parkrun ${meta.location_name}`;
    }
  }

  function renderYearKpi(summary) {
    if (!document.getElementById("year-summary-kpi-grid") || !summary) return;
    const tiles = [
      { label: "Edycji w roku", value: numberFmt.format(summary.editions_count) },
      { label: "Uczestnictw", value: numberFmt.format(summary.total_participants) },
      {
        label: "Kobiety / Mężczyźni",
        value: `${numberFmt.format(summary.women_count)} / ${numberFmt.format(summary.men_count)}`,
      },
      { label: "Średnio na edycję", value: summary.avg_participants },
      { label: "Najlepszy czas M", value: orDash(summary.best_time_m) },
      { label: "Najlepszy czas K", value: orDash(summary.best_time_f) },
      { label: "Mediana czasu", value: orDash(summary.median_time) },
      { label: "Najlepszy wsp. wieku", value: orDash(summary.best_age_coefficient) },
      { label: "Wolontariusze", value: numberFmt.format(summary.volunteers_count) },
    ];
    setHtml(
      "year-summary-kpi-grid",
      tiles
        .map(
          (t) => `<div class="kpi-tile"><span class="kpi-value">${t.value}</span><span class="kpi-label">${t.label}</span></div>`
        )
        .join("")
    );
  }

  function renderHero(meta, summary) {
    if (!document.getElementById("hero-lede") || !summary) return;
    setText(
      "hero-lede",
      `${summary.editions_count} edycji, ${numberFmt.format(summary.total_participants)} startów — pełny rocznik w siedmiu działach, jak comiesięczny raport w doc_months.`
    );
    setText("hero-eyebrow", `${meta.location_name} · ${meta.year_label || meta.year}`);
  }

  function renderHighlights(items) {
    const el = document.getElementById("highlights-list");
    if (!el || !items?.length) return;
    el.innerHTML = items.map((line) => `<li>${escapeHtml(line)}</li>`).join("");
  }

  function renderMonthlyInYear(months, meta) {
    if (!months?.length || !document.getElementById("chart-months-in-year")) return;
    const labels = months.map((m) => SHORT_MONTH[m.month - 1]);
    const maxTotal = Math.max(...months.map((m) => m.total_participants));
    const series = cssVar("--series-1");
    const gold = cssVar("--brand-gold");
    if (typeof AttendanceAnalytics === "undefined") return;
    AttendanceAnalytics.renderAttendanceComboChart(
      "chart-months-in-year",
      "monthsInYear",
      months,
      { ...meta, month: meta.report_month },
      labels,
      {
        medianLine: false,
        barColors: (m) => (m.total_participants === maxTotal ? gold : series),
        tooltipTitle: (m) => m.month_label,
        labels: AttendanceAnalytics.ATTENDANCE_COMBO_LABELS_PARTICIPANT,
      }
    );
    if (!document.getElementById("table-months-in-year")) return;
    const avgRender = (r) => AttendanceAnalytics.formatHeatmapMetric("avg", r.avg_per_edition);
    const medRender = (r) => AttendanceAnalytics.formatHeatmapMetric("avg", r.median_per_edition);
    makeSortableTable(
      "table-months-in-year",
      months,
      [
        { key: "month_label" },
        { key: "total_participants", render: (r) => numberFmt.format(r.total_participants) },
        { key: "editions_count" },
        { key: "avg_per_edition", render: avgRender },
        { key: "median_per_edition", render: medRender },
      ],
      { collapseAfter: 12 }
    );
  }

  function renderCumulativeTrendChart(monthlyCumulative, meta) {
    const root = document.getElementById("cumulative-trend-explorer");
    if (!root || !window.CumulativeTrendChart) return;
    CumulativeTrendChart.mount(root, monthlyCumulative, meta);
  }

  function renderHistoriaAnalytics(data) {
    const meta = data.meta;
    renderMonthlyInYear(data.monthly_in_year, meta);
    if (typeof AttendanceAnalytics !== "undefined") {
      if (data.yearly_attendance?.length) {
        AttendanceAnalytics.renderYearlyAttendanceChart(data.yearly_attendance, meta);
      }
      if (data.attendance_heatmaps && HEATMAP_UI_YEAR) {
        AttendanceAnalytics.renderAttendanceHeatmaps(data.attendance_heatmaps, HEATMAP_UI_YEAR);
      }
    }
    renderCumulativeTrendChart(data.monthly_cumulative, meta);
    if (document.getElementById("finish-time-historia-host")) {
      mountFinishTimeBlock("finish-time-historia", "all", "");
    }
  }

  let yearFinishTimeDistribution = null;
  let yearReportMeta = null;
  let yearSummarySnapshot = null;
  let ageCategoriesYear = null;

  function finishTimeHostIsVisible(host) {
    let el = host;
    while (el && el !== document.body) {
      if (el.hidden) return false;
      el = el.parentElement;
    }
    return true;
  }

  function finishTimeCaptionText(model) {
    const yr = yearReportMeta?.year_label || yearReportMeta?.year || "roku";
    const scopeNote =
      model?._scopeCaption ||
      "każdy start z czasem we wszystkich edycjach roku kalendarzowego";
    return `Łącznie ${numberFmt.format(model.total_timed_finishes)} startów (${scopeNote}, ${yr}) — nie tylko podium ani osobiste rekordy z tabel powyżej. Koszyki co 1 min (15:00–55:00); skrajne: poniżej 15 i powyżej 55 min; puste minuty w środku ukryte.`;
  }

  function remountFinishTimeHostsIn(container) {
    if (!container || !yearFinishTimeDistribution) return;
    requestAnimationFrame(() => {
      paintAllFinishTimeScopeKpis(container);
      container.querySelectorAll("[data-finish-dynamic-host]").forEach((host) => {
        const mountId = host.dataset.finishDynamicHost;
        if (!mountId) return;
        if (!host.querySelector(`[data-finish-mount="${mountId}"]`)) {
          mountFinishTimeBlock(
            mountId,
            host.dataset.finishScope || "all",
            host.dataset.finishTitle || ""
          );
        } else {
          paintFinishTimeMount(mountId, yearFinishTimeDistribution.default_bin_seconds || 60);
          const chart = charts[`finishTime_${mountId}`];
          if (chart) chart.resize();
        }
      });
    });
  }

  function registerFinishTimeBarLabelsPlugin() {
    if (typeof Chart === "undefined") return;
    if (Chart.registry.plugins.get("finishTimeBarLabels")) return;
    Chart.register({
      id: "finishTimeBarLabels",
      afterDatasetsDraw(chart) {
        if (!chart.options.plugins?.finishTimeBarLabels?.enabled) return;
        const brackets = chart.data.datasets[0]?._brackets;
        if (!brackets?.length) return;
        const { ctx } = chart;
        const meta = chart.getDatasetMeta(0);
        const fsMain = brackets.length > 35 ? 11 : 13;
        const fsPct = fsMain - 1;
        ctx.save();
        ctx.textAlign = "center";
        ctx.fillStyle = cssVar("--text-primary") || "#1a2e35";
        meta.data.forEach((bar, i) => {
          const b = brackets[i];
          if (!b?.count) return;
          const x = bar.x;
          let y = bar.y - 6;
          ctx.font = `800 ${fsMain}px system-ui, sans-serif`;
          ctx.fillText(String(b.count), x, y);
          y -= fsMain + 2;
          ctx.font = `700 ${fsPct}px system-ui, sans-serif`;
          ctx.fillText(`${pctFmt.format(b.pct)}%`, x, y);
        });
        ctx.restore();
      },
    });
  }

  function finishTimeBinBlockHtml(mountId, title, scope) {
    const titleHtml = title
      ? `<h4 class="finish-time-bin-title">${escapeHtml(title)}</h4>`
      : "";
    return `<div class="finish-time-bin-section" data-finish-mount="${escapeHtml(mountId)}" data-finish-scope="${escapeHtml(scope)}">
      ${titleHtml}
      <p class="chart-caption finish-time-bin-caption" id="${escapeHtml(mountId)}-caption"></p>
      <div class="chart-card">
        <div class="chart-canvas-wrap finish-time-bin-canvas-wrap" id="${escapeHtml(mountId)}-wrap"><canvas id="${escapeHtml(mountId)}-chart" aria-label="${escapeHtml(title || "Rozkład czasów")}"></canvas></div>
      </div>
      <details class="heatmap-table-disclosure">
        <summary>Tabela — przedziały czasowe</summary>
        <div class="table-card table-card-nested heatmap-table-card">
          <div class="table-scroll">
            <table class="data-table" id="${escapeHtml(mountId)}-table" data-default-sort="min_seconds" data-default-dir="asc">
              <thead><tr><th data-key="label">Przedział</th><th data-key="count">Startów</th><th data-key="pct">%</th></tr></thead>
              <tbody></tbody>
            </table>
          </div>
        </div>
      </details>
    </div>`;
  }

  function formatDurationMmSs(totalSeconds) {
    if (totalSeconds == null || Number.isNaN(totalSeconds)) return null;
    const sec = Math.max(0, Math.round(totalSeconds));
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m}:${String(s).padStart(2, "0")}`;
  }

  function representativeSecondsForBracket(b) {
    if (!b) return null;
    if (b.min_seconds === 0) return 14 * 60 + 30;
    if (b.min_seconds >= 3300) return 56 * 60;
    return b.min_seconds + 30;
  }

  function medianSecondsFromBrackets(brackets) {
    if (!brackets?.length) return null;
    const slots = [];
    brackets.forEach((b) => {
      if (!b?.count) return;
      const sec = representativeSecondsForBracket(b);
      if (sec == null) return;
      slots.push({ sec, count: b.count });
    });
    if (!slots.length) return null;
    slots.sort((a, b) => a.sec - b.sec);
    const total = slots.reduce((sum, x) => sum + x.count, 0);
    const midIdx = Math.floor((total - 1) / 2);
    let seen = 0;
    for (const slot of slots) {
      seen += slot.count;
      if (seen > midIdx) return slot.sec;
    }
    return slots[slots.length - 1].sec;
  }

  function finishTimeScopeBinModel(dist, scope) {
    const binSets = finishTimeScopeBinSets(dist, scope);
    if (!binSets) return null;
    return binSets["60"] || binSets[Object.keys(binSets)[0]] || null;
  }

  function ensureScopeSummaryMedian(scope, summary) {
    if (!summary || summary.median_time) return summary;
    const model = finishTimeScopeBinModel(yearFinishTimeDistribution, scope);
    const sec = medianSecondsFromBrackets(model?.brackets);
    if (sec == null) return summary;
    return { ...summary, median_time: formatDurationMmSs(sec) };
  }

  function finishTimeScopeSummary(scope) {
    const dist = yearFinishTimeDistribution;
    const summaries = dist?.summaries;
    if (scope === "women") {
      if (summaries?.women) return ensureScopeSummaryMedian(scope, summaries.women);
      const ys = yearSummarySnapshot;
      if (!ys) return null;
      const timed = dist?.women?.["60"]?.total_timed_finishes;
      return ensureScopeSummaryMedian(scope, {
        starts: ys.women_count,
        timed_finishes: timed ?? ys.women_count,
        avg_time: ys.avg_time_f,
        median_time: ys.median_time_f ?? null,
        best_time: ys.best_time_f,
      });
    }
    if (scope === "men") {
      if (summaries?.men) return ensureScopeSummaryMedian(scope, summaries.men);
      const ys = yearSummarySnapshot;
      if (!ys) return null;
      const timed = dist?.men?.["60"]?.total_timed_finishes;
      return ensureScopeSummaryMedian(scope, {
        starts: ys.men_count,
        timed_finishes: timed ?? ys.men_count,
        avg_time: ys.avg_time_m,
        median_time: ys.median_time_m ?? null,
        best_time: ys.best_time_m,
      });
    }
    if (scope.startsWith("cat:")) {
      const code = scope.slice(4);
      if (summaries?.by_category?.[code]) {
        return ensureScopeSummaryMedian(scope, summaries.by_category[code]);
      }
      const gender = categoryGenderFromCode(code);
      const list =
        gender === "K"
          ? ageCategoriesYear?.women
          : gender === "M"
            ? ageCategoriesYear?.men
            : null;
      const row = list?.find((e) => e.category === code);
      if (!row) return null;
      const binModel = dist?.by_category?.[code]?.["60"];
      return ensureScopeSummaryMedian(scope, {
        starts: row.count,
        timed_finishes: binModel?.total_timed_finishes ?? row.count,
        avg_time: row.avg_time,
        median_time: row.median_time ?? null,
        best_time: row.best_time,
      });
    }
    return null;
  }

  function finishTimeScopeKpiMarkup(scope) {
    const summary = finishTimeScopeSummary(scope);
    if (!summary) return "";
    const timeValue = (v) =>
      `<span class="kpi-value kpi-value--time">${escapeHtml(orDash(v))}</span>`;
    const tiles = [
      { label: "Startów w roku", html: `<span class="kpi-value">${escapeHtml(numberFmt.format(summary.starts || 0))}</span>` },
      {
        label: "Z czasem",
        html: `<span class="kpi-value">${escapeHtml(numberFmt.format(summary.timed_finishes || 0))}</span>`,
      },
      { label: "Średni czas", html: timeValue(summary.avg_time) },
      { label: "Mediana czasu", html: timeValue(summary.median_time) },
      { label: "Najlepszy czas", html: timeValue(summary.best_time) },
    ];
    const tilesHtml = tiles
      .map(
        (t) =>
          `<div class="kpi-tile">${t.html}<span class="kpi-label">${escapeHtml(t.label)}</span></div>`
      )
      .join("");
    return `<h3 class="ranking-section-title">Frekwencja i czasy w roku</h3>
      <p class="chart-caption">Wszystkie starty w roku kalendarzowym w tym zakresie (nie tylko podium powyżej).</p>
      <div class="kpi-grid finish-time-scope-kpi">${tilesHtml}</div>`;
  }

  function finishTimeKpiHostHtml(mountId, scope) {
    return `<div id="${mountId}-kpi" class="finish-time-scope-kpi-host" data-finish-kpi-scope="${escapeHtml(scope)}"></div>`;
  }

  function paintFinishTimeScopeKpi(hostOrId, scope) {
    const host =
      typeof hostOrId === "string" ? document.getElementById(hostOrId) : hostOrId;
    if (!host) return;
    const scopeKey = scope || host.dataset.finishKpiScope;
    if (!scopeKey) return;
    host.innerHTML = finishTimeScopeKpiMarkup(scopeKey);
  }

  function paintAllFinishTimeScopeKpis(root) {
    const scope = root || document;
    scope.querySelectorAll(".finish-time-scope-kpi-host[data-finish-kpi-scope]").forEach((host) => {
      paintFinishTimeScopeKpi(host);
    });
  }

  function finishTimeScopeBinSets(dist, scope) {
    if (!dist) return null;
    if (scope === "all") return dist.all;
    if (scope === "women") return dist.women;
    if (scope === "men") return dist.men;
    if (scope.startsWith("cat:")) {
      const code = scope.slice(4);
      return dist.by_category?.[code] || null;
    }
    return dist.all;
  }

  function visibleFinishTimeBrackets(brackets) {
    if (!brackets?.length) return [];
    if (brackets.length <= 2) return brackets.slice();
    const head = brackets[0];
    const tail = brackets[brackets.length - 1];
    const middle = brackets.slice(1, -1).filter((b) => b.count > 0);
    return [head, ...middle, tail];
  }

  function paintFinishTimeMount(mountId, binSeconds) {
    const section = document.querySelector(`[data-finish-mount="${mountId}"].finish-time-bin-section`);
    if (!section || !yearFinishTimeDistribution) return;
    const scope = section.dataset.finishScope || "all";
    const binSets = finishTimeScopeBinSets(yearFinishTimeDistribution, scope);
    const model =
      binSets?.[String(binSeconds)] || binSets?.["60"] || binSets?.[Object.keys(binSets || {})[0]];
    const canvas = document.getElementById(`${mountId}-chart`);
    const caption = document.getElementById(`${mountId}-caption`);
    const wrap = document.getElementById(`${mountId}-wrap`);
    const tableId = `${mountId}-table`;
    const chartKey = `finishTime_${mountId}`;
    if (!canvas) return;

    const bracketsRaw = model?.brackets || [];
    const brackets = visibleFinishTimeBrackets(bracketsRaw);
    if (!model?.total_timed_finishes) {
      destroyChart(chartKey);
      if (caption) caption.textContent = "Brak zarejestrowanych czasów w tym zakresie.";
      const table = document.getElementById(tableId);
      if (table?.querySelector("tbody")) table.querySelector("tbody").innerHTML = "";
      return;
    }
    if (caption) {
      const scopeCaptions = {
        all: "każdy start z czasem we wszystkich edycjach roku kalendarzowego",
        women: "wszystkie starty kobiet z czasem w roku",
        men: "wszystkie starty mężczyzn z czasem w roku",
      };
      if (scope.startsWith("cat:")) {
        model._scopeCaption = `wszystkie starty w kategorii ${scope.slice(4)} w roku (wg kategorii przy mecie)`;
      } else {
        model._scopeCaption = scopeCaptions[scope] || scopeCaptions.all;
      }
      caption.textContent = finishTimeCaptionText(model);
    }
    if (wrap) {
      const h = Math.min(480, Math.max(280, 200 + Math.ceil(brackets.length / 4) * 8));
      wrap.style.height = `${h}px`;
    }

    registerFinishTimeBarLabelsPlugin();
    destroyChart(chartKey);
    const muted = cssVar("--text-muted");
    const grid = cssVar("--gridline");
    const color = cssVar("--series-1");
    const dataset = {
      label: "Startów",
      data: brackets.map((b) => b.count),
      _brackets: brackets,
      backgroundColor: color,
      borderRadius: 3,
      maxBarThickness: brackets.length > 50 ? 10 : brackets.length > 25 ? 16 : 28,
    };
    charts[chartKey] = new Chart(canvas, {
      type: "bar",
      data: { labels: brackets.map((b) => b.label), datasets: [dataset] },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        layout: { padding: { top: 36 } },
        plugins: {
          legend: { display: false },
          finishTimeBarLabels: { enabled: true },
          tooltip: {
            callbacks: {
              label: (ctx) => {
                const b = brackets[ctx.dataIndex];
                if (!b) return "";
                return [
                  `${numberFmt.format(b.count)} startów`,
                  `${pctFmt.format(b.pct)}\u00a0%`,
                ];
              },
            },
          },
        },
        scales: {
          x: {
            ticks: {
              color: muted,
              maxRotation: 90,
              minRotation: brackets.length > 30 ? 90 : 45,
              autoSkip: brackets.length > 40,
              maxTicksLimit: brackets.length > 40 ? 40 : undefined,
            },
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
    makeSortableTable(tableId, brackets, [
      { key: "label" },
      { key: "count", render: (r) => numberFmt.format(r.count) },
      { key: "pct", render: (r) => `${pctFmt.format(r.pct)}\u00a0%` },
    ]);
  }

  function mountFinishTimeBlock(mountId, scope, title) {
    const host = document.getElementById(`${mountId}-host`);
    if (!host) return;
    host.innerHTML = finishTimeBinBlockHtml(mountId, title, scope);
    const defaultBin = yearFinishTimeDistribution?.default_bin_seconds || 60;
    paintFinishTimeMount(mountId, defaultBin);
  }

  function finishTimeHostPlaceholder(mountId, scope, title) {
    return `<div id="${mountId}-host" data-finish-dynamic-host="${escapeHtml(mountId)}" data-finish-scope="${escapeHtml(scope)}" data-finish-title="${escapeHtml(title)}"></div>`;
  }

  function refreshFinishTimeDynamicMounts(onlyVisible = false) {
    document.querySelectorAll("[data-finish-dynamic-host]").forEach((host) => {
      if (onlyVisible && !finishTimeHostIsVisible(host)) return;
      const mountId = host.dataset.finishDynamicHost;
      if (!mountId) return;
      mountFinishTimeBlock(mountId, host.dataset.finishScope || "all", host.dataset.finishTitle || "");
    });
  }

  function enrichEditionsForYear(editions) {
    if (!editions?.length) return [];
    const maxAtt = Math.max(...editions.map((e) => e.participants_count ?? 0));
    let minM = Infinity;
    let minF = Infinity;
    editions.forEach((e) => {
      const sm = parseTimeToSeconds(e.best_time_m);
      const sf = parseTimeToSeconds(e.best_time_f);
      if (sm != null) minM = Math.min(minM, sm);
      if (sf != null) minF = Math.min(minF, sf);
    });
    return editions.map((e) => ({
      ...e,
      _peakAttendance: (e.participants_count ?? 0) === maxAtt && maxAtt > 0,
      _bestTimeM: (() => {
        const s = parseTimeToSeconds(e.best_time_m);
        return s != null && s === minM;
      })(),
      _bestTimeF: (() => {
        const s = parseTimeToSeconds(e.best_time_f);
        return s != null && s === minF;
      })(),
    }));
  }

  function editionChartBarColor(e, colors) {
    if (e._peakAttendance) return colors.gold;
    if (e._bestTimeM && e._bestTimeF) return colors.bestBoth;
    if (e._bestTimeM) return colors.bestM;
    if (e._bestTimeF) return colors.bestF;
    return colors.base;
  }

  function renderEditionsAttendanceChart(editions) {
    const canvas = document.getElementById("chart-editions-in-year");
    if (!canvas || typeof Chart === "undefined" || !editions.length) return;
    const wrap = canvas.closest(".editions-year-chart-wrap");
    if (wrap) wrap.style.height = "280px";
    destroyChart("editionsInYear");
    const muted = cssVar("--text-muted");
    const grid = cssVar("--gridline");
    const colors = {
      base: cssVar("--series-1"),
      gold: cssVar("--brand-gold"),
      bestM: cssVar("--brand-teal"),
      bestF: cssVar("--series-2"),
      bestBoth: cssVar("--brand-teal"),
    };
    const labels = editions.map((e) => `#${e.edition_number}`);
    const totalAtt = editions.reduce((s, e) => s + (e.participants_count ?? 0), 0);
    const yearAvg = Math.round((totalAtt / editions.length) * 10) / 10;
    const avgLineColor = cssVar("--series-3") || cssVar("--text-secondary");
    const avgLabel = `Średnia w roku (${yearAvg.toLocaleString("pl-PL")})`;
    charts.editionsInYear = new Chart(canvas, {
      type: "bar",
      data: {
        labels,
        datasets: [
          {
            type: "bar",
            label: "Uczestnicy",
            data: editions.map((e) => e.participants_count),
            backgroundColor: editions.map((e) => editionChartBarColor(e, colors)),
            borderRadius: 3,
            maxBarThickness: 14,
            order: 2,
          },
          {
            type: "line",
            label: avgLabel,
            data: editions.map(() => yearAvg),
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
                const ds = chart.data.datasets[1];
                return [
                  {
                    text: ds?.label || avgLabel,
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
                const i = items[0]?.dataIndex ?? 0;
                const e = editions[i];
                return e ? `#${e.edition_number} · ${dateFmt(e.date)}` : "";
              },
              label: (ctx) => {
                if (ctx.datasetIndex === 1) {
                  return `Średnia w roku: ${yearAvg.toLocaleString("pl-PL")}`;
                }
                return `Uczestnicy: ${numberFmt.format(ctx.parsed.y ?? 0)}`;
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

  function editionRefsShort(list) {
    return list
      .map((e) => `#${e.edition_number}`)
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

  function renderEditionsTableSummary(rows) {
    const root = document.getElementById("editions-table-summary");
    const kpiRoot = document.getElementById("editions-table-summary-kpi");
    const notesRoot = document.getElementById("editions-table-summary-notes");
    if (!root || !kpiRoot || !notesRoot) return;
    if (!rows?.length) {
      root.hidden = true;
      return;
    }
    const n = rows.length;
    const totalP = rows.reduce((s, e) => s + (e.participants_count ?? 0), 0);
    const totalW = rows.reduce((s, e) => s + (e.women_count ?? 0), 0);
    const totalM = rows.reduce((s, e) => s + (e.men_count ?? 0), 0);
    const totalVol = rows.reduce((s, e) => s + (e.volunteers_count ?? 0), 0);
    const avgAtt = Math.round((totalP / n) * 10) / 10;
    const counts = rows.map((e) => e.participants_count ?? 0);
    const minAtt = Math.min(...counts);
    const maxAtt = Math.max(...counts);
    const medAtt = medianOfNumbers(counts);
    const medAttRounded = medAtt != null ? Math.round(medAtt * 10) / 10 : null;
    const wPct = totalP > 0 ? (100 * totalW) / totalP : 0;
    const vols = rows.map((e) => e.volunteers_count ?? 0);
    const minVol = Math.min(...vols);
    const maxVol = Math.max(...vols);
    const avgVol = Math.round((totalVol / n) * 10) / 10;

    let maxCoeff = null;
    let maxCoeffEd = null;
    rows.forEach((e) => {
      const c = e.best_age_coefficient;
      if (c == null) return;
      if (maxCoeff == null || c > maxCoeff) {
        maxCoeff = c;
        maxCoeffEd = e;
      }
    });

    const peaks = rows.filter((e) => e._peakAttendance);
    const lows = rows.filter((e) => (e.participants_count ?? 0) === minAtt);
    const bestMRows = rows.filter((e) => e._bestTimeM && e.best_time_m);
    const bestFRows = rows.filter((e) => e._bestTimeF && e.best_time_f);
    const aboveAvg = rows.filter((e) => (e.participants_count ?? 0) > avgAtt).length;
    const belowAvg = rows.filter((e) => (e.participants_count ?? 0) < avgAtt).length;
    const onAvg = n - aboveAvg - belowAvg;

    const tiles = [
      { label: "Suma startów", value: numberFmt.format(totalP) },
      {
        label: "Kobiety / mężczyźni",
        value: `${numberFmt.format(totalW)} / ${numberFmt.format(totalM)}`,
      },
      { label: "Średnia na edycję", value: avgAtt.toLocaleString("pl-PL") },
      {
        label: "Mediana frekwencji",
        value: medAttRounded != null ? medAttRounded.toLocaleString("pl-PL") : "–",
      },
      { label: "Min. / maks. osób", value: `${minAtt} / ${maxAtt}` },
      { label: "Wolontariusze łącznie", value: numberFmt.format(totalVol) },
      { label: "Śr. wolontariuszy / ed.", value: avgVol.toLocaleString("pl-PL") },
    ];
    kpiRoot.innerHTML = tiles
      .map(
        (t) =>
          `<div class="kpi-tile"><span class="kpi-value">${escapeHtml(String(t.value))}</span><span class="kpi-label">${escapeHtml(t.label)}</span></div>`
      )
      .join("");

    const notes = [];
    if (totalP > 0) {
      notes.push(`Udział kobiet w startach: ${pctFmt.format(wPct)}\u00a0% (reszta mężczyźni).`);
    }
    notes.push(
      `Frekwencja: ${aboveAvg} edycji powyżej średniej (${avgAtt.toLocaleString("pl-PL")}), ` +
        `${belowAvg} poniżej${onAvg ? `, ${onAvg} równych średniej` : ""}.`
    );
    if (peaks.length) {
      notes.push(
        `Szczyt frekwencji (${maxAtt} os.): ${editionRefsShort(peaks)}.` +
          (peaks.length > 1 ? " Remis — wszystkie wyróżnione w tabeli." : "")
      );
    }
    if (minAtt < maxAtt && lows.length) {
      notes.push(`Najsłabsza frekwencja (${minAtt} os.): ${editionRefsShort(lows)}.`);
    }
    if (bestMRows.length) {
      notes.push(
        `Najlepszy czas mężczyzn w roku (${bestMRows[0].best_time_m}): edycje ${editionRefsShort(bestMRows)}.`
      );
    }
    if (bestFRows.length) {
      notes.push(
        `Najlepszy czas kobiet w roku (${bestFRows[0].best_time_f}): edycje ${editionRefsShort(bestFRows)}.`
      );
    }
    if (maxCoeff != null && maxCoeffEd) {
      notes.push(
        `Najwyższy współczynnik wieku w tabeli: ${maxCoeff} (edycja #${maxCoeffEd.edition_number}, ${dateFmt(maxCoeffEd.date)}).`
      );
    }
    notes.push(
      `Wolontariusze na edycję: od ${numberFmt.format(minVol)} do ${numberFmt.format(maxVol)}.`
    );

    notesRoot.innerHTML = notes.map((line) => `<li>${escapeHtml(line)}</li>`).join("");
    root.hidden = false;
  }

  function renderEditions(editions) {
    const rows = enrichEditionsForYear(editions || []);
    if (!rows.length) return;
    if (document.getElementById("chart-editions-in-year")) {
      renderEditionsAttendanceChart(rows);
    }
    if (!document.getElementById("table-editions")) return;
    makeSortableTable(
      "table-editions",
      rows,
      [
        { key: "edition_number", render: (r) => "#" + r.edition_number },
        { key: "date", render: (r) => dateFmt(r.date) },
        {
          key: "participants_count",
          cellClass: (r) => (r._peakAttendance ? "edition-cell-peak-attendance" : ""),
        },
        { key: "women_count" },
        { key: "men_count" },
        { key: "avg_time_m" },
        { key: "avg_time_f" },
        { key: "best_time_m", cellClass: (r) => (r._bestTimeM ? "edition-cell-best-m" : "") },
        { key: "best_time_f", cellClass: (r) => (r._bestTimeF ? "edition-cell-best-f" : "") },
        { key: "median_time" },
        { key: "best_age_coefficient" },
        { key: "volunteers_count" },
      ],
      { rowClass: (r) => (r._peakAttendance ? "edition-row-peak-attendance" : "") }
    );
    renderEditionsTableSummary(rows);
  }

  function enrichAgeCategoryRows(rows) {
    if (!rows?.length) return [];
    const maxCount = Math.max(0, ...rows.map((r) => r.count ?? 0));
    let minSec = Infinity;
    rows.forEach((r) => {
      const s = parseTimeToSeconds(r.best_time);
      if (s != null) minSec = Math.min(minSec, s);
    });
    return rows.map((r) => {
      const bs = parseTimeToSeconds(r.best_time);
      return {
        ...r,
        _topCount: (r.count ?? 0) === maxCount && maxCount > 0,
        _bestTimeInYear: bs != null && bs === minSec,
      };
    });
  }

  function withBestDisplay(rows) {
    return rows.map((r) => ({
      ...r,
      best_display: r.best_time ? `${r.best_time} — ${r.best_name}` : "–",
    }));
  }

  function ageCategoryBand(code) {
    const raw = String(code || "").trim();
    const upper = raw.toUpperCase();
    if (upper === "JW10" || upper === "JM10") return "0-10";
    const m = raw.match(/(\d+-\d+)$/);
    return m ? m[1] : raw;
  }

  const agePairedPctFmt = new Intl.NumberFormat("pl-PL", {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  });

  function createAgePairedBarLabelsPlugin(totalWomen, totalMen) {
    function labelFor(count, total) {
      if (!count) return null;
      const pct = total > 0 ? (count / total) * 100 : 0;
      return `${numberFmt.format(count)} · ${agePairedPctFmt.format(pct)}\u00a0%`;
    }
    function drawLabel(ctx, text, x, y, { inside, align }) {
      const font = '700 12px "Segoe UI", system-ui, sans-serif';
      ctx.font = font;
      ctx.textBaseline = "middle";
      ctx.textAlign = align;
      if (inside) {
        ctx.lineJoin = "round";
        ctx.miterLimit = 2;
        ctx.lineWidth = 3.5;
        ctx.strokeStyle = "rgba(0, 0, 0, 0.45)";
        ctx.strokeText(text, x, y);
        ctx.fillStyle = "#ffffff";
        ctx.fillText(text, x, y);
      } else {
        ctx.fillStyle = cssVar("--text") || "#111111";
        ctx.fillText(text, x, y);
      }
    }
    return {
      id: "agePairedBarLabels",
      afterDatasetsDraw(chart) {
        const { ctx, data } = chart;
        ctx.save();
        const font = '700 12px "Segoe UI", system-ui, sans-serif';
        ctx.font = font;
        const padInside = 8;
        const padOutside = 6;
        [0, 1].forEach((datasetIndex) => {
          const meta = chart.getDatasetMeta(datasetIndex);
          const total = datasetIndex === 0 ? totalWomen : totalMen;
          if (meta.hidden) return;
          meta.data.forEach((bar, index) => {
            const raw = data.datasets[datasetIndex].data[index];
            const count = Math.abs(raw ?? 0);
            const text = labelFor(count, total);
            if (!text) return;
            const textW = ctx.measureText(text).width;
            const { x, y, base } = bar.getProps(["x", "y", "base"], true);
            const barWidth = Math.abs(x - base);
            const useInside = barWidth >= textW + padInside * 2;
            if (useInside) {
              drawLabel(ctx, text, (x + base) / 2, y, { inside: true, align: "center" });
            } else {
              const edge =
                datasetIndex === 0 ? Math.min(x, base) - padOutside : Math.max(x, base) + padOutside;
              drawLabel(ctx, text, edge, y, {
                inside: false,
                align: datasetIndex === 0 ? "right" : "left",
              });
            }
          });
        });
        ctx.restore();
      },
    };
  }

  function ageBandSortKey(band) {
    const m = String(band).match(/^(\d+)/);
    return m ? parseInt(m[1], 10) : 9999;
  }

  function sortAgeCategoryRows(rows) {
    return rows.slice().sort((a, b) => {
      const ba = ageCategoryBand(a.category);
      const bb = ageCategoryBand(b.category);
      const byAge = ageBandSortKey(ba) - ageBandSortKey(bb);
      if (byAge !== 0) return byAge;
      return String(a.category).localeCompare(String(b.category), "pl");
    });
  }

  function buildAgeCategoryPairs(women, men) {
    const wMap = new Map(women.map((r) => [ageCategoryBand(r.category), r]));
    const mMap = new Map(men.map((r) => [ageCategoryBand(r.category), r]));
    const bands = new Set([...wMap.keys(), ...mMap.keys()]);
    return [...bands]
      .sort((a, b) => ageBandSortKey(a) - ageBandSortKey(b))
      .map((band) => ({
        band,
        women: wMap.get(band)?.count ?? 0,
        men: mMap.get(band)?.count ?? 0,
      }));
  }

  function renderAgeCategoryPairedChart(pairs) {
    const canvas = document.getElementById("chart-age-cat-paired");
    if (!canvas || typeof Chart === "undefined" || !pairs.length) return;
    const wrap = canvas.closest(".age-cat-paired-wrap");
    if (wrap) {
      wrap.style.height = `${Math.max(280, pairs.length * 36 + 48)}px`;
    }
    destroyChart("agePaired");
    const totalWomen = pairs.reduce((s, p) => s + p.women, 0);
    const totalMen = pairs.reduce((s, p) => s + p.men, 0);
    const maxVal = Math.max(1, ...pairs.map((p) => Math.max(p.women, p.men)));
    const tickStep = maxVal <= 20 ? 2 : maxVal <= 50 ? 5 : maxVal <= 120 ? 10 : 20;
    const axisMax = Math.ceil(maxVal / tickStep) * tickStep;
    const grid = cssVar("--gridline");
    const muted = cssVar("--text-muted");
    charts.agePaired = new Chart(canvas, {
      plugins: [createAgePairedBarLabelsPlugin(totalWomen, totalMen)],
      type: "bar",
      data: {
        labels: pairs.map((p) => p.band),
        datasets: [
          {
            label: "Kobiety",
            data: pairs.map((p) => -p.women),
            backgroundColor: cssVar("--series-2"),
            borderRadius: 4,
            maxBarThickness: 22,
          },
          {
            label: "Mężczyźni",
            data: pairs.map((p) => p.men),
            backgroundColor: cssVar("--series-1"),
            borderRadius: 4,
            maxBarThickness: 22,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        indexAxis: "y",
        datasets: {
          bar: {
            grouped: false,
            categoryPercentage: 0.85,
            barPercentage: 0.9,
          },
        },
        plugins: {
          legend: { display: false },
          tooltip: {
            callbacks: {
              label: (ctx) => {
                const v = Math.abs(ctx.parsed.x ?? 0);
                return `${ctx.dataset.label}: ${numberFmt.format(v)}`;
              },
            },
          },
        },
        scales: {
          x: {
            min: -axisMax,
            max: axisMax,
            grid: { color: grid },
            ticks: {
              color: muted,
              callback: (v) => numberFmt.format(Math.abs(Number(v))),
              stepSize: tickStep,
            },
          },
          y: {
            grid: { display: false },
            ticks: { color: muted, font: { weight: "600" } },
          },
        },
      },
    });
  }

  function renderDemografia(ageCat, meta) {
    if (!ageCat) return;
    setText("age-cat-year-title", `Kategorie wiekowe w ${meta.year}`);
    const withBandOrder = (rows) => {
      const normalized = rows.map((r) => ({
        ...r,
        category: ageCategoryBand(r.category),
      }));
      return sortAgeCategoryRows(normalized).map((r) => ({
        ...r,
        _bandOrder: ageBandSortKey(r.category),
      }));
    };
    const women = enrichAgeCategoryRows(withBandOrder(withBestDisplay(ageCat.women || [])));
    const men = enrichAgeCategoryRows(withBandOrder(withBestDisplay(ageCat.men || [])));
    const ageCatColumns = [
      { key: "category" },
      {
        key: "count",
        cellClass: (r) => (r._topCount ? "age-cat-cell-top-count" : ""),
      },
      { key: "avg_time" },
      {
        key: "best_display",
        cellClass: (r) => (r._bestTimeInYear ? "age-cat-cell-best-time" : ""),
      },
    ];
    makeSortableTable("table-age-cat-year-k", women, ageCatColumns, {
      rowClass: (r) => (r._topCount ? "age-cat-row-top-count" : ""),
    });
    makeSortableTable("table-age-cat-year-m", men, ageCatColumns, {
      rowClass: (r) => (r._topCount ? "age-cat-row-top-count" : ""),
    });
    renderAgeCategoryPairedChart(buildAgeCategoryPairs(women, men));
  }

  function renderHall(data) {
    makeSortableTable("table-perfect-runners", data.perfect_attendance_runners || [], [
      { key: "name" },
      { key: "editions_count" },
    ]);
    makeSortableTable(
      "table-top-runners-year",
      data.top_runners_year || [],
      [{ key: "rank" }, { key: "name" }, { key: "editions_count" }],
      { collapseAfter: 20 }
    );
    if (document.getElementById("unique-runners-caption") && data.unique_runners_count != null) {
      setText(
        "unique-runners-caption",
        `Unikalnych biegaczy z co najmniej jednym startem w roku: ${numberFmt.format(data.unique_runners_count)}.`
      );
    }
  }

  function podiumPlaceCell(entry) {
    if (!entry) return '<td class="podium-place-cell"><span class="podium-empty">–</span></td>';
    return `<td class="podium-place-cell"><span class="podium-inline"><span class="podium-name cell-name">${escapeHtml(entry.name)}</span><span class="podium-time">${escapeHtml(orDash(entry.time))}</span></span></td>`;
  }

  function podiumAtPlace(top, place) {
    if (!top?.length) return null;
    return top.find((row) => row.place === place) || top[place - 1] || null;
  }

  function rankingTabButton(attr, id, label, selected) {
    const safeId = escapeHtml(id);
    return `<button type="button" class="ranking-tab-btn${selected ? " is-active" : ""}" role="tab" aria-selected="${selected}" ${attr}="${safeId}">${escapeHtml(label)}</button>`;
  }

  function editionLabel(edition) {
    return `#${edition.edition_number} · ${dateFmt(edition.date)}`;
  }

  function podiumPlaceNumber(entry) {
    const p = entry.place ?? entry.rank;
    return p === 1 || p === 2 || p === 3 ? p : null;
  }

  function accumulatePodiumTotals(editionRows, topAccessor) {
    const map = new Map();
    for (const er of editionRows || []) {
      const top = topAccessor(er);
      for (const entry of top || []) {
        const place = podiumPlaceNumber(entry);
        if (!place || !entry.name) continue;
        if (!map.has(entry.name)) {
          map.set(entry.name, { name: entry.name, gold: 0, silver: 0, bronze: 0, categories: new Set() });
        }
        const rec = map.get(entry.name);
        if (place === 1) rec.gold += 1;
        else if (place === 2) rec.silver += 1;
        else rec.bronze += 1;
        if (entry.category) rec.categories.add(entry.category);
      }
    }
    return map;
  }

  function accumulateAllCategoryPodiumTotals(editions) {
    const map = new Map();
    for (const edition of editions || []) {
      for (const cat of edition.categories || []) {
        for (const entry of cat.top || []) {
          const place = podiumPlaceNumber(entry);
          if (!place || !entry.name) continue;
          if (!map.has(entry.name)) {
            map.set(entry.name, { name: entry.name, gold: 0, silver: 0, bronze: 0, categories: new Set() });
          }
          const rec = map.get(entry.name);
          if (place === 1) rec.gold += 1;
          else if (place === 2) rec.silver += 1;
          else rec.bronze += 1;
          if (cat.category) rec.categories.add(cat.category);
          else if (entry.category) rec.categories.add(entry.category);
        }
      }
    }
    return map;
  }

  function sortOlympicPodium(rows) {
    return rows.slice().sort((a, b) => {
      if (b.gold !== a.gold) return b.gold - a.gold;
      if (b.silver !== a.silver) return b.silver - a.silver;
      return b.bronze - a.bronze;
    });
  }

  function assignOlympicRanks(sortedRows) {
    let rank = 0;
    let prevTriple = null;
    let position = 0;
    return sortedRows.map((row) => {
      position += 1;
      const triple = `${row.gold}\t${row.silver}\t${row.bronze}`;
      if (triple !== prevTriple) {
        rank = position;
        prevTriple = triple;
      }
      return { ...row, rank };
    });
  }

  function formatPodiumCategories(categorySet) {
    if (!categorySet?.size) return "–";
    return [...categorySet].sort(compareCategory).join(", ");
  }

  function podiumTotalsTableFromMap(map, options = {}) {
    const { showCategories = false } = options;
    const rows = sortOlympicPodium(
      [...map.values()].filter((r) => r.gold + r.silver + r.bronze > 0)
    );
    if (!rows.length) {
      return `<p class="chart-caption">Brak miejsc na podium w tym widoku.</p>`;
    }
    const ranked = assignOlympicRanks(rows);
    const catHead = showCategories ? "<th>Kategorie</th>" : "";
    const head = `<tr><th>Msc</th><th>Uczestnik</th>${catHead}<th>1.</th><th>2.</th><th>3.</th></tr>`;
    const body = ranked
      .map((r) => {
        const catLabel = showCategories ? formatPodiumCategories(r.categories) : "";
        const searchText = [r.name, catLabel].filter(Boolean).join(" ").toLowerCase();
        const catCell = showCategories ? `<td>${escapeHtml(catLabel)}</td>` : "";
        return `<tr data-search-text="${escapeHtml(searchText)}">
          <td>${r.rank}</td>
          <td class="cell-name">${escapeHtml(r.name)}</td>
          ${catCell}
          <td>${numberFmt.format(r.gold)}</td>
          <td>${numberFmt.format(r.silver)}</td>
          <td>${numberFmt.format(r.bronze)}</td>
        </tr>`;
      })
      .join("");
    return `<div class="table-card category-year-panel podium-totals-card">
      <label class="podium-totals-search-wrap">
        <span class="visually-hidden">Szukaj uczestnika</span>
        <input type="search" class="podium-totals-search" placeholder="Szukaj uczestnika…" autocomplete="off" spellcheck="false">
      </label>
      <div class="table-scroll podium-totals-scroll"><table class="data-table podium-totals-table"><thead>${head}</thead><tbody>${body}</tbody></table></div>
    </div>`;
  }

  function podiumTotalsSectionHtml(editionRows, topAccessor, options = {}) {
    const map = accumulatePodiumTotals(editionRows, topAccessor);
    const table = podiumTotalsTableFromMap(map, options);
    return `<h3 class="ranking-section-title">Najczęściej na podium</h3>
      <p class="chart-caption">Klasyfikacja jak na igrzyskach: kolejność wg liczby miejsc 1., potem 2., potem 3. na edycjach w tym widoku.</p>
      ${table}`;
  }

  function podiumEditionTableHtml(editionRows) {
    const head = `<tr><th>Edycja</th><th>1. miejsce</th><th>2. miejsce</th><th>3. miejsce</th></tr>`;
    if (!editionRows?.length) {
      return `<p class="chart-caption">Brak wyników.</p>`;
    }
    const body = editionRows
      .map((row) => {
        const top = row.top || [];
        return `<tr>
          <td>${escapeHtml(editionLabel(row))}</td>
          ${podiumPlaceCell(podiumAtPlace(top, 1))}
          ${podiumPlaceCell(podiumAtPlace(top, 2))}
          ${podiumPlaceCell(podiumAtPlace(top, 3))}
        </tr>`;
      })
      .join("");
    return `<div class="table-card category-year-panel"><div class="table-scroll"><table class="data-table edition-podium-by-edition"><thead>${head}</thead><tbody>${body}</tbody></table></div></div>`;
  }

  function agPlaceCell(entry) {
    if (!entry) return '<td class="podium-place-cell"><span class="podium-empty">–</span></td>';
    const coeff = entry.coefficient != null ? entry.coefficient.toFixed(2) : "–";
    return `<td class="podium-place-cell"><span class="podium-inline"><span class="podium-name cell-name">${escapeHtml(entry.name)}</span><span class="podium-time">${escapeHtml(orDash(entry.time))} · ${coeff}</span></span></td>`;
  }

  function agEditionTableHtml(editions) {
    const head = `<tr><th>Edycja</th><th>1. miejsce</th><th>2. miejsce</th><th>3. miejsce</th></tr>`;
    const body = editions
      .map((edition) => {
        const top = edition.top_age_graded || [];
        return `<tr>
          <td>${escapeHtml(editionLabel(edition))}</td>
          ${agPlaceCell(podiumAtPlace(top, 1))}
          ${agPlaceCell(podiumAtPlace(top, 2))}
          ${agPlaceCell(podiumAtPlace(top, 3))}
        </tr>`;
      })
      .join("");
    return `<div class="table-card category-year-panel"><div class="table-scroll"><table class="data-table edition-podium-by-edition"><thead>${head}</thead><tbody>${body}</tbody></table></div></div>`;
  }

  function categorySortKey(code) {
    const prefixOrder = { JM: 1, JW: 2, SM: 3, SW: 4, VM: 5, VW: 6 };
    const prefix = String(code).slice(0, 2);
    const num = parseInt(String(code).match(/(\d+)/)?.[1] || "9999", 10);
    return [prefixOrder[prefix] || 99, num, code];
  }

  function compareCategory(a, b) {
    const ka = categorySortKey(a);
    const kb = categorySortKey(b);
    for (let i = 0; i < 3; i++) {
      if (ka[i] < kb[i]) return -1;
      if (ka[i] > kb[i]) return 1;
    }
    return 0;
  }

  function categoryGenderFromCode(code) {
    const c = String(code || "");
    if (c.length >= 2 && c.charAt(1) === "W") return "K";
    if (c.length >= 2 && c.charAt(1) === "M") return "M";
    return null;
  }

  function buildCategoryYearMap(editions) {
    const map = new Map();
    for (const edition of editions) {
      for (const cat of edition.categories || []) {
        const code = cat.category;
        if (!code) continue;
        if (!map.has(code)) map.set(code, []);
        map.get(code).push({
          edition_number: edition.edition_number,
          date: edition.date,
          top: cat.top || [],
        });
      }
    }
    for (const rows of map.values()) {
      rows.sort((a, b) => a.date.localeCompare(b.date));
    }
    return map;
  }

  function buildNestedTabPanelsHtml(tabAttr, panelAttr, tabs, firstId, barExtraClass) {
    if (!tabs.length) {
      return "<p class=\"chart-caption\">Brak danych.</p>";
    }
    const barCls = `ranking-tabs-bar${barExtraClass ? ` ${barExtraClass}` : ""}`;
    const bar = tabs
      .map((t, i) => rankingTabButton(tabAttr, t.id, t.label, t.id === firstId || (i === 0 && !firstId)))
      .join("");
    const panels = tabs
      .map((t, i) => {
        const show = t.id === firstId || (i === 0 && !firstId);
        return `<div class="ranking-tab-panel category-year-panel" role="tabpanel" ${panelAttr}="${escapeHtml(t.id)}"${show ? "" : " hidden"}>${t.html}</div>`;
      })
      .join("");
    return `<div class="ranking-tabs" data-nested-tabs data-tab-attr="${tabAttr}" data-panel-attr="${panelAttr}">
      <div class="${barCls}" role="tablist">${bar}</div>
      ${panels}
    </div>`;
  }

  function renderNestedTabPanels(root, tabAttr, panelAttr, tabs, firstId, barExtraClass) {
    if (!root) return;
    root.innerHTML = buildNestedTabPanelsHtml(tabAttr, panelAttr, tabs, firstId, barExtraClass);
  }

  function initNestedTabsDelegates() {
    if (document.body.dataset.nestedTabsBound) return;
    document.body.dataset.nestedTabsBound = "1";
    document.body.addEventListener("click", (e) => {
      const pageBtn = e.target.closest("[data-ranking-page-view]");
      if (pageBtn && pageBtn.closest("#ranking-page-tabs")) {
        const view = pageBtn.dataset.rankingPageView;
        document.querySelectorAll("#ranking-page-tabs [data-ranking-page-view]").forEach((b) => {
          const on = b.dataset.rankingPageView === view;
          b.classList.toggle("is-active", on);
          b.setAttribute("aria-selected", String(on));
        });
        document.querySelectorAll("[data-ranking-page-panel]").forEach((p) => {
          p.hidden = p.dataset.rankingPagePanel !== view;
        });
        const pagePanel = document.querySelector(`[data-ranking-page-panel="${view}"]`);
        remountFinishTimeHostsIn(pagePanel);
        return;
      }
      const nestedBtn = e.target.closest("[data-cat-tab], [data-gender-tab], [data-gender-cat-tab]");
      if (!nestedBtn) return;
      const wrap = nestedBtn.closest("[data-nested-tabs]");
      if (!wrap) return;
      const tabAttr = wrap.dataset.tabAttr;
      const panelAttr = wrap.dataset.panelAttr;
      const tabId = nestedBtn.getAttribute(tabAttr);
      wrap.querySelectorAll(`[${tabAttr}]`).forEach((b) => {
        const on = b.getAttribute(tabAttr) === tabId;
        b.classList.toggle("is-active", on);
        b.setAttribute("aria-selected", String(on));
      });
      wrap.querySelectorAll(`[${panelAttr}]`).forEach((p) => {
        p.hidden = p.getAttribute(panelAttr) !== tabId;
      });
      const nestedPanel = wrap.querySelector(`[${panelAttr}="${tabId}"]`);
      remountFinishTimeHostsIn(nestedPanel);
    });
  }

  function personalBestTableHead(showCoeff) {
    let h = "<tr><th>Msc</th><th>Uczestnik</th><th>Kat.</th><th>Czas</th>";
    if (showCoeff) h += "<th>Wsp.</th>";
    return `${h}<th>Edycja</th></tr>`;
  }

  function personalBestTableBody(rows, showCoeff) {
    if (!rows?.length) return "<tr><td colspan=\"6\">Brak wyników.</td></tr>";
    return rows
      .map((r) => {
        const coeffCell = showCoeff ? `<td>${typeof r.coefficient === "number" ? r.coefficient.toFixed(2) : "–"}</td>` : "";
        return `<tr>
          <td>${r.rank}</td>
          <td class="cell-name">${escapeHtml(r.name)}</td>
          <td>${escapeHtml(orDash(r.category))}</td>
          <td>${escapeHtml(orDash(r.time))}</td>
          ${coeffCell}
          <td>${dateFmt(r.date)}</td>
        </tr>`;
      })
      .join("");
  }

  function personalBestYearSection(best, showCoeff, editionTableHtml, podiumTotalsSectionHtmlArg = "") {
    const top = best?.top_10 || [];
    const all = best?.all || [];
    const colSpan = showCoeff ? 6 : 5;
    const topBody = personalBestTableBody(top, showCoeff);
    const allBody = personalBestTableBody(all, showCoeff);
    return `<h3 class="ranking-section-title">Najlepsza 10 w roku</h3>
      <p class="chart-caption">Osobisty najlepszy wynik każdego uczestnika w sezonie. Przy tym samym czasie (lub współczynniku) — to samo miejsce.</p>
      <div class="table-card">
        <div class="table-scroll"><table class="data-table"><thead>${personalBestTableHead(showCoeff)}</thead><tbody>${topBody || `<tr><td colspan="${colSpan}">—</td></tr>`}</tbody></table></div>
      </div>
      <details class="heatmap-table-disclosure ranking-full-list"><summary>Pełna lista (${numberFmt.format(all.length)} uczestników)</summary>
        <div class="table-scroll"><table class="data-table"><thead>${personalBestTableHead(showCoeff)}</thead><tbody>${allBody}</tbody></table></div>
      </details>
      <h3 class="ranking-section-title">Na edycjach</h3>
      <p class="chart-caption">Pierwsze trzy miejsca na każdej edycji.</p>
      ${editionTableHtml}
      ${podiumTotalsSectionHtmlArg}`;
  }

  function findCategoryBest(yearBest, code) {
    return (yearBest?.categories || []).find((c) => c.category === code);
  }

  function renderGenderYearView(editions, yearBest, rootId) {
    const root = document.getElementById(rootId);
    if (!root) return;
    const women = editions.map((e) => ({
      edition_number: e.edition_number,
      date: e.date,
      top: e.top_women || [],
    }));
    const men = editions.map((e) => ({
      edition_number: e.edition_number,
      date: e.date,
      top: e.top_men || [],
    }));
    renderNestedTabPanels(
      root,
      "data-gender-tab",
      "data-gender-panel",
      [
        {
          id: "kobiety",
          label: "Kobiety",
          html: personalBestYearSection(
            yearBest?.women,
            false,
            podiumEditionTableHtml(women),
            podiumTotalsSectionHtml(women, (r) => r.top)
          ) +
            finishTimeKpiHostHtml("finish-time-rank-k", "women") +
            finishTimeHostPlaceholder("finish-time-rank-k", "women", "Rozkład czasów na mecie — kobiety"),
        },
        {
          id: "mezczyzni",
          label: "Mężczyźni",
          html: personalBestYearSection(
            yearBest?.men,
            false,
            podiumEditionTableHtml(men),
            podiumTotalsSectionHtml(men, (r) => r.top)
          ) +
            finishTimeKpiHostHtml("finish-time-rank-m", "men") +
            finishTimeHostPlaceholder("finish-time-rank-m", "men", "Rozkład czasów na mecie — mężczyźni"),
        },
      ],
      "kobiety",
      "ranking-tabs-bar--sub"
    );
  }

  function categoryCodesForGender(map, gender) {
    return [...map.keys()].filter((code) => categoryGenderFromCode(code) === gender).sort(compareCategory);
  }

  function categoryTabsHtmlForGender(map, yearBest, gender) {
    const codes = categoryCodesForGender(map, gender);
    if (!codes.length) {
      return "<p class=\"chart-caption\">Brak kategorii dla tej płci w danych roku.</p>";
    }
    const tabs = codes.map((code) => {
      const mountId = `finish-time-cat-${code.replace(/[^a-zA-Z0-9_-]/g, "_")}`;
      return {
        id: code,
        label: code,
        html:
          personalBestYearSection(
            findCategoryBest(yearBest, code),
            false,
            podiumEditionTableHtml(map.get(code)),
            podiumTotalsSectionHtml(map.get(code), (r) => r.top)
          ) +
            finishTimeKpiHostHtml(mountId, `cat:${code}`) +
            finishTimeHostPlaceholder(mountId, `cat:${code}`, `Rozkład czasów — ${code}`),
      };
    });
    return buildNestedTabPanelsHtml("data-cat-tab", "data-cat-panel", tabs, codes[0], "ranking-tabs-bar--categories");
  }

  function renderCategoryYearView(editions, yearBest, rootId) {
    const root = document.getElementById(rootId);
    if (!root) return;
    const map = buildCategoryYearMap(editions);
    renderNestedTabPanels(
      root,
      "data-gender-cat-tab",
      "data-gender-cat-panel",
      [
        { id: "kobiety", label: "Kobiety", html: categoryTabsHtmlForGender(map, yearBest, "K") },
        { id: "mezczyzni", label: "Mężczyźni", html: categoryTabsHtmlForGender(map, yearBest, "M") },
      ],
      "kobiety",
      "ranking-tabs-bar--sub"
    );
  }

  function renderAgYearView(editions, yearBest, rootId) {
    const root = document.getElementById(rootId);
    if (!root) return;
    root.innerHTML = personalBestYearSection(
      yearBest?.age_graded,
      true,
      agEditionTableHtml(editions),
      podiumTotalsSectionHtml(editions, (e) => e.top_age_graded)
    );
  }

  function renderAllCategoriesPodiumView(editions, rootId) {
    const root = document.getElementById(rootId);
    if (!root) return;
    const map = accumulateAllCategoryPodiumTotals(editions);
    root.innerHTML = `<h3 class="ranking-section-title">Podium — wszystkie kategorie wiekowe</h3>
      <p class="chart-caption">Łącznie miejsca 1.–3. na podium każdej kategorii wiekowej na każdej edycji. Przy zmianie kategorii w trakcie roku — w kolumnie „Kategorie” wypisane wszystkie, po przecinku.</p>
      ${podiumTotalsTableFromMap(map, { showCategories: true })}`;
  }

  function renderRankingi(editionRankings, yearBest, meta) {
    if (!document.getElementById("ranking-page-tabs")) return;
    const editions = editionRankings?.editions || [];
    setText("edition-rankings-title", `Rankingi — ${meta.year_label || meta.year}`);
    setText(
      "edition-rankings-desc",
      `${editions.length} edycji — nad „Na edycjach”: top 10 roku (osobisty rekord, remisy), pełna lista poniżej.`
    );
    renderGenderYearView(editions, yearBest, "gender-year-root");
    renderAgYearView(editions, yearBest, "ag-year-root");
    renderCategoryYearView(editions, yearBest, "category-year-root");
    renderAllCategoriesPodiumView(editions, "all-categories-podium-root");
    initNestedTabsDelegates();
    initPodiumTotalsSearchDelegates();
    paintAllFinishTimeScopeKpis(document.getElementById("gender-year-root"));
    paintAllFinishTimeScopeKpis(document.getElementById("category-year-root"));
    refreshFinishTimeDynamicMounts(true);
  }

  function initPodiumTotalsSearchDelegates() {
    if (document.body.dataset.podiumTotalsSearchBound) return;
    document.body.dataset.podiumTotalsSearchBound = "1";
    document.body.addEventListener("input", (e) => {
      const input = e.target.closest(".podium-totals-search");
      if (!input) return;
      const card = input.closest(".podium-totals-card");
      if (!card) return;
      const q = input.value.trim().toLowerCase();
      card.querySelectorAll(".podium-totals-table tbody tr").forEach((tr) => {
        const hay = tr.getAttribute("data-search-text") || "";
        tr.hidden = Boolean(q) && !hay.includes(q);
      });
    });
  }

  function renderVolunteers(data) {
    const s = data.year_summary;
    if (document.getElementById("volunteer-kpi-grid") && s) {
      const avg = s.editions_count
        ? (s.volunteers_count / s.editions_count).toLocaleString("pl-PL", {
            minimumFractionDigits: 1,
            maximumFractionDigits: 1,
          })
        : "–";
      const perfect = data.perfect_attendance_volunteers || [];
      const topList = data.top_volunteers_year || [];
      const topSlots = topList.length
        ? Math.max(...topList.map((r) => r.editions_count || 0))
        : null;
      const tiles = [
        { label: "Wolontariuszy w roku", value: numberFmt.format(s.volunteers_count) },
        {
          label: "Unikalnych wolontariuszy",
          value:
            data.unique_volunteers_count != null
              ? numberFmt.format(data.unique_volunteers_count)
              : "–",
        },
        { label: "Edycji w roku", value: numberFmt.format(s.editions_count) },
        { label: "Średnio na edycję", value: avg },
        {
          label: "W rankingu (osób)",
          value: numberFmt.format(topList.length),
        },
        {
          label: "Pełny rok na zmianie",
          value: numberFmt.format(perfect.length),
        },
        {
          label: "Najwięcej zmian w roku",
          value: topSlots != null ? numberFmt.format(topSlots) : "–",
        },
      ];
      setHtml(
        "volunteer-kpi-grid",
        tiles
          .map(
            (t) => `<div class="kpi-tile"><span class="kpi-value">${t.value}</span><span class="kpi-label">${t.label}</span></div>`
          )
          .join("")
      );
    }
    makeSortableTable("table-perfect-volunteers", data.perfect_attendance_volunteers || [], [
      { key: "name" },
      { key: "editions_count" },
    ]);
    makeSortableTable(
      "table-top-volunteers-year",
      data.top_volunteers_year || [],
      [{ key: "rank" }, { key: "name" }, { key: "editions_count" }],
      { collapseAfter: 20 }
    );
    renderVolunteerCharts(data);
  }

  function renderVolunteerCharts(data) {
    if (typeof AttendanceAnalytics === "undefined") return;
    const meta = data.meta;
    const volLabels = AttendanceAnalytics.ATTENDANCE_COMBO_LABELS_VOLUNTEER;
    const volHeatmaps = {
      ...AttendanceAnalytics.HEATMAP_UI_VOLUNTEER,
      copy: { ...AttendanceAnalytics.HEATMAP_UI_VOLUNTEER.copy },
    };
    const monthsInYear = data.volunteer_monthly_in_year;
    if (monthsInYear?.length) {
      const labels = monthsInYear.map((m) => SHORT_MONTH[m.month - 1]);
      AttendanceAnalytics.renderAttendanceComboChart(
        "chart-vol-months-in-year",
        "volMonthsInYear",
        monthsInYear,
        meta,
        labels,
        {
          highlightBar: (m) => m.year === meta.year && m.month === meta.report_month,
          tooltipTitle: (m) => m.month_label || "",
          labels: volLabels,
        }
      );
    }
    const monthly = data.volunteer_monthly_cumulative;
    if (monthly?.length) {
      AttendanceAnalytics.renderLast12MonthsChart(monthly, meta, {
        canvasId: "chart-volunteer-last-12",
        chartKey: "volunteerLast12",
        comboLabels: volLabels,
      });
    }
    if (data.volunteer_yearly_attendance?.length) {
      AttendanceAnalytics.renderYearlyAttendanceChart(data.volunteer_yearly_attendance, meta, {
        canvasId: "chart-volunteer-yearly",
        chartKey: "volunteerYearly",
        tableId: "table-volunteer-yearly",
        comboLabels: volLabels,
      });
    }
    if (data.volunteer_attendance_heatmaps) {
      AttendanceAnalytics.renderAttendanceHeatmaps(data.volunteer_attendance_heatmaps, volHeatmaps);
    }
  }

  function pluralRecordsWord(n) {
    if (n === 1) return "rekord";
    const mod10 = n % 10;
    const mod100 = n % 100;
    if (mod10 >= 2 && mod10 <= 4 && !(mod100 >= 12 && mod100 <= 14)) return "rekordy";
    return "rekordów";
  }

  function pluralRecordsVerb(n) {
    if (n === 1) return "padł";
    const mod10 = n % 10;
    const mod100 = n % 100;
    if (mod10 >= 2 && mod10 <= 4 && !(mod100 >= 12 && mod100 <= 14)) return "padły";
    return "padło";
  }

  function fmtAttendanceBig(entry) {
    if (!entry) return "–";
    return `${numberFmt.format(entry.value)}<span class="record-who">edycja #${entry.edition_number} · ${dateFmt(entry.date)}</span>`;
  }
  function fmtAttendanceCompact(entry) {
    if (!entry) return "–";
    return `${numberFmt.format(entry.value)} osób (edycja #${entry.edition_number}, ${dateFmt(entry.date)})`;
  }
  function fmtTimeBig(entry) {
    if (!entry) return "–";
    return `${entry.value}<span class="record-who">${entry.name} · ${dateFmt(entry.date)}</span>`;
  }
  function fmtTimeCompact(entry) {
    if (!entry) return "–";
    return `${entry.value} — ${entry.name} (${dateFmt(entry.date)})`;
  }
  function fmtCoefficientBig(entry) {
    if (!entry) return "–";
    return `${entry.value.toFixed(2)}<span class="record-who">${entry.name}, ${entry.category} · ${dateFmt(entry.date)}</span>`;
  }
  function fmtCoefficientCompact(entry) {
    if (!entry) return "–";
    return `${entry.value.toFixed(2)} — ${entry.name}, ${entry.category} (${dateFmt(entry.date)})`;
  }

  function recordStatus(comparison) {
    if (comparison.broken) return "broken";
    if (comparison.tied) return "tied";
    return "none";
  }

  function recordPeriodBest(comparison) {
    return comparison.month_best != null ? comparison.month_best : comparison.current;
  }

  function recordStanding(comparison) {
    if (comparison.standing_record != null) return comparison.standing_record;
    if (comparison.broken) return recordPeriodBest(comparison);
    return comparison.previous || recordPeriodBest(comparison);
  }

  function recordChangeBadge(status) {
    if (status === "broken") return `<span class="record-change-tag is-new">NEW</span>`;
    if (status === "tied") return `<span class="record-change-tag is-tied">Wyrównany</span>`;
    return "";
  }

  function recordCardCompareLine(status, comparison, compactFmt) {
    const periodBest = recordPeriodBest(comparison);
    const prior = comparison.previous;
    if (status === "broken") {
      if (prior) return `Poprzedni rekord: ${compactFmt(prior)}`;
      return "Pierwszy rekord w tym zakresie.";
    }
    if (status === "tied" && prior) {
      return `Wyrównano wcześniejszy rekord: ${compactFmt(prior)}`;
    }
    if (status === "none" && periodBest && prior) {
      return `W tym roku najlepiej: ${compactFmt(periodBest)} — rekord nie pobity`;
    }
    if (status === "none" && periodBest && !prior) {
      return "Pierwszy wynik w tym zakresie w historii raportu.";
    }
    return "";
  }

  function recordCard(title, comparison, bigFmt, compactFmt) {
    const status = recordStatus(comparison);
    const cls =
      status === "broken" ? "is-broken" : status === "tied" ? "is-tied" : status === "none" ? "is-unchanged" : "";
    const mainEntry = status === "broken" ? recordPeriodBest(comparison) : recordStanding(comparison);
    const compareLine = recordCardCompareLine(status, comparison, compactFmt);
    const compareHtml = compareLine ? `<div class="record-compare">${compareLine}</div>` : "";
    return `<div class="record-card ${cls}">
      <div class="record-card-head">
        <h4>${title}</h4>
        ${recordChangeBadge(status)}
      </div>
      <div class="record-current">${bigFmt(mainEntry)}</div>
      ${compareHtml}
    </div>`;
  }

  function renderScopeGrid(gridId, scope) {
    if (!document.getElementById(gridId) || !scope) return;
    setHtml(gridId, [
      recordCard("Frekwencja", scope.attendance, fmtAttendanceBig, fmtAttendanceCompact),
      recordCard("Najlepszy czas — mężczyźni", scope.time_m, fmtTimeBig, fmtTimeCompact),
      recordCard("Najlepszy czas — kobiety", scope.time_f, fmtTimeBig, fmtTimeCompact),
      recordCard("Współczynnik wieku", scope.age_coefficient, fmtCoefficientBig, fmtCoefficientCompact),
    ].join(""));
  }

  function categoryStandingColumns() {
    return [
      { key: "category" },
      { key: "time" },
      { key: "name" },
      { key: "date", render: (row) => dateFmt(row.date) },
    ];
  }

  function renderCategoryStandings(detailsId, tableKId, tableMId, standings) {
    const details = document.getElementById(detailsId);
    if (!details) return;
    if (!standings) {
      details.hidden = true;
      return;
    }
    const women = standings.women || [];
    const men = standings.men || [];
    if (!women.length && !men.length) {
      details.hidden = true;
      return;
    }
    details.hidden = false;
    makeSortableTable(tableKId, women, categoryStandingColumns());
    makeSortableTable(tableMId, men, categoryStandingColumns());
  }

  function renderCategoryRecordsTable(tableId, emptyId, categoryRecords) {
    const table = document.getElementById(tableId);
    if (!table) return;
    const rows = (categoryRecords || []).map((c) => ({
      category: c.label,
      status: c.broken ? "🎉 nowy rekord" : "🤝 wyrównany rekord",
      new_time: c.current.value,
      new_name: c.current.name,
      previous_display: c.previous
        ? `${c.previous.value} — ${c.previous.name} (${dateFmt(c.previous.date)})`
        : "–",
    }));
    const emptyNote = document.getElementById(emptyId);
    const card = table.closest(".table-card");
    if (rows.length) {
      if (emptyNote) emptyNote.hidden = true;
      if (card) card.style.display = "";
      makeSortableTable(tableId, rows, [
        { key: "category" },
        { key: "status" },
        { key: "new_time" },
        { key: "new_name" },
        { key: "previous_display" },
      ]);
    } else {
      if (emptyNote) emptyNote.hidden = false;
      if (card) card.style.display = "none";
    }
  }

  function renderYearRecords(records, meta) {
    const banner = document.getElementById("records-summary-banner");
    if (!banner || !records) return;

    const dims = ["attendance", "time_m", "time_f", "age_coefficient"];
    const scopes = [records.overall, records.prior_calendar_years];
    const allComparisons = scopes.flatMap((scope) => (scope ? dims.map((k) => scope[k]) : []));
    const allCategoryRecords = [
      ...(records.category_records_overall || []),
      ...(records.category_records_prior_calendar_years || []),
    ];
    const monthDimKeys = [
      "edition_attendance",
      "month_total_participants",
      "month_avg_per_edition",
      "time_m",
      "time_f",
      "age_coefficient",
    ];
    const monthComparisons = (records.by_month || []).flatMap((m) =>
      monthDimKeys.map((k) => m[k]).filter(Boolean)
    );
    const monthCategory = (records.by_month || []).flatMap((m) => m.category_events || []);
    const brokenCount =
      allComparisons.filter((c) => c && c.broken).length +
      allCategoryRecords.filter((c) => c.broken).length +
      monthComparisons.filter((c) => c.broken).length +
      monthCategory.filter((c) => c.broken).length;
    const tiedCount =
      allComparisons.filter((c) => c && c.tied).length +
      allCategoryRecords.filter((c) => c.tied).length +
      monthComparisons.filter((c) => c.tied).length +
      monthCategory.filter((c) => c.tied).length;

    if (brokenCount > 0) {
      const tiedPart = tiedCount > 0 ? ` i wyrównano ${tiedCount} ${pluralRecordsWord(tiedCount)}` : "";
      banner.className = "records-summary-banner has-records";
      banner.textContent = `🎉 ${pluralRecordsVerb(brokenCount)} ${brokenCount} ${pluralRecordsWord(brokenCount)}${tiedPart} w tym roku!`;
    } else if (tiedCount > 0) {
      banner.className = "records-summary-banner has-ties-only";
      banner.textContent = `🤝 Żaden rekord nie padł, ale wyrównano ${tiedCount} ${pluralRecordsWord(tiedCount)} w tym roku.`;
    } else {
      banner.className = "records-summary-banner no-records";
      banner.textContent = "Żaden rekord nie padł w tym roku kalendarzowym.";
    }

    renderScopeGrid("records-overall-grid", records.overall);
    renderScopeGrid("records-prior-years-grid", records.prior_calendar_years);

    const y = meta.year;
    setText("records-prior-years-title", `Rekordy względem lat przed ${y}`);
    setText("records-category-prior-years-title", `Rekordy kategorii wiekowych — lata przed ${y}`);

    renderCategoryRecordsTable(
      "table-category-records-overall",
      "records-category-overall-empty",
      records.category_records_overall
    );
    renderCategoryRecordsTable(
      "table-category-records-prior-years",
      "records-category-prior-years-empty",
      records.category_records_prior_calendar_years
    );

    renderCategoryStandings(
      "category-standings-overall",
      "table-category-standings-overall-k",
      "table-category-standings-overall-m",
      records.category_standings_overall
    );
    renderCategoryStandings(
      "category-standings-in-year",
      "table-category-standings-in-year-k",
      "table-category-standings-in-year-m",
      records.category_standings_in_year
    );

    renderYearRecordsByMonth(records.by_month);
  }

  const YEAR_RECORD_MONTH_DIMS = [
    { key: "edition_attendance", label: "Frekwencja na edycji (rekord all-time)", kind: "attendance" },
    { key: "month_total_participants", label: "Suma uczestników w miesiącu kalendarzowym", kind: "scalar_total" },
    { key: "month_avg_per_edition", label: "Średnia na edycję w miesiącu kalendarzowym", kind: "scalar_avg" },
    { key: "time_m", label: "Najlepszy czas — mężczyźni", kind: "time" },
    { key: "time_f", label: "Najlepszy czas — kobiety", kind: "time" },
    { key: "age_coefficient", label: "Współczynnik wieku", kind: "coefficient" },
  ];

  function formatYearRecordEntry(entry, kind) {
    if (!entry) return "–";
    if (kind === "attendance") {
      if (entry.edition_number != null) return fmtAttendanceCompact(entry);
      return `${numberFmt.format(entry.value)} os.`;
    }
    if (kind === "time") return fmtTimeCompact(entry);
    if (kind === "coefficient") return fmtCoefficientCompact(entry);
    if (kind === "scalar_avg") {
      const v = Number(entry.value);
      const base = Number.isFinite(v) ? v.toLocaleString("pl-PL", { maximumFractionDigits: 1 }) : "–";
      const ref = entry.ref_label ? ` (${entry.ref_label})` : "";
      return `${base} os./ed.${ref}`;
    }
    const ref = entry.ref_label ? ` (${entry.ref_label})` : "";
    return `${numberFmt.format(entry.value)} os.${ref}`;
  }

  function formatYearRecordEntryRich(entry, kind) {
    if (!entry) return "–";
    if (kind === "attendance" && entry.edition_number != null) return fmtAttendanceBig(entry);
    if (kind === "time") return fmtTimeBig(entry);
    if (kind === "coefficient") return fmtCoefficientBig(entry);
    return escapeHtml(formatYearRecordEntry(entry, kind));
  }

  function yearRecordMonthCompareLine(dim, kind) {
    if (!dim) return "";
    const status = dim.status || "none";
    const prior = dim.previous;
    const best = dim.month_best;
    const standing = dim.standing;
    if (status === "broken" && prior) {
      return `Poprzedni rekord: ${formatYearRecordEntry(prior, kind)}`;
    }
    if (status === "tied" && prior) {
      return `Wyrównano wcześniejszy rekord: ${formatYearRecordEntry(prior, kind)}`;
    }
    if (status === "none" && best && prior) {
      return `W tym miesiącu najlepiej: ${formatYearRecordEntry(best, kind)} — obowiązuje: ${formatYearRecordEntry(standing, kind)}`;
    }
    if (standing) {
      return `Obowiązuje: ${formatYearRecordEntry(standing, kind)}`;
    }
    if (best) {
      return `W tym miesiącu najlepiej: ${formatYearRecordEntry(best, kind)}`;
    }
    return "";
  }

  function recordMonthDimCard(label, dim, kind) {
    const status = dim?.status || "none";
    const cls =
      status === "broken" ? "is-broken" : status === "tied" ? "is-tied" : "is-none";
    const tag =
      status === "broken" ? "NEW" : status === "tied" ? "Wyrównany" : "";
    const mainEntry = status === "broken" ? dim?.month_best : dim?.standing || dim?.month_best;
    const mainHtml = formatYearRecordEntryRich(mainEntry, kind);
    const compare = yearRecordMonthCompareLine(dim, kind);
    const compareHtml = compare ? `<div class="record-month-dim-compare">${escapeHtml(compare)}</div>` : "";
    return `<div class="record-month-dim ${cls}">
      <div class="record-month-dim-head">
        <span class="record-month-dim-label">${escapeHtml(label)}</span>
        ${tag ? `<span class="record-change-tag ${status === "broken" ? "is-new" : "is-tied"}">${tag}</span>` : ""}
      </div>
      <div class="record-month-dim-value">${mainHtml}</div>
      ${compareHtml}
    </div>`;
  }

  function formatCategoryRecordLine(c) {
    const status = c.broken ? "broken" : c.tied ? "tied" : "none";
    const main = status === "broken" ? c.month_best : c.standing || c.month_best;
    const mainStr = main ? formatYearRecordEntryRich(main, "time") : "–";
    let sub = "";
    if (status === "broken" && c.previous) {
      sub = `Poprzedni: ${formatYearRecordEntry(c.previous, "time")}`;
    } else if (status === "tied" && c.previous) {
      sub = `Wyrównano: ${formatYearRecordEntry(c.previous, "time")}`;
    } else if (c.standing) {
      sub = `Obowiązuje: ${formatYearRecordEntry(c.standing, "time")}`;
    }
    const st = c.broken ? "🎉 nowy rekord" : "🤝 wyrównany";
    const subHtml = sub ? `<span class="record-month-cat-prev">${escapeHtml(sub)}</span>` : "";
    return `<li><strong>${escapeHtml(c.category)}</strong> — ${st}: ${mainStr}${subHtml}</li>`;
  }

  function renderYearRecordsByMonth(months) {
    const root = document.getElementById("records-by-month-list");
    if (!root) return;
    if (!months?.length) {
      root.innerHTML = "<p class=\"chart-caption\">Brak miesięcy z edycjami w tym roku.</p>";
      return;
    }
    root.innerHTML = months
      .map((m) => {
        const dimsHtml = YEAR_RECORD_MONTH_DIMS.map(({ key, label, kind }) =>
          recordMonthDimCard(label, m[key], kind)
        ).join("");
        const catEvents = m.category_events || [];
        const catHtml = catEvents.length
          ? `<ul class="record-month-categories">${catEvents.map(formatCategoryRecordLine).join("")}</ul>`
          : "<p class=\"record-month-categories-empty\">Brak nowych ani wyrównanych rekordów w kategoriach wiekowych w tym miesiącu.</p>";
        const anyHit =
          YEAR_RECORD_MONTH_DIMS.some(({ key }) => {
            const d = m[key];
            return d && (d.broken || d.tied);
          }) || catEvents.length > 0;
        const headCls = anyHit ? "record-month-card has-records" : "record-month-card no-records";
        return `<article class="${headCls}">
          <header class="record-month-card-head">
            <h3>${escapeHtml(m.month_label)}</h3>
            <span class="record-month-meta">${m.editions_count} edycji</span>
          </header>
          <div class="record-month-dims">${dimsHtml}</div>
          <div class="record-month-cat-block">
            <h4>Kategorie wiekowe</h4>
            ${catHtml}
          </div>
        </article>`;
      })
      .join("");
  }

  function renderYearNarrative(narrative) {
    const titleEl = document.getElementById("year-narrative-title");
    const root = document.getElementById("year-narrative-report");
    if (!root) return;
    if (!narrative?.sections?.length) {
      root.innerHTML =
        "<p class=\"year-narrative-empty\">Brak wygenerowanego raportu tekstowego — uruchom ponownie eksport rocznika.</p>";
      return;
    }
    if (titleEl && narrative.title) titleEl.textContent = narrative.title;
    root.innerHTML = narrative.sections
      .map((sec) => {
        const bulletsHtml = (sec.bullets || []).length
          ? `<ul class="year-narrative-bullets">${sec.bullets
              .map((b) => `<li>${escapeHtml(b)}</li>`)
              .join("")}</ul>`
          : "";
        const det = sec.details;
        const detailsHtml =
          det?.items?.length
            ? `<details class="year-narrative-details">
                <summary class="year-narrative-details-summary">${escapeHtml(
                  det.summary || "Szczegóły"
                )}</summary>
                <ul class="year-narrative-detail-items">${det.items
                  .map((line) => `<li>${escapeHtml(line)}</li>`)
                  .join("")}</ul>
              </details>`
            : "";
        return `<section class="year-narrative-section" id="year-narrative-${escapeHtml(sec.id)}">
            <h3 class="year-narrative-section-title">${escapeHtml(sec.title)}</h3>
            ${bulletsHtml}
            ${detailsHtml}
          </section>`;
      })
      .join("");
  }

  function render(data) {
    const meta = data.meta;
    yearReportMeta = meta;
    yearSummarySnapshot = data.year_summary || null;
    ageCategoriesYear = data.age_categories_this_year || null;
    yearFinishTimeDistribution = data.finish_time_distribution || null;
    renderHeader(meta);
    markActiveNav();
    renderYearNarrative(data.year_narrative);
    renderYearKpi(data.year_summary);
    renderHero(meta, data.year_summary);
    renderHighlights(data.highlights);
    renderHistoriaAnalytics(data);
    renderEditions(data.editions);
    renderDemografia(data.age_categories_this_year, meta);
    renderHall(data);
    renderRankingi(data.edition_rankings, data.ranking_year_best, meta);
    renderVolunteers(data);
    renderYearRecords(data.records, meta);
  }

  fetch("data.json")
    .then((r) => {
      if (!r.ok) throw new Error(`data.json (${r.status})`);
      return r.json();
    })
    .then((data) => {
      render(data);
      initThemeToggle();
    })
    .catch((err) => {
      console.error(err);
      setText("year-banner-label", "Nie udało się wczytać data.json");
      initThemeToggle();
    });
})();