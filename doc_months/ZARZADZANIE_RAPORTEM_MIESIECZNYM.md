# Zarządzanie raportem miesięcznym (`doc_months/`)

Operacyjny przewodnik po zakładkach, menu i generowaniu **raportów miesiąca**. Architektura, JSON i historia projektu: [`../PROJEKT_DOC_MONTHS.md`](../PROJEKT_DOC_MONTHS.md). Odpowiednik dla raportu **rocznego**: [`../doc_years/ZARZADZANIE_RAPORTEM_ROCZNYM.md`](../doc_years/ZARZADZANIE_RAPORTEM_ROCZNYM.md).

Przykład gotowych raportów: [`gdanskpoludnie/`](gdanskpoludnie/) → `<rok>/<miesiąc>/`.

**Skrzyżowanie z rocznikami:** katalog (`index.html` → lokalizacja → rok) ma kafel **Rocznik** do `../../doc_years/<lokacja>/<rok>/`. W każdym raporcie miesiąca `month-report.js` dodaje link **Rocznik &lt;rok&gt;** w pasku (podstrony) lub w menu (hub). Odwrotnie na roczniku: **Raporty miesięczne** → katalog miesięcy tego roku.

---

## 1. Co jest w jednym miesiącu

Katalog:

`doc_months/<location_id>/<rok>/<miesiac>/` (np. `gdanskpoludnie/2026/08/`)

| Plik | Rola |
|------|------|
| `index.html` | Hub — podsumowanie KPI + kafelki do zakładek |
| `historia.html` | Statystyki ogólne |
| `frekwencja.html` | Edycje |
| `demografia.html` | Kategorie wiekowe |
| `hall-of-fame.html` | Ranking frekwencji |
| `rankingi.html` | Rankingi (podium na edycjach) |
| `wolontariusze.html` | Wolontariusze |
| `rekordy.html` | Rekordy |
| `data.json` | Wszystkie dane dla `month-report.js` |

Wspólne dla całego `doc_months/`: `assets/` (CSS, JS, Chart.js), `manifest.json`, katalogi lokalizacji/rok.

Raport jest **samodzielny**: menu łączy tylko te 8 stron tego miesiąca (bez linków do innych miesięcy w treści raportu).

---

## 2. Zakładki — kolejność, etykiety, pliki

**Kolejność w menu** = kolejność w `MONTH_PAGES` w `pipeline/export_month_data.py` (bez `index.html` na początku listy kopiowania — hub jest osobno pierwszy).

| # | Plik | Etykieta w menu | `data-page` | Szablon | Kluczowe dane w `data.json` |
|---|------|-----------------|-------------|---------|------------------------------|
| hub | `index.html` | — | `index` | `month-index.html` | `month_summary`, `meta` |
| 1 | `historia.html` | Statystyki ogólne | `historia` | `month-historia.html` | `year_summary`, `monthly_cumulative`, `location_context` |
| 2 | `frekwencja.html` | Edycje | `frekwencja` | `month-frekwencja.html` | `editions`, `year_over_year` |
| 3 | `demografia.html` | Kategorie wiekowe | `demografia` | `month-demografia.html` | `age_categories_this_year`, `age_categories_all_years` |
| 4 | `hall-of-fame.html` | Ranking frekwencji | `hall-of-fame` | `month-hall-of-fame.html` | `perfect_attendance_runners`, `top_runners_*` |
| 5 | `rankingi.html` | Rankingi | `rankingi` | `month-rankingi.html` | `edition_rankings` (`editions`, `month`) |
| 6 | `wolontariusze.html` | Wolontariusze | `wolontariusze` | `month-wolontariusze.html` | `perfect_attendance_volunteers`, `top_volunteers_*`, `volunteer_monthly_cumulative`, `volunteer_yearly_attendance`, `volunteer_attendance_heatmaps` |
| 7 | `rekordy.html` | Rekordy | `rekordy` | `month-rekordy.html` | `records` |

Tytuł karty przeglądarki: `data-section-label` + `meta.location_name` + `meta.month_label` (ustawia `month-report.js`).

### Statystyki ogólne — sekcje na stronie

| Sekcja | Opis |
|--------|------|
| Ten miesiąc w liczbach | Kafelki KPI z `month_summary` w `#month-summary-kpi-grid` (edycje, uczestnictwa, K/M, średnia na edycję, najlepsze czasy, mediana, wsp. wieku, wolontariusze); tytuł z `meta.month_label` |
| Rok do tego miesiąca | KPI z `year_summary` |
| Średnia krocząca frekwencji miesięcznej | Wykres linii, `monthly_cumulative[].cumulative_avg`, punkt bieżącego miesiąca podświetlony |
| Frekwencja miesięczna — ostatnie 12 miesięcy | Słupki: `total_participants`; linie: `avg_per_edition`, `median_per_edition`; ostatnie 12 z `monthly_cumulative` |
| Frekwencja roczna (przed heatmapami) | `yearly_attendance`; wykres `#chart-yearly-attendance`; zwijana sortowalna `#table-yearly-attendance` |
| Frekwencja miesiąc po miesiącu (na końcu strony) | `attendance_heatmaps`; mapy zawsze widoczne; tabela w `<details>` (domyślnie zwinięta), sortowanie: `table-heatmap-total` / `table-heatmap-avg` |
| Cała historia | KPI + tabele kategorii all-time z `location_context` |

### Wolontariusze — sekcje frekwencji (jak na historii)

Metryka: **suma slotów wolontariatu** na edycjach w miesiącu (ta sama osoba na dwóch edycjach = 2). Dane obcięte do `cutoff_date` raportu.

