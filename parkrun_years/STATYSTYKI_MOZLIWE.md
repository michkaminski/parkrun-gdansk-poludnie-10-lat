# Jakie statystyki da się policzyć z `app.db`

Katalog `parkrun_years/` zbiera roczne podsumowania. Główny poziom to **parkrun w Polsce ogólnie**. Osobno są raporty pojedynczych lokalizacji i listy edycji w roku.

Stan na 30.12.2026. Źródło: wyłącznie `parkrun_project_v2_all/data/app.db` (aplikacja z `run.bat`).

---

## 1. Co jest w bazie

| Tabela | Co daje |
|---|---|
| `locations` | 114 wpisów, w tym 113 lokalizacji z edycjami; nazwa, wiki, strona wydarzenia |
| `event_editions` | numer edycji, data, liczba kończących, liczba wolontariuszy, zwycięzca M/K, czas zwycięzcy, link do edycji |

Zakres: **2011-10-15 → 2026-12-26**, 40 637 edycji.

Pierwsza edycja w Polsce: Gdynia, 5 osób i 5 wolontariuszy.

**Da się policzyć:** frekwencja, wolontariat, średnia i mediana, rekordy edycji, najmocniejszy dzień w Polsce, zwycięzcy tygodnia, porównanie lokalizacji, nowe parkruny, sezonowość, dni świąteczne, wzrost r/r, jubileusze lokalizacji i kraju.

**Nie da się policzyć z tej bazy:** unikalni ludzie, wiek, klub, współczynnik wieku, pełne rankingi czasów, kto wraca, kamienie milowe 50/100 startów jednej osoby.

Czasy zwycięzców są zwykle w formacie `MM:SS`. Kilkanaście rekordów ma czas bez dwukropka — takich wartości raport nie bierze do rankingu najszybszych.

Jednostka krajowa: **ukończony bieg** (`finishers_count`), nie unikalny uczestnik. Jedna osoba na dwóch parkrunach tego samego dnia liczy się dwa razy.

---

## 2. Polska ogólnie — statystyki roku

To jest główny raport: `polska/<rok>.md`.

| Statystyka | Definicja | Po co |
|---|---|---|
| Edycje | liczba wierszy w roku | skala kalendarza |
| Dni parkrunu | różne daty z co najmniej jedną edycją | covid i święta widać od razu |
| Aktywne lokalizacje | parkruny z ≥1 edycją w roku | rozwój sieci |
| Nowe lokalizacje | pierwsza edycja w historii przypada w tym roku | jubileusz startu |
| Ukończone biegi | suma `finishers_count` | skala roku |
| Średnia i mediana na edycję | po wszystkich edycjach w Polsce | typowa vs średnia; mediana odporna na eventy typu Tczew |
| Średnia osób w dzień parkrunu | suma dnia / liczba dni | ile ludzi biega „w sobotę w Polsce” |
| Średnio lokalizacji w dzień | | czy sieć działa pełną parą |
| Dyżury wolontariackie | suma `volunteers_count` | obsada kraju |
| Najszybszy czas zwycięzcy M/K | najlepszy czas 1. miejsca w roku | sport na poziomie edycji |
| Najmocniejszy dzień | data z największą sumą kończących | rekord krajowy |
| Czołówka lokalizacji | ranking sumy biegów | gdzie skupia się ruch |
| Największe edycje roku | top frekwencji | eventy specjalne |

Zasada: **„typowo” = mediana**. Przy porównaniu lat zawsze patrz naraz na sumę, średnią, medianę, liczbę edycji i liczbę lokalizacji.

---

## 3. Porównanie z poprzednimi latami

Ocena w raporcie:

- wzrost, gdy zmiana > +1%,
- spadek, gdy zmiana < −1%,
- stabilnie w pozostałych przypadkach.

Porównuj:

1. ukończone biegi r/r,
2. średnią i medianę na edycję r/r,
3. liczbę lokalizacji i nowych startów,
4. średnią dnia parkrunu,
5. wolontariat.

### Polska — obraz z danych

