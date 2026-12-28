# Zarządzanie raportem rocznym (`doc_years/`)

Operacyjny przewodnik po zakładkach, menu i generowaniu **raportu kalendarzowego roku**. Architektura i wizja produktu: [`../PROJEKT_DOC_YEARS.md`](../PROJEKT_DOC_YEARS.md). Odpowiednik miesięczny: [`../doc_months/ZARZADZANIE_RAPORTEM_MIESIECZNYM.md`](../doc_months/ZARZADZANIE_RAPORTEM_MIESIECZNYM.md).

Przykład gotowych raportów: [`gdanskpoludnie/`](gdanskpoludnie/) → `<rok>/` (np. [`gdanskpoludnie/2025/`](gdanskpoludnie/2025/)).

**Źródło danych:** `parkrun.sqlite` przez `pipeline/export_year_data.py` — **nie** składa się z 12 eksportów `doc_months`.

### Podgląd lokalny (`run_serwerv_www.bat`, port 10487)

- Rocznik 2025: [http://127.0.0.1:10487/doc_years/gdanskpoludnie/2025/index.html](http://127.0.0.1:10487/doc_years/gdanskpoludnie/2025/index.html)
- Katalog miesięcy 2025 (kafel **Rocznik**): [http://127.0.0.1:10487/doc_months/gdanskpoludnie/2025/index.html](http://127.0.0.1:10487/doc_months/gdanskpoludnie/2025/index.html)
- Lista lat w `doc_years/manifest.json` — **brak** `doc_years/index.html` (wejdź w `/<lokacja>/<rok>/`).

**Skrzyżowanie z miesięcznymi:** katalog miesięcy (`doc_months/<lok>/<rok>/`) — pierwszy kafel **Rocznik**; w raporcie miesiąca link **Rocznik &lt;rok&gt;** (`month-report.js`). Rocznik **nie** linkuje z powrotem do miesięcznych (brak „Raporty miesięczne” w banerze).

---

## 1. Co jest w jednym roku

Katalog:

`doc_years/<location_id>/<rok>/` (np. `gdanskpoludnie/2025/`)

| Plik | Rola |
|------|------|
| `index.html` | Hub — KPI roku, `highlights`, kafelki do zakładek |
| `podsumowanie.html` | Raport tekstowy — `year_narrative` (spec: [`RAPORT_TEKSTOWY_ROKU.md`](RAPORT_TEKSTOWY_ROKU.md)) |
| `historia.html` | Statystyki ogólne |
| `frekwencja.html` | Edycje |
| `demografia.html` | Kategorie wiekowe |
| `hall-of-fame.html` | Ranking frekwencji |
| `rankingi.html` | Rankingi — top roku + podium na każdej edycji (bez wewnętrznego scrolla, ≤~54 wierszy) |
| `wolontariusze.html` | Wolontariusze |
| `rekordy.html` | Rekordy (age grading roku) |
| `data.json` | Dane dla `year-report.js` |

Wspólne: `doc_years/assets/` (CSS, JS, Chart.js), `doc_years/manifest.json`.

Raport jest **samodzielny**: menu łączy 9 stron **tego roku** (hub + 8 zakładek; bez linków do innych lat w treści).

**Granica czasu:** `meta.cutoff_date` = data ostatniej edycji w roku kalendarzowym. Rok niepełny (covid, start lokacji) — raport powstaje; w `highlights` / KPI widać liczbę edycji.

---

## 2. Zakładki — kolejność, etykiety, pliki

**Kolejność w menu** = `YEAR_PAGES` w `pipeline/export_year_data.py` (hub pierwszy na liście kopiowania).

| # | Plik | Etykieta w menu | `data-page` | Szablon | Kluczowe dane w `data.json` |
|---|------|-----------------|-------------|---------|------------------------------|
| hub | `index.html` | — | `index` | `year-index.html` | `year_summary`, `meta`, `highlights` |
| 1 | `podsumowanie.html` | Raport tekstowy | `podsumowanie` | `year-podsumowanie.html` | `year_narrative` (`pipeline/year_narrative.py`) — `#year-narrative-report` |
| 2 | `historia.html` | Statystyki ogólne | `historia` | `year-historia.html` | `year_summary`, `monthly_in_year`, `yearly_attendance`, `attendance_heatmaps` |
| 3 | `frekwencja.html` | Edycje | `frekwencja` | `year-frekwencja.html` | `editions`; u góry `#chart-editions-in-year` (frekwencja na edycjach, kolory: szczyt roku / najl. M / najl. K); tabela z tym samym zaznaczeniem |
| 4 | `demografia.html` | Kategorie wiekowe | `demografia` | `year-demografia.html` | `age_categories_this_year`; wykres `#chart-age-cat-paired` (K w lewo, M w prawo); JW10/JM10 → `0-10`; w tabelach złoto = najwięcej startów w kat., teal = najlepszy czas w roku (w obrębie płci) |
| 5 | `hall-of-fame.html` | Ranking frekwencji | `hall-of-fame` | `year-hall-of-fame.html` | `perfect_attendance_runners`, `top_runners_year`, `unique_runners_count` |
| 6 | `rankingi.html` | Rankingi | `rankingi` | `year-rankingi.html` | `ranking_year_best`, `edition_rankings.editions`; klasyfikacja podium w `year-report.js` |
| 7 | `wolontariusze.html` | Wolontariusze | `wolontariusze` | `year-wolontariusze.html` | `top_volunteers_year`, `perfect_attendance_volunteers`, `volunteer_monthly_in_year` |
| 8 | `rekordy.html` | Rekordy | `rekordy` | `year-rekordy.html` | `records` (`build_year_records_section`) — jak miesięczny raport, bez klasyfikacji age grading |

### Raport tekstowy — sekcje

Generator: `build_year_narrative()` w `pipeline/year_narrative.py`. Pełna specyfikacja punktów: [`RAPORT_TEKSTOWY_ROKU.md`](RAPORT_TEKSTOWY_ROKU.md).

| ID | Temat |
|----|--------|
| `intro` | Lokalizacja, edycje, suma startów, K/M |
| `attendance` | YoY, miejsce w historii, rekord rocznej sumy, najlepszy miesiąc, szczyt edycji |
| `sport` | Najlepsze czasy, mediana, współczynnik |
| `records` | Skrót + `<details>` z listą 🎉/🤝 (jak na Rekordy) |
| `community` | Top frekwencja, unikalni, komplet, wolontariusze (ex aequo na 1. miejscu) |
| `context` | Rok niepełny, gdzie są wykresy |

Tytuł karty: `data-section-label` + `meta.location_name` + `meta.year_label` (`year-report.js`).

### Statystyki ogólne — sekcje na stronie

| Sekcja | Opis |
|--------|------|
| Rok w liczbach | KPI z `year_summary` w `#year-summary-kpi-grid` |
| Frekwencja w tym roku | Wykres `#chart-months-in-year` (`monthly_in_year`): słupki sumy + linia średniej na edycję; zwijana `#table-months-in-year` |
| Frekwencja roczna (wszystkie lata) | Wykres `#chart-yearly-attendance` (`yearly_attendance`): słupki + średnia i mediana na edycję; zwijana `#table-yearly-attendance` z kolumnami zmiany r/r |
| Średnia narastająca (pod frekwencją roczną) | `#cumulative-trend-explorer` + `cumulative-trend-chart.js`: `monthly_cumulative[].cumulative_avg` (średnia sumy w miesiącu) **oraz** `cumulative_avg_per_edition` (średnia na edycję od startu) — dwie serie na jednym wykresie, podwójna oś Y; KPI dla obu; suwak miesiąca, odtwarzanie, **Cała historia** / **Od 2023**, **Oś od zera**; przerywane odcinki przy lukach w edycjach |
| Rozkład czasów na mecie (pod średnią narastającą) | `finish_time_distribution` — co **1 min** (15:00–55:00), &lt;15 i &gt;55 zawsze na krańcach; zera w środku ukryte; słupki z liczbą i %; `#finish-time-historia-host` |
| Rozkład czasów (Rankingi) | Przed wykresem: **kafelki KPI** (`finish_time_distribution.summaries`: starty, z czasem, śr., mediana, najlepszy). **Płeć** / **Kategorie**; wykres po wejściu w zakładkę (`?v=34`) |
| Frekwencja miesiąc po miesiącu (historia) | Jak w miesięcznym: `attendance_heatmaps` — mapy `#heatmap-total` / `#heatmap-avg`, zwijane tabele, panel `#heatmap-detail` (skrypt `attendance-analytics.js`) |

`meta.report_month` = ostatni miesiąc objęty rocznikiem (z `cutoff_date`). `year_vs_previous` zostaje w JSON pod `highlights` (nie ma osobnej tabeli YoY).

### Edycje — zawartość

| Element | Opis |
|--------|------|
| Wykres | `#chart-editions-in-year` — słupki `participants_count` po kolei edycji w roku + **przerywana linia** średniej na edycję w roku |
| Kolory słupków | **Złoto** — edycja z najwyższą frekwencją; **teal** — edycja z najlepszym `best_time_m` w roku; **róż/series-2** — najlepszy `best_time_f` (remisy w kolorze jak na wykresie) |
| Tabela | Ten sam rekord roku: wiersz / kolumna „Osoby”, komórki Najl. M / Najl. K |
| Podsumowanie tabeli | `#editions-table-summary` pod tabelą — KPI (sumy, średnia/mediana frekwencji, wolontariusze) + zdania (szczyt/słaby tydzień, najlepsze czasy, współczynnik, powyżej/poniżej średniej) z `renderEditionsTableSummary()` |

### Demografia — legenda tabel

- Wiersz / kolumna **Ilość**: kategoria z **największą** liczbą startów w roku (dla danej płci).
- Kolumna **Najlepszy**: **najszybszy** czas kategorii w roku (w obrębie płci; remisy — wszystkie podświetlone).

### Rankingi — zawartość

- Tryby (zakładki UI): **Płeć | Współczynnik wieku | Kategorie wiekowe | Klasyfikacja — wszystkie kategorie**.
- **Top 10 roku** (osobisty rekord w roku, remisy) + pełna lista w `<details>` — `ranking_year_best` (`pipeline/year_rankings.py`).
- **Na edycjach:** jeden wiersz na edycję (kolumny: edycja, 1.–3. miejsce) — `edition_rankings.editions` (wg trybu / płci / kategorii). To co najwyżej ~54 wiersze w pełnym roku; tabela **bez** `max-height` — przewijasz całą stronę, nie osobny panel. Pionowy scroll zostaje tylko w **Pełnej liście** uczestników w `<details>`.
- **Najczęściej na podium** (pod „Na edycjach” w każdym widoku): liczba miejsc **1. / 2. / 3.** na edycjach w tym widoku; sortowanie **olimpijskie**; tabela **bez** wewnętrznego scrolla; pole **Szukaj uczestnika…** filtruje wiersze w danej tabeli.
- **Klasyfikacja — wszystkie kategorie:** ta sama zasada, ale podium **wszystkich** kategorii wiekowych naraz; kolumna kategorii — unikalne kody z roku, przy zmianie kategorii **po przecinku** (kolejność jak w demografii).

### Wolontariusze — metryka i sekcje

Metryka jak w miesiącu: **suma slotów** na edycjach w roku (ta sama osoba na dwóch edycjach = 2).

| Sekcja | JSON / elementy |
|--------|-----------------|
| Wolontariat w roku — KPI | `#volunteer-kpi-grid` z `year_summary` + `top_volunteers_year` + `perfect_attendance_volunteers` |
| Top wolontariusze | `top_volunteers_year` → `#table-top-volunteers-year` |
| Komplet roku | `perfect_attendance_volunteers` → `#table-perfect-volunteers` |
| Wolontariat w roku (wykres) | `volunteer_monthly_in_year` → `#chart-vol-months-in-year` (combo jak na historii) |
| Ostatnie 12 miesięcy | `volunteer_monthly_cumulative` → `#chart-volunteer-last-12` |
| Frekwencja roczna | `volunteer_yearly_attendance` → `#chart-volunteer-yearly`, `#table-volunteer-yearly` |
| Mapy i tabele miesięczne | `volunteer_attendance_heatmaps` → `#heatmap-volunteer-total` / `#heatmap-volunteer-avg`, tabele, `#volunteer-heatmap-detail` (`attendance-analytics.js`) |

### Rekordy — zawartość (rocznik)

| Zasięg | Porównanie |
|--------|------------|
| Cała historia | Najlepsze w roku kalendarzowym vs historia sprzed pierwszej edycji roku |
| Lata przed Y | vs wszystkie wcześniejsze lata kalendarzowe łącznie |

Dla każdego zasięgu: 4 karty (frekwencja na edycji, najl. czas M/K, współczynnik wieku), tabela **nowych / wyrównanych** rekordów kategorii wiekowych, `<details>` ze **stanem** rekordów K/M.

**Miesiące roku** (`records.by_month`): dla każdego miesiąca z edycjami — ta sama logika co `build_records_section` (all-time); w JSON pola `month_best`, `previous`, `standing` na wymiarze; UI pokazuje wynik obowiązujący / pobity oraz poprzedni rekord (jak karty w miesięcznym `rekordy.html`). UI: `#records-by-month-list`.

Baner podsumowania jak w `doc_months` (`records-summary-banner`).

Eksport: `build_year_records_section` w `export_month_data.py`; UI: `renderYearRecords` w `year-report.js`.

### Ranking frekwencji vs Rankingi vs Rekordy

| Zakładka | Znaczenie |
|----------|-----------|
| Ranking frekwencji | Kto **najczęściej** startował w roku (komplet roku, top N, `unique_runners_count`) |
| Rankingi | **Najszybciej** / współczynnik / kategorie — **top roku** + podium **na edycjach** |
| Rekordy | **`records`** — karty frekwencji/czasów/współczynnika + kategorie wiekowe w 3 zasięgach (all-time / lata przed Y / rok Y−1); współczynnik w rankingu, nie osobna tabela |

---

## 3. Jedno miejsce na menu (zmiana etykiet / kolejności)

1. **`pipeline/templates/_year-nav.html`** — linki (`__YEAR_NAV__`).
2. **`pipeline/export_year_data.py` → `YEAR_PAGES`** — kolejność generowanych HTML.
3. **`pipeline/templates/year-index.html`** — kafelki hub (`hub-kicker` = ta sama nazwa co w menu).
4. Szablony `year-*.html`: `data-section-label`, `data-page`, `__YEAR_ASSET_VERSION__`.

Po zmianie: podnieś **`YEAR_ASSET_VERSION`** w `export_year_data.py` i wyeksportuj dotknięte lata (`?v=…` przy JS/CSS).

---

## 4. Źródła prawdy w kodzie

| Co | Gdzie |
|----|--------|
| Szablony HTML | `pipeline/templates/year-*.html`, `_year-nav.html` |
| Renderowanie | `pipeline/assets/js/year-report.js` → kopiowany do `doc_years/assets/js/` przy eksporcie |
| Style rocznika | `pipeline/assets/css/year-report.css` + współdzielony `doc_months/assets/css/style.css` |
| Ranking „najlepszy w roku” | `pipeline/year_rankings.py` → `ranking_year_best` w JSON |
| Eksport `data.json` | `pipeline/export_year_data.py` (reużywa funkcje z `export_month_data.py`, filtr `edition_date[:4] == year`) |
| YoY | `month_heatmap.build_yearly_attendance_timeline` → `year_vs_previous` |
| Wykresy / heatmapy | `pipeline/assets/js/attendance-analytics.js` (+ Chart.js na `historia.html`) |
| Wersja cache | `YEAR_ASSET_VERSION` w `export_year_data.py` (obecnie `"23"`) |

Edytuj **`pipeline/assets/js/year-report.js`** i **`pipeline/assets/css/year-report.css`** w `pipeline/`, nie tylko kopie w `doc_years/`.

Funkcje renderujące są **bezpieczne na brakujących elementach** — na danej stronie działają tylko sekcje z odpowiednimi `id` w HTML.

### Klucze `data.json` (MVP)

`meta` (+ `report_month`), `year_summary`, `highlights`, `monthly_in_year`, `monthly_cumulative`, `yearly_attendance`, `attendance_heatmaps`, `year_vs_previous` (tylko pod highlights), `editions`, `age_categories_this_year`, `perfect_attendance_runners`, `top_runners_year`, `perfect_attendance_volunteers`, `top_volunteers_year`, `volunteer_monthly_in_year`, `edition_rankings`, `ranking_year_best`, `records`, `unique_runners_count`.

---

## 5. Generowanie i wgrywanie

```bash
python pipeline/export_year_data.py --location gdanskpoludnie --year 2025
python pipeline/export_year_data.py --location gdanskpoludnie --all-years
python pipeline/export_year_data.py --all-locations --all-years
```

Każdy eksport roku: `data.json`, 8× HTML z szablonów, wpis w `manifest.json`, sync `doc_years/assets/` (`year-report.js`, `year-report.css`, wspólny CSS i Chart.js).

**Typowy workflow po aktualizacji bazy:** `--all-years` dla lokalizacji (szybciej niż pojedyncze lata, jeśli zmieniła się logika globalna).

**Na hosting statyczny:**

- po zmianie JS/CSS — całe `doc_years/assets/`;
- po zmianie danych — `doc_years/<location>/<rok>/` (HTML + `data.json`);
- po zmianie tylko szablonów HTML — ponów eksport bez podnoszenia wersji JS (jeśli JS się nie zmienił).

---

## 6. Checklist: nowa zakładka roczna

1. Wpis w **`YEAR_PAGES`**.
2. Szablon **`pipeline/templates/year-xyz.html`** (`data-page`, `__YEAR_NAV__`, `id` pod JS).
3. Link w **`_year-nav.html`** + kafelek w **`year-index.html`**.
4. Pola w **`export_year_data.py`** (`generate_year`).
5. **`renderXyz()`** w **`year-report.js`** + wywołanie w `render()`.
6. Style w **`year-report.css`** / `style.css` jeśli potrzeba.
7. **`YEAR_ASSET_VERSION++`**, eksport jednego roku, test w przeglądarce, potem `--all-years`.

---

## 7. Czego **nie ma** w roczniku (zostaje w miesiącu / subweb)

Świadomie uproszczone względem grudniowego `doc_months`:

| Temat | Gdzie szukać |
|--------|----------------|
| Heatmapy całej historii, `location_context` | `doc_months` (historia), `doc_subweb` |
| Średnia krocząca od pierwszej edycji | `doc_months` → historia |
| Ten sam miesiąc przez lata (`year_over_year`) | `doc_months` → edycje |
| Rekordy padające w miesiącu (`records`, bannery NEW) | `doc_months` → rekordy |
| Kategorie ze wszystkich lat na jednej stronie | `doc_months` → demografia |

**Planowane później (rocznik):** krótki kontekst all-time na hubie, trend w obrębie roku, kluby, siatka kalendarza sobót, PDF Jasper roczny, `doc_years/index.html` z manifestu.

---

## 8. Szybkie mapowanie na PDF (Jasper)

| PDF (skrót) | Zakładka roczna |
|-------------|-----------------|
| Edycje w okresie (12 mies. w jednym roku) | Edycje |
| `WszystkieEdycjeWRoku` | Statystyki ogólne, Hub |
| Top starty / wolontariusze w roku | Ranking frekwencji, Wolontariusze |
| Kat. wiekowe (agregat roku) | Kategorie wiekowe |
| Frekwencja r/r | Statystyki ogólne, Raport tekstowy (YoY i ranking lat) |
| Age grading / rekordy w roku | Rekordy |
| Podium na edycjach | Rankingi |

---

*Zgodność z kodem: `YEAR_PAGES`, `_year-nav.html`, `year_narrative` / `year_narrative.py`, `ranking_year_best`, `build_year_records_section`, `YEAR_ASSET_VERSION=31`, link miesiąc→rocznik tylko w `doc_months`, lata 2016–2026 dla `gdanskpoludnie` w `manifest.json`.*