| Sekcja | JSON / elementy |
|--------|-----------------|
| Ostatnie 12 miesięcy | `volunteer_monthly_cumulative`; `#chart-volunteer-last-12` |
| Frekwencja roczna | `volunteer_yearly_attendance`; `#chart-volunteer-yearly`, `#table-volunteer-yearly` |
| Miesiąc po miesiącu | `volunteer_attendance_heatmaps`; `#heatmap-volunteer-total` / `#heatmap-volunteer-avg`, tabele `table-heatmap-volunteer-*` |

### Rankingi — zawartość

- Karty **per edycja**: czasy K/M, top współczynnika wieku, kategorie (zwinięte).
- Na dole **podsumowanie miesiąca**: jeden najlepszy wynik na zawodnika (w kategorii — najlepszy czas tej osoby w tej kategorii w miesiącu).

### Ranking frekwencji vs Rankingi

| Zakładka | Znaczenie |
|----------|-----------|
| Ranking frekwencji | Kto **najczęściej** startował (komplet w miesiącu, top w roku, top all-time) |
| Rankingi | Kto **najszybciej** / najlepszy współczynnik / podium w kategoriach **na konkretnych edycjach** |

Age-grading jako pełna lista miesiąca **nie** jest na `hall-of-fame.html`; rozwijane klasyfikacje współczynnika są na **Rekordy**.

---

## 3. Jedno miejsce na menu (zmiana etykiet / kolejności)

1. **`pipeline/templates/_month-nav.html`** — linki w pasku nawigacji (wstrzykiwane jako `__MONTH_NAV__`).
2. **`pipeline/export_month_data.py` → `MONTH_PAGES`** — kolejność generowanych HTML (spójna z menu).
3. **`pipeline/templates/month-index.html`** — kafelki hub (`hub-kicker` = ta sama nazwa co w menu).
4. Każdy szablon `month-*.html`: `data-section-label` i `<title>` (domyślny tytuł przed JS).

Po zmianie: podnieś **`MONTH_ASSET_VERSION`** w `export_month_data.py` i wyeksportuj miesiące, żeby odświeżyć HTML i `?v=…` przy JS/CSS.

---

## 4. Źródła prawdy w kodzie

| Co | Gdzie |
|----|--------|
| Szablony HTML | `pipeline/templates/month-*.html`, `_month-nav.html` |
| Renderowanie | `pipeline/assets/js/month-report.js` → kopiowany do `doc_months/assets/js/` przy eksporcie |
| Style | `doc_months/assets/css/style.css` (bootstrap z `doc_subweb` przy pierwszym `ensure_assets`) |
| Liczenie `data.json` | `pipeline/export_month_data.py` |
| Wersja cache JS/CSS | `MONTH_ASSET_VERSION` w `export_month_data.py` |

Edytuj **`pipeline/assets/js/month-report.js`**, nie tylko kopię w `doc_months/` — przy eksporcie i tak nadpisuje `sync_month_app_js()`.

Funkcje renderujące są **bezpieczne na brakujących elementach**: na danej stronie działają tylko te, które mają odpowiednie `id` w HTML.

---

## 5. Generowanie i wgrywanie na serwer

```bash
python pipeline/export_month_data.py --location gdanskpoludnie --year 2026 --month 8
python pipeline/export_month_data.py --location gdanskpoludnie --all-months
```

Każdy eksport dla miesiąca: zapis `data.json`, skopiowanie 8 szablonów, aktualizacja `manifest.json`, sync JS, ewentualnie CSS/vendor.

**Na hosting statyczny** po zmianie zakładek lub JS/CSS:

- `doc_months/assets/` (przynajmniej `js/month-report.js`, `css/style.css`),
- dla dotkniętych miesięcy: cały folder `YYYY/MM/` (HTML + `data.json`).

Bez nowego `rankingi.html` / bez `edition_rankings` w JSON stara treść nie pojawi się sama.

---

## 6. Checklist: nowa zakładka

1. Dodać wpis do **`MONTH_PAGES`**.
2. Utworzyć **`pipeline/templates/month-xyz.html`** (`data-page`, `__MONTH_NAV__`, sekcje z `id` pod JS).
3. Dodać link w **`_month-nav.html`**.
4. Dodać kafelek w **`month-index.html`** (nagłówek „siedem działów” → liczba działów).
5. W **`export_month_data.py`**: pola w `data.json` + funkcje budujące.
6. W **`month-report.js`**: `renderXyz()`, wywołanie w `render()`, ewentualnie `renderXyzHeadings(meta)`.
7. Style w **`style.css`** jeśli potrzeba.
8. **`MONTH_ASSET_VERSION++`**, eksport, test jednego miesiąca, potem `--all-months` dla lokalizacji.

---

## 7. Pliki opcjonalne w folderze miesiąca

Nie są częścią standardowego `MONTH_PAGES` (nie ruszają menu raportu):

- `podsumowanie-obrazek.html`, `podsumowanie-*.jpg` — grafika do social / artykułu,
- inne ręcznie dodane załączniki.

---

## 8. Szybkie mapowanie na PDF (Jasper)

| PDF (skrót) | Zakładka |
|-------------|----------|
| Edycje w miesiącu, frekwencja rok do roku | Edycje |
| Kategorie wiekowe | Kategorie wiekowe |
| Rankingi startów / wolontariuszy | Ranking frekwencji, Wolontariusze |
| Rok, średnia krocząca, all-time | Statystyki ogólne |
| Rekordy, age-grading w kontekście rekordów | Rekordy |
| Podium na edycjach | Rankingi (rozszerzenie poza PDF) |

---

*Ostatnia zgodność z kodem: lista 8 zakładek, menu z `_month-nav.html`, `edition_rankings`, wykres ostatnich 12 miesięcy na `historia.html`, KPI `month_summary` na `historia.html`, panel heatmapy po kliknięciu.*