| Rok | Edycje | Lokalizacje | Dni | Ukończone biegi | Śr./edycję | r/r biegi | r/r średnia |
|---|---|---|---|---|---|---|---|
| 2011 | 11 | 1 | 11 | 86 | 7,8 | — | — |
| 2012 | 148 | 4 | 52 | 7 124 | 48,1 | +8183,7% | +516,7% |
| 2013 | 349 | 10 | 52 | 29 878 | 85,6 | +319,4% | +78,0% |
| 2014 | 635 | 15 | 52 | 48 182 | 75,9 | +61,3% | −11,3% |
| 2015 | 1 225 | 30 | 53 | 71 988 | 58,8 | +49,4% | −22,5% |
| 2016 | 1 822 | 40 | 54 | 104 961 | 57,6 | +45,8% | −2,0% |
| 2017 | 2 319 | 52 | 53 | 117 496 | 50,7 | +11,9% | −12,0% |
| 2018 | 2 886 | 59 | 54 | 151 717 | 52,6 | +29,1% | +3,7% |
| 2019 | 3 442 | 72 | 54 | 189 009 | 54,9 | +24,6% | +4,4% |
| 2020 | 759 | 73 | 11 | 45 246 | 59,6 | −76,1% | +8,6% |
| 2021 | 2 277 | 83 | 30 | 93 664 | 41,1 | +107,0% | −31,0% |
| 2022 | 4 372 | 86 | 54 | 193 747 | 44,3 | +106,9% | +7,8% |
| 2023 | 4 653 | 94 | 54 | 243 586 | 52,4 | +25,7% | +18,3% |
| 2024 | 5 023 | 101 | 54 | 302 536 | 60,2 | +24,2% | +14,9% |
| 2025 | 5 295 | 103 | 54 | 345 758 | 65,3 | +14,3% | +8,5% |
| 2026 | 5 421 | 110 | 53 | 363 824 | 67,1 | +5,2% | +2,8% |

Wniosek: suma krajowa rosła prawie cały czas, bo przybywało parkrunów. Średnia na edycję spadała w latach szybkiego otwierania małych lokalizacji (2014–2017), a od 2022 znowu rośnie. W 2026 biegi +5,2% r/r, średnia +2,8%, lokalizacje 103 → 110.

Lata 2011–2012 mają ogromne procenty, bo start był od zera. 2020–2021 czytaj razem z liczbą dni (11 i 30 zamiast ~54).

---

## 4. Jubileusze i ciekawe wątki roku

Do raportu tekstowego, nie tylko do tabeli.

### Kraj

- Start: **15.10.2011**, Gdynia.
- 5 lat: 2016.
- 10 lat: 2021.
- **15 lat: 2026.**
- Nowe lokalizacje w roku (2026: 7).
- Rekord dnia i rekord pojedynczej edycji.
- Eventy specjalne: Tczew regularnie odstaje w górę (2026-04-18: 2 055 osób).

### Lokalizacja

- pierwsza edycja i kolejne urodziny (1, 5, 10, 15 lat),
- okrągłe numery edycji: 50, 100, 150, …,
- edycja w tygodniu urodzin i pierwsza po urodzinach,
- rok startu bez porównania r/r,
- przerwa covidowa: urodziny mogły wypaść bez biegu.

### Edycje

W raporcie lokalizacji jest tabela wszystkich edycji roku: frekwencja, wolontariusze, zwycięzcy i czasy. W raporcie Polski — największe edycje roku i najmocniejsze dni.

W raportach Polski są też:

- ten sam dzień rok wcześniej przy rekordzie dnia i świętach,
- udział największej lokalizacji i czołowej dziesiątki w sumie krajowej,
- lokalizacje z największym wzrostem i spadkiem r/r,
- lokalizacje, które w danym roku zamilkły,
- Nowy Rok / 26.12 jako osobne dni parkrunu,
- najczęstszy zwycięzca edycji w raporcie lokalizacji.

---

## 5. Układ plików

| Ścieżka | Zawartość |
|---|---|
| `polska/index.md` | tabela lat dla całej Polski |
| `polska/<rok>.md` | raport krajowy: KPI, r/r, jubileusz, edycje, czołówka lokalizacji, tekst |
| `lokalizacje/index.md` | spis parkrunów |
| `lokalizacje/<slug>/index.md` | tabela lat jednej lokalizacji |
| `lokalizacje/<slug>/<rok>.md` | raport lokalizacji + lista edycji roku |

Przykład Gdańska-Południe: [`lokalizacje/gdansk-poludnie/2026.md`](lokalizacje/gdansk-poludnie/2026.md).

---

## 6. Czego nie liczyć albo liczyć ostrożnie

- „Uczestnicy Polski” bez słowa **ukończone biegi**.
- Porównanie sum 2020 z 2019 bez liczby dni i edycji.
- Średnia krajowa jako „typowa edycja”, gdy Tczew ma 2 000 osób.
- Czasy zwycięzców bez dwukropka.
- Lokalizacja `Test AT` — jest w `locations`, nie ma edycji.

Odświeżenie: `python parkrun_years/generate_year_reports.py` z katalogu `GIT`.
