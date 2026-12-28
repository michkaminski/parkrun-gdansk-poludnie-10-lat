# Raport tekstowy roku — specyfikacja

Uniwersalny, **tekstowy** podgląd sezonu dla dowolnej lokalizacji i roku kalendarzowego.  
Render: zakładka **`podsumowanie.html`** (menu **przed** „Statystyki ogólne”).  
Dane: pole **`year_narrative`** w `data.json`, generator: `pipeline/year_narrative.py`.

Operacyjnie: [`ZARZADZANIE_RAPORTEM_ROCZNYM.md`](ZARZADZANIE_RAPORTEM_ROCZNYM.md).

---

## Cel

- Jedna strona do **przeczytania na głos / wklejenia do maila / PDF** — bez wykresów.
- Te same fakty co w KPI i zakładkach, ale w **zdaniach i punktach**.
- Porównania **z rokiem poprzednim** i **z całą historią** lokalizacji (o ile są dane).

Nie zastępuje `historia.html` ani hubu — uzupełnia je ścieżką „najpierw przeczytaj opowieść roku”.

---

## Struktura raportu (sekcje)

Każda sekcja: `title` + lista `bullets` (krótkie zdania, liczby `pl-PL`, spacje niełamiące w tysiącach).

| ID | Tytuł | Zawartość | Źródło |
|----|--------|-----------|--------|
| `intro` | Wstęp | Lokalizacja, rok, edycje, suma startów, K/M | `meta`, `year_summary` |
| `attendance` | Frekwencja | YoY suma i śr. na edycję; miejsce w historii; rekord rocznej sumy; najlepszy miesiąc; szczyt na edycji | `year_vs_previous`, `yearly_attendance`, `monthly_in_year`, `editions` |
| `sport` | Czasy i współczynnik | Najl. czas M/K, mediana, najl. współczynnik | `year_summary` |
| `records` | Rekordy | Skrót, **punkty wg typu** (kategorie, średnie miesięczne…), rozwijana lista | `records` |
| `community` | Ludzie | Top frekwencja, unikalni, komplet, wolontariusze | rankingi frekwencji / `year_summary` |
| `context` | Kontekst | Rok niepełny; gdzie szukać wykresów | heurystyka |

### Zasady

- Brak danych — punkt pomijany.
- YoY jak w `yearly_attendance`.
- Ranking: pozycja roku wg `total_participants` w timeline.
- Ton: neutralny, po polsku.
- Rankingi frekwencji / wolontariuszy: przy remisie na 1. miejscu wymień **wszystkich** z `rank === 1`.

---

## JSON (`year_narrative`)

```json
{
  "title": "Raport tekstowy — Rok 2025",
  "sections": [
    { "id": "intro", "title": "Wstęp", "bullets": ["…"] },
    {
      "id": "records",
      "title": "Rekordy",
      "bullets": ["…"],
      "details": { "summary": "Pokaż listę…", "items": ["🎉 …", "🤝 …"] }
    }
  ]
}
```

---

## UI

- `pipeline/templates/year-podsumowanie.html`
- `#year-narrative-report` ← `renderYearNarrative()` w `year-report.js`
- Pierwszy kafelek na hubie.