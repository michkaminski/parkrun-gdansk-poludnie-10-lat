(function () {
  "use strict";

  const SHORT = ["Sty", "Lut", "Mar", "Kwi", "Maj", "Cze", "Lip", "Sie", "Wrz", "Paź", "Lis", "Gru"];
  let helpers = null;

  function bind(nextHelpers) {
    helpers = nextHelpers;
  }

  function assignRanks(rows, valueKey) {
    const ordered = rows.slice().sort((a, b) => b[valueKey] - a[valueKey] || a.name.localeCompare(b.name, "pl"));
    let rank = 0;
    let previous = null;
    let seen = 0;
    const bySlug = new Map();
    ordered.forEach((row) => {
      seen += 1;
      if (previous === null || row[valueKey] !== previous) rank = seen;
      previous = row[valueKey];
      bySlug.set(row.slug, { rank, value: row[valueKey] });
    });
    return bySlug;
  }

  function locationsFrom(data) {
    return (data.ranking || []).map((row) => ({
      slug: row.slug,
      name: row.name,
      rank: row.rank,
    }));
  }

  function monthModel(data) {
    const months = [...new Set((data.editions || []).map((row) => Number(row.date.slice(5, 7))))].sort((a, b) => a - b);
    const totals = new Map();
    (data.editions || []).forEach((row) => {
      const month = Number(row.date.slice(5, 7));
      const key = `${row.slug}|${month}`;
      totals.set(key, (totals.get(key) || 0) + row.finishers);
    });
    const ranksByMonth = new Map();
    months.forEach((month) => {
      const rows = [];
      locationsFrom(data).forEach((location) => {
        const value = totals.get(`${location.slug}|${month}`);
        if (value) rows.push({ slug: location.slug, name: location.name, value });
      });
      ranksByMonth.set(month, assignRanks(rows, "value"));
    });
    return {
      columns: months.map((month) => ({
        key: String(month),
        label: SHORT[month - 1],
        title: SHORT[month - 1],
      })),
      cell(location, column) {
        return ranksByMonth.get(Number(column.key))?.get(location.slug) || null;
      },
      hint(location, column, cell) {
        return `${location.name}, ${column.label}: ${cell.rank}. miejsce, ${helpers.fmtInt(cell.value)} osób`;
      },
    };
  }

  function dayModel(data) {
    const days = (data.days || []).map((row) => row.date);
    const totals = new Map();
    (data.editions || []).forEach((row) => {
      const key = `${row.slug}|${row.date}`;
      totals.set(key, (totals.get(key) || 0) + row.finishers);
    });
    const ranksByDay = new Map();
    days.forEach((day) => {
      const rows = [];
      locationsFrom(data).forEach((location) => {
        const value = totals.get(`${location.slug}|${day}`);
        if (value) rows.push({ slug: location.slug, name: location.name, value });
      });
      ranksByDay.set(day, assignRanks(rows, "value"));
    });
    return {
      columns: days.map((day) => ({
        key: day,
        label: `${day.slice(8, 10)}.${day.slice(5, 7)}`,
        title: helpers.dateFmt(day),
      })),
      cell(location, column) {
        return ranksByDay.get(column.key)?.get(location.slug) || null;
      },
      hint(location, column, cell) {
        return `${location.name}, ${column.title}: ${cell.rank}. miejsce, ${helpers.fmtInt(cell.value)} osób`;
      },
    };
  }

  function placeClass(rank) {
    if (rank === 1) return "rank-cell rank-cell--1";
    if (rank === 2) return "rank-cell rank-cell--2";
    if (rank === 3) return "rank-cell rank-cell--3";
    return "rank-cell";
  }

  function renderGrid(tableId, data, model) {
    const table = document.getElementById(tableId);
    if (!table) return;
    const locations = locationsFrom(data);
    const head = [
      "<thead><tr><th>Lokalizacja</th>",
      ...model.columns.map(
        (column) => `<th title="${helpers.escapeHtml(column.title)}">${helpers.escapeHtml(column.label)}</th>`
      ),
      "</tr></thead>",
    ].join("");
    const body = locations
      .map((location) => {
        const cells = model.columns
          .map((column) => {
            const cell = model.cell(location, column);
            if (!cell) return '<td class="rank-cell rank-cell--empty"></td>';
            return `<td class="${placeClass(cell.rank)}" title="${helpers.escapeHtml(model.hint(location, column, cell))}">${cell.rank}</td>`;
          })
          .join("");
        return `<tr data-name="${helpers.escapeHtml(location.name.toLowerCase())}"><th scope="row">${helpers.locationLink(location.slug, data.year, location.name)}</th>${cells}</tr>`;
      })
      .join("");
    table.innerHTML = `${head}<tbody>${body}</tbody>`;
  }

  function bindSearch(inputId, tableId) {
    const input = document.getElementById(inputId);
    const table = document.getElementById(tableId);
    if (!input || !table) return;
    input.addEventListener("input", () => {
      const query = input.value.trim().toLowerCase();
      table.querySelectorAll("tbody tr").forEach((row) => {
        row.hidden = Boolean(query) && !row.dataset.name.includes(query);
      });
    });
  }

  function render(data) {
    if (!document.getElementById("rank-month-table") && !document.getElementById("rank-day-table")) return;
    renderGrid("rank-month-table", data, monthModel(data));
    renderGrid("rank-day-table", data, dayModel(data));
    bindSearch("rank-month-search", "rank-month-table");
    bindSearch("rank-day-search", "rank-day-table");
  }

  window.LocationRankGrid = { bind, render };
})();
