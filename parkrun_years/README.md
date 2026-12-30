# parkrun_years

Roczne podsumowania parkrun w Polsce. Jedyne źródło danych: `app.db` z aplikacji uruchamianej przez `run.bat`.

Strona HTML (wzór jak `doc_years` / `10_lecie`):

- start: [index.html](index.html)
- Polska rok po roku: [polska/index.html](polska/index.html)
- lokalizacje: [lokalizacje/index.html](lokalizacje/index.html)

Raporty Markdown zostają jako wersja tekstowa:

- Polska: [polska/index.md](polska/index.md)
- lokalizacje: [lokalizacje/index.md](lokalizacje/index.md)
- katalog statystyk: [STATYSTYKI_MOZLIWE.md](STATYSTYKI_MOZLIWE.md)

Baza zawiera wszystkie parkruny w Polsce na poziomie edycji: data, frekwencja, wolontariusze, zwycięzca M/K i czas. Nie ma tu wyników poszczególnych biegaczy.

Odświeżenie:

```bash
python parkrun_years/generate_year_reports.py
python parkrun_years/generate_site.py
```

Podgląd lokalny: `run_serwerv_www.bat` w katalogu `parkrun_project_v10_tabelki`, potem [http://127.0.0.1:10487/GIT/parkrun_years/index.html](http://127.0.0.1:10487/GIT/parkrun_years/index.html).
