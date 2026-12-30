from __future__ import annotations

import json
from collections import defaultdict
from datetime import date
from pathlib import Path

from generate_year_reports import (
    DB_PATH,
    MONTHS_PL,
    POLAND_START,
    ROOT,
    best_time,
    connect,
    covid_note,
    load_editions,
    load_locations,
    location_changes,
    location_yoy_paragraphs,
    location_yoy_summary,
    median,
    location_year_kpis,
    parse_time,
    poland_year_kpis,
    rank_by,
    same_day_last_year,
    years_of,
    yoy,
)

TEMPLATES = ROOT / "templates"
SHORT_MONTHS = ("Sty", "Lut", "Mar", "Kwi", "Maj", "Cze", "Lip", "Sie", "Wrz", "Paź", "Lis", "Gru")
POLAND_YEAR_PAGES = (
    ("index.html", "poland-year-index.html"),
    ("historia.html", "poland-year-historia.html"),
    ("edycje.html", "poland-year-edycje.html"),
    ("lokalizacje.html", "poland-year-lokalizacje.html"),
    ("wolontariusze.html", "poland-year-wolontariusze.html"),
    ("podsumowanie.html", "poland-year-podsumowanie.html"),
)
LOCATION_YEAR_PAGES = (
    ("index.html", "location-year-index.html"),
    ("historia.html", "location-year-historia.html"),
    ("edycje.html", "location-year-edycje.html"),
    ("podsumowanie.html", "location-year-podsumowanie.html"),
)


def write_text(path: Path, text: str) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(text, encoding="utf-8")


def write_json(path: Path, payload: dict) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(payload, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")


def fill_template(name: str, mapping: dict[str, str]) -> str:
    text = (TEMPLATES / name).read_text(encoding="utf-8")
    for key, value in mapping.items():
        text = text.replace("{" + key + "}", value)
    return text


def fmt_int(n: int | float | None) -> str:
    if n is None:
        return "—"
    return f"{int(n):,}".replace(",", " ")


def fmt_num(n: float | None) -> str:
    if n is None:
        return "—"
    sign = "-" if n < 0 else ""
    whole, frac = f"{abs(n):.1f}".split(".")
    grouped = f"{int(whole):,}".replace(",", " ")
    return f"{sign}{grouped},{frac}"


def fmt_pct(n: float | None) -> str:
    if n is None:
        return "—"
    sign = "+" if n > 0 else ""
    return f"{sign}{fmt_num(n)}%"


def compact_edition(row: dict, slug_by_id: dict[int, str]) -> dict:
    return {
        "date": row["event_date"],
        "location": row["location_name"],
        "slug": slug_by_id[row["location_id"]],
        "edition": row["edition_number"],
        "finishers": row["finishers_count"],
        "volunteers": row["volunteers_count"],
        "first_male": row["first_male_name"] or "",
        "first_male_time": row["first_male_time"] or "",
        "first_male_seconds": parse_time(row["first_male_time"]),
        "first_female": row["first_female_name"] or "",
        "first_female_time": row["first_female_time"] or "",
        "first_female_seconds": parse_time(row["first_female_time"]),
    }


def location_marks(editions: list[dict]) -> dict[int, dict]:
    by_id: dict[int, list[dict]] = defaultdict(list)
    for row in editions:
        by_id[row["location_id"]].append(row)
    marks = {}
    for location_id, rows in by_id.items():
        peak = max(rows, key=lambda item: (item["finishers_count"], -item["edition_number"]))
        male = best_time(rows, "first_male_name", "first_male_time")
        female = best_time(rows, "first_female_name", "first_female_time")
        marks[location_id] = {
            "max_p": peak["finishers_count"],
            "max_edition": peak["edition_number"],
            "max_date": peak["event_date"],
            "best_m_time": male["time"] if male else "",
            "best_m_name": male["name"] if male else "",
            "best_m_seconds": male["seconds"] if male else None,
            "best_f_time": female["time"] if female else "",
            "best_f_name": female["name"] if female else "",
            "best_f_seconds": female["seconds"] if female else None,
        }
    return marks


def days_with_times(kpi: dict) -> list[dict]:
    by_date: dict[str, list[dict]] = defaultdict(list)
    for row in kpi["editions"]:
        by_date[row["event_date"]].append(row)
    days = []
    for item in kpi["day_rows"]:
        rows = by_date[item["date"]]
        male = best_time(rows, "first_male_name", "first_male_time")
        female = best_time(rows, "first_female_name", "first_female_time")
        days.append(
            {
                "date": item["date"],
                "starts": item["starts"],
                "editions": item["editions"],
                "locations": item["locations"],
                "best_m_time": male["time"] if male else "",
                "best_m_seconds": male["seconds"] if male else None,
                "best_f_time": female["time"] if female else "",
                "best_f_seconds": female["seconds"] if female else None,
            }
        )
    return days


def month_series(editions: list[dict], prev_editions: list[dict] | None = None) -> list[dict]:
    def bucket(rows: list[dict]) -> dict[int, dict]:
        months = {m: {"starts": 0, "editions": 0, "volunteers": 0, "finishers": []} for m in range(1, 13)}
        for row in rows:
            month = int(row["event_date"][5:7])
            months[month]["starts"] += row["finishers_count"]
            months[month]["editions"] += 1
            months[month]["volunteers"] += row["volunteers_count"]
            months[month]["finishers"].append(row["finishers_count"])
        return months

    now = bucket(editions)
    prev = bucket(prev_editions or [])
    result = []
    for month in range(1, 13):
        if now[month]["editions"] == 0 and prev[month]["editions"] == 0:
            continue
        starts = now[month]["starts"]
        count = now[month]["editions"]
        result.append(
            {
                "month": month,
                "label": SHORT_MONTHS[month - 1],
                "full_label": MONTHS_PL[month - 1],
                "starts": starts,
                "editions": count,
                "volunteers": now[month]["volunteers"],
                "avg": (starts / count) if count else None,
                "median": median(now[month]["finishers"]),
                "prev_starts": prev[month]["starts"],
            }
        )
    return result


def monthly_cumulative(editions: list[dict], through_year: int | None = None) -> list[dict]:
    buckets: dict[tuple[int, int], dict] = {}
    for row in editions:
        year = int(row["event_date"][:4])
        if through_year is not None and year > through_year:
            continue
        month = int(row["event_date"][5:7])
        item = buckets.setdefault((year, month), {"starts": 0, "editions": 0})
        item["starts"] += row["finishers_count"]
        item["editions"] += 1
    points = []
    month_sum = 0
    month_n = 0
    start_sum = 0
    edition_n = 0
    for year, month in sorted(buckets):
        item = buckets[(year, month)]
        month_sum += item["starts"]
        month_n += 1
        start_sum += item["starts"]
        edition_n += item["editions"]
        points.append(
            {
                "year": year,
                "month": month,
                "month_label": f"{SHORT_MONTHS[month - 1]} {str(year)[2:]}",
                "total_participants": item["starts"],
                "editions_count": item["editions"],
                "cumulative_avg": month_sum / month_n,
                "cumulative_avg_per_edition": start_sum / edition_n,
            }
        )
    return points


def report_month_of(points: list[dict], year: int) -> int:
    months = [point["month"] for point in points if point["year"] == year]
    return months[-1] if months else 12


def yearly_through(rows: list[dict], through_year: int) -> list[dict]:
    return [row for row in rows if row["year"] <= through_year]


def yoy_rows(prev: dict | None, kpi: dict, spec: list[tuple[str, str, str]]) -> list[dict]:
    if prev is None:
        return []
    rows = []
    for label, key, kind in spec:
        old = prev[key]
        new = kpi[key]
        delta = yoy(float(new) if new is not None else None, float(old) if old is not None else None)
        if kind == "int":
            prev_txt, now_txt = fmt_int(old), fmt_int(new)
        else:
            prev_txt, now_txt = fmt_num(old), fmt_num(new)
        rows.append({"label": label, "prev": prev_txt, "now": now_txt, "delta": delta})
    return rows


def poland_highlights(kpi: dict, prev: dict | None, all_kpis: dict[int, dict], changes: dict | None) -> list[str]:
    items = [
        f"Ukończone biegi: <strong>{rank_by(all_kpis, kpi['year'], 'starts')}.</strong> miejsce wśród lat w danych.",
        f"Średnia na edycję: <strong>{rank_by(all_kpis, kpi['year'], 'avg')}.</strong> miejsce.",
        f"Aktywne lokalizacje: <strong>{rank_by(all_kpis, kpi['year'], 'locations')}.</strong> miejsce.",
    ]
    if max(all_kpis.values(), key=lambda item: item["starts"])["year"] == kpi["year"]:
        items.append("To rekordowy rok pod względem liczby ukończonych biegów w Polsce.")
    if kpi["record_day"]:
        day = kpi["record_day"]
        items.append(
            f"Najmocniejszy dzień: <strong>{day['date']}</strong> — {fmt_int(day['starts'])} osób w {fmt_int(day['locations'])} lokalizacjach."
        )
        last = same_day_last_year(prev, day["date"])
        if last:
            delta = yoy(day["starts"], last["starts"])
            items.append(
                f"Najbliższy dzień rok wcześniej ({last['date']}): {fmt_int(last['starts'])} osób, zmiana {fmt_pct(delta)}."
            )
    anni = kpi["anniversary"]
    if anni and anni["kind"] != "start":
        items.append(f"{anni['years']}. urodziny parkrunu w Polsce przypadają {anni['target']}.")
        if anni["years"] in {5, 10, 15}:
            items.append(f"To rok jubileuszowy: parkrun w Polsce kończy {anni['years']} lat.")
    if kpi["new_locations"]:
        items.append("Nowe lokalizacje: " + ", ".join(kpi["new_locations"]) + ".")
    if changes:
        if changes["growth"]:
            top = changes["growth"][0]
            items.append(f"Największy wzrost r/r: <strong>{top['name']}</strong> ({fmt_pct(top['pct'])}).")
        if changes["drop"]:
            top = changes["drop"][0]
            items.append(f"Największy spadek r/r: <strong>{top['name']}</strong> ({fmt_pct(top['pct'])}).")
        if changes["silent"]:
            items.append("Lokalizacje bez edycji w tym roku: " + ", ".join(changes["silent"]) + ".")
    if kpi["top_share"] is not None:
        items.append(
            f"Największa lokalizacja dała {fmt_num(kpi['top_share'])}% krajowej sumy, czołowa dziesiątka {fmt_num(kpi['top10_share'])}%."
        )
    return items


def poland_narrative(kpi: dict, prev: dict | None, all_kpis: dict[int, dict], changes: dict | None) -> list[str]:
    paragraphs = [
        (
            f"W {kpi['year']} roku parkrun w Polsce odbył się w {fmt_int(kpi['days'])} dniach. "
            f"Rozegrano {fmt_int(kpi['editions_count'])} edycji w {fmt_int(kpi['locations'])} lokalizacjach. "
            f"Ukończono {fmt_int(kpi['starts'])} biegów, średnio {fmt_num(kpi['avg'])} osoby na edycję, "
            f"mediana {fmt_num(kpi['median'])}."
        )
    ]
    if prev is None:
        paragraphs.append(
            f"To pierwszy rok parkrunu w Polsce. Pierwsza edycja odbyła się {POLAND_START.isoformat()} w Gdyni."
        )
    else:
        start_delta = yoy(kpi["starts"], prev["starts"])
        avg_delta = yoy(kpi["avg"], prev["avg"])
        loc_delta = yoy(kpi["locations"], prev["locations"])
        paragraphs.append(
            f"Względem {prev['year']} suma ukończonych biegów zmieniła się o {fmt_pct(start_delta)}, "
            f"średnia na edycję o {fmt_pct(avg_delta)}, a liczba lokalizacji o {fmt_pct(loc_delta)}. "
            "Gdy przybywa lokalizacji albo zmienia się liczba edycji, suma krajowa i średnia mogą iść w inną stronę. "
            "Do oceny typowej frekwencji ważniejsza jest mediana."
        )
        paragraphs.extend(location_yoy_paragraphs(prev, kpi))
        note = covid_note(kpi["year"], prev["year"])
        if note:
            paragraphs.append(note)
    paragraphs.append(
        f"Ten rok jest {rank_by(all_kpis, kpi['year'], 'starts')}. pod względem ukończonych biegów, "
        f"{rank_by(all_kpis, kpi['year'], 'avg')}. pod względem średniej i "
        f"{rank_by(all_kpis, kpi['year'], 'locations')}. pod względem liczby lokalizacji."
    )
    if kpi["best_month"]:
        bm = kpi["best_month"]
        paragraphs.append(
            f"Najmocniejszy miesiąc to {bm['label']}: {fmt_int(bm['starts'])} ukończonych biegów przy {fmt_int(bm['editions'])} edycjach."
        )
    if kpi["best_m"]:
        best = kpi["best_m"]
        paragraphs.append(
            f"Najszybszy zwycięzca mężczyzn: {best['name']} ({best['time']}, {best['location']}, {best['date']})."
        )
    if kpi["best_f"]:
        best = kpi["best_f"]
        paragraphs.append(
            f"Najszybsza zwyciężczyni: {best['name']} ({best['time']}, {best['location']}, {best['date']})."
        )
    paragraphs.append(
        f"Wolontariusze oddali {fmt_int(kpi['volunteers'])} dyżurów, średnio {fmt_num(kpi['vol_avg'])} na edycję."
    )
    if prev:
        growth = location_yoy_summary(prev, kpi)["full_growth"][:3]
        if growth:
            names = ", ".join(f"{item['name']} ({fmt_pct(item['starts_pct'])})" for item in growth)
            paragraphs.append("Największe wzrosty lokalizacji z pełniejszym sezonem rok wcześniej: " + names + ".")
    return paragraphs


def location_highlights(location: dict, kpi: dict, prev: dict | None, all_kpis: dict[int, dict]) -> list[str]:
    items = [
        f"Ukończone biegi: <strong>{rank_by(all_kpis, kpi['year'], 'starts')}.</strong> miejsce w historii lokalizacji.",
        f"Średnia na edycję: <strong>{rank_by(all_kpis, kpi['year'], 'avg')}.</strong> miejsce.",
    ]
    if max(all_kpis.values(), key=lambda item: item["starts"])["year"] == kpi["year"]:
        items.append("To rekordowy rok tej lokalizacji pod względem sumy ukończonych biegów.")
    if kpi["max_ed"]:
        row = kpi["max_ed"]
        items.append(
            f"Największa edycja: <strong>#{row['edition_number']}</strong> ({row['event_date']}) — {fmt_int(row['finishers_count'])} osób."
        )
    anni = kpi["anniversary"]
    if anni and anni["kind"] != "start":
        items.append(f"{anni['years']}. urodziny przypadają {anni['target']}.")
        if anni["years"] % 5 == 0:
            items.append(f"To rok jubileuszowy: {location['name']} kończy {anni['years']} lat.")
    if kpi["milestones"]:
        marks = ", ".join(f"#{row['edition_number']} ({row['event_date']})" for row in kpi["milestones"])
        items.append("Jubileuszowe edycje: " + marks + ".")
    if kpi["male_winners"]:
        items.append(
            f"Najwięcej zwycięstw M: {', '.join(kpi['male_winners'])} ({kpi['male_wins']})."
        )
    if kpi["female_winners"]:
        items.append(
            f"Najwięcej zwycięstw K: {', '.join(kpi['female_winners'])} ({kpi['female_wins']})."
        )
    if prev is None:
        items.append("To pierwszy rok tej lokalizacji w danych.")
    return items


def location_narrative(location: dict, kpi: dict, prev: dict | None, all_kpis: dict[int, dict]) -> list[str]:
    paragraphs = [
        (
            f"W {kpi['year']} roku {location['name']} rozegrał {fmt_int(kpi['editions_count'])} edycji "
            f"(#{kpi['first_edition']}–#{kpi['last_edition']}). Ukończono {fmt_int(kpi['starts'])} biegów, "
            f"średnio {fmt_num(kpi['avg'])}, mediana {fmt_num(kpi['median'])}."
        )
    ]
    if prev is None:
        paragraphs.append("To pierwszy rok działalności w zebranych danych.")
    else:
        paragraphs.append(
            f"Względem {prev['year']} suma startów zmieniła się o {fmt_pct(yoy(kpi['starts'], prev['starts']))}, "
            f"a średnia na edycję o {fmt_pct(yoy(kpi['avg'], prev['avg']))}. "
            "Gdy zmienia się liczba edycji, suma i średnia mogą iść w inną stronę."
        )
        note = covid_note(kpi["year"], prev["year"])
        if note:
            paragraphs.append(note)
    paragraphs.append(
        f"Ten rok jest {rank_by(all_kpis, kpi['year'], 'starts')}. w historii lokalizacji pod względem sumy startów."
    )
    if kpi["best_m"]:
        best = kpi["best_m"]
        paragraphs.append(f"Najszybszy zwycięzca M: {best['name']} ({best['time']}, {best['date']}).")
    if kpi["best_f"]:
        best = kpi["best_f"]
        paragraphs.append(f"Najszybsza zwyciężczyni: {best['name']} ({best['time']}, {best['date']}).")
    paragraphs.append(
        f"Wolontariusze oddali {fmt_int(kpi['volunteers'])} dyżurów, średnio {fmt_num(kpi['vol_avg'])} na edycję."
    )
    return paragraphs


def month_grid_through(editions: list[dict], years: list[int], through_year: int) -> list[dict]:
    return poland_month_grid(
        [row for row in editions if int(row["event_date"][:4]) <= through_year],
        [year for year in years if year <= through_year],
    )


def poland_year_payload(
    kpi: dict,
    prev: dict | None,
    all_kpis: dict[int, dict],
    years: list[int],
    slug_by_id: dict[int, str],
    prev_ranking: dict[int, dict],
    heatmap: list[dict],
    yearly: list[dict],
    cumulative: list[dict],
) -> dict:
    changes = location_changes(prev, kpi) if prev else None
    marks = location_marks(kpi["editions"])
    ranking = []
    for index, item in enumerate(kpi["ranking"], start=1):
        old = prev_ranking.get(item["id"])
        extra = marks.get(item["id"], {})
        ranking.append(
            {
                "rank": index,
                "id": item["id"],
                "name": item["name"],
                "slug": slug_by_id[item["id"]],
                "editions": item["editions"],
                "starts": item["starts"],
                "avg": item["avg"],
                "volunteers": item["volunteers"],
                "starts_yoy": yoy(item["starts"], old["starts"]) if old else None,
                "avg_yoy": yoy(item["avg"], old["avg"]) if old else None,
                "max_p": extra.get("max_p"),
                "max_edition": extra.get("max_edition"),
                "max_date": extra.get("max_date"),
                "best_m_time": extra.get("best_m_time", ""),
                "best_m_name": extra.get("best_m_name", ""),
                "best_m_seconds": extra.get("best_m_seconds"),
                "best_f_time": extra.get("best_f_time", ""),
                "best_f_name": extra.get("best_f_name", ""),
                "best_f_seconds": extra.get("best_f_seconds"),
            }
        )
    editions = [compact_edition(row, slug_by_id) for row in kpi["editions"]]
    top_editions = [compact_edition(row, slug_by_id) for row in kpi["top_editions"]]
    top_vol = [
        compact_edition(row, slug_by_id)
        for row in sorted(kpi["editions"], key=lambda r: (-r["volunteers_count"], r["event_date"]))[:8]
    ]
    prev_editions = prev["editions"] if prev else []
    return {
        "scope": "poland-year",
        "title": "parkrun Polska",
        "year": kpi["year"],
        "years": years,
        "kpis": {
            "editions": kpi["editions_count"],
            "starts": kpi["starts"],
            "volunteers": kpi["volunteers"],
            "locations": kpi["locations"],
            "days": kpi["days"],
            "avg": kpi["avg"],
            "median": kpi["median"],
            "vol_avg": kpi["vol_avg"],
            "avg_day": kpi["avg_day"],
            "first_date": kpi["first_date"],
            "last_date": kpi["last_date"],
            "starts_yoy": yoy(kpi["starts"], prev["starts"]) if prev else None,
            "editions_yoy": yoy(kpi["editions_count"], prev["editions_count"]) if prev else None,
            "locations_yoy": yoy(kpi["locations"], prev["locations"]) if prev else None,
            "avg_yoy": yoy(kpi["avg"], prev["avg"]) if prev else None,
            "volunteers_yoy": yoy(kpi["volunteers"], prev["volunteers"]) if prev else None,
        },
        "yoy": yoy_rows(
            prev,
            kpi,
            [
                ("Edycje", "editions_count", "int"),
                ("Dni parkrunu", "days", "int"),
                ("Aktywne lokalizacje", "locations", "int"),
                ("Ukończone biegi", "starts", "int"),
                ("Średnia na edycję", "avg", "num"),
                ("Mediana na edycję", "median", "num"),
                ("Średnia osób w dzień parkrunu", "avg_day", "num"),
                ("Dyżury wolontariackie", "volunteers", "int"),
                ("Średnio wolontariuszy", "vol_avg", "num"),
            ],
        ),
        "months": month_series(kpi["editions"], prev_editions),
        "yearly": yearly,
        "monthly_cumulative": cumulative,
        "report_month": report_month_of(cumulative, kpi["year"]),
        "heatmap": heatmap,
        "days": days_with_times(kpi),
        "ranking": ranking,
        "editions": editions,
        "top_editions": top_editions,
        "top_volunteer_editions": top_vol,
        "highlights": poland_highlights(kpi, prev, all_kpis, changes),
        "narrative": poland_narrative(kpi, prev, all_kpis, changes),
        "covid_note": covid_note(kpi["year"], prev["year"] if prev else None),
        "page_lede": f"Zakres {kpi['first_date']} – {kpi['last_date']}.",
        "changes": changes,
    }


def location_year_payload(
    location: dict,
    kpi: dict,
    prev: dict | None,
    all_kpis: dict[int, dict],
    years: list[int],
    slug_by_id: dict[int, str],
    heatmap: list[dict],
    yearly: list[dict],
    cumulative: list[dict],
) -> dict:
    editions = [compact_edition(row, slug_by_id) for row in kpi["editions"]]
    return {
        "scope": "location-year",
        "title": location["name"],
        "name": location["name"],
        "slug": location["slug"],
        "year": kpi["year"],
        "years": years,
        "kpis": {
            "editions": kpi["editions_count"],
            "starts": kpi["starts"],
            "volunteers": kpi["volunteers"],
            "avg": kpi["avg"],
            "median": kpi["median"],
            "vol_avg": kpi["vol_avg"],
            "min_p": kpi["min_p"],
            "max_p": kpi["max_p"],
            "first_date": kpi["first_date"],
            "last_date": kpi["last_date"],
            "first_edition": kpi["first_edition"],
            "last_edition": kpi["last_edition"],
            "starts_yoy": yoy(kpi["starts"], prev["starts"]) if prev else None,
            "editions_yoy": yoy(kpi["editions_count"], prev["editions_count"]) if prev else None,
            "avg_yoy": yoy(kpi["avg"], prev["avg"]) if prev else None,
            "volunteers_yoy": yoy(kpi["volunteers"], prev["volunteers"]) if prev else None,
        },
        "yoy": yoy_rows(
            prev,
            kpi,
            [
                ("Edycje", "editions_count", "int"),
                ("Ukończone biegi", "starts", "int"),
                ("Średnia na edycję", "avg", "num"),
                ("Mediana na edycję", "median", "num"),
                ("Dyżury wolontariackie", "volunteers", "int"),
                ("Średnio wolontariuszy", "vol_avg", "num"),
            ],
        ),
        "months": month_series(kpi["editions"], prev["editions"] if prev else []),
        "yearly": yearly,
        "monthly_cumulative": cumulative,
        "report_month": report_month_of(cumulative, kpi["year"]),
        "heatmap": heatmap,
        "editions": editions,
        "highlights": location_highlights(location, kpi, prev, all_kpis),
        "narrative": location_narrative(location, kpi, prev, all_kpis),
        "covid_note": covid_note(kpi["year"], prev["year"] if prev else None),
        "page_lede": f"Zakres {kpi['first_date']} – {kpi['last_date']}.",
    }


def yearly_poland_row(kpi: dict, prev: dict | None) -> dict:
    vol_median = median([row["volunteers_count"] for row in kpi["editions"]])
    prev_vol_median = median([row["volunteers_count"] for row in prev["editions"]]) if prev else None
    return {
        "year": kpi["year"],
        "editions": kpi["editions_count"],
        "locations": kpi["locations"],
        "starts": kpi["starts"],
        "avg": kpi["avg"],
        "median": kpi["median"],
        "volunteers": kpi["volunteers"],
        "vol_avg": kpi["vol_avg"],
        "vol_median": vol_median,
        "starts_yoy": yoy(kpi["starts"], prev["starts"]) if prev else None,
        "avg_yoy": yoy(kpi["avg"], prev["avg"]) if prev else None,
        "median_yoy": yoy(kpi["median"], prev["median"]) if prev else None,
        "vol_avg_yoy": yoy(kpi["vol_avg"], prev["vol_avg"]) if prev else None,
        "vol_median_yoy": yoy(vol_median, prev_vol_median) if prev else None,
    }


def poland_month_grid(editions: list[dict], years: list[int]) -> list[dict]:
    buckets: dict[tuple[int, int], dict] = {}
    for row in editions:
        key = (int(row["event_date"][:4]), int(row["event_date"][5:7]))
        bucket = buckets.setdefault(key, {"starts": 0, "editions": 0})
        bucket["starts"] += row["finishers_count"]
        bucket["editions"] += 1
    cells = []
    for year in years:
        for month in range(1, 13):
            item = buckets.get((year, month))
            if item is None:
                cells.append({"year": year, "month": month, "starts": None, "avg": None, "editions": 0})
                continue
            cells.append(
                {
                    "year": year,
                    "month": month,
                    "starts": item["starts"],
                    "editions": item["editions"],
                    "avg": item["starts"] / item["editions"],
                }
            )
    return cells


def main() -> None:
    if not DB_PATH.is_file():
        raise FileNotFoundError(f"Brak bazy: {DB_PATH}")
    generated_at = date.today().isoformat()
    con = connect()
    cur = con.cursor()
    locations = load_locations(cur)
    all_editions = load_editions(cur)
    con.close()

    slug_by_id = {location["id"]: location["slug"] for location in locations}
    first_dates = {location["id"]: location["first_date"] for location in locations}
    years = years_of(all_editions)
    poland_kpis = {year: poland_year_kpis(all_editions, year, first_dates) for year in years}
    last_date = all_editions[-1]["event_date"]
    total_starts = sum(row["finishers_count"] for row in all_editions)
    latest = poland_kpis[years[-1]]
    prev_latest = poland_kpis.get(years[-1] - 1)

    starts_by_location: dict[int, int] = defaultdict(int)
    editions_by_location: dict[int, list[dict]] = defaultdict(list)
    for row in all_editions:
        starts_by_location[row["location_id"]] += row["finishers_count"]
        editions_by_location[row["location_id"]].append(row)

    yearly_rows = []
    prev = None
    for year in years:
        yearly_rows.append(yearly_poland_row(poland_kpis[year], prev))
        prev = poland_kpis[year]

    manifest = {
        "generated": generated_at,
        "first_date": all_editions[0]["event_date"],
        "last_date": last_date,
        "editions": len(all_editions),
        "starts": total_starts,
        "locations": len(locations),
        "years": years,
        "latest": {
            "year": latest["year"],
            "first_date": latest["first_date"],
            "last_date": latest["last_date"],
            "editions": latest["editions_count"],
            "starts": latest["starts"],
            "locations": latest["locations"],
            "avg": latest["avg"],
            "median": latest["median"],
            "volunteers": latest["volunteers"],
            "starts_yoy": yoy(latest["starts"], prev_latest["starts"]) if prev_latest else None,
            "editions_yoy": yoy(latest["editions_count"], prev_latest["editions_count"]) if prev_latest else None,
            "locations_yoy": yoy(latest["locations"], prev_latest["locations"]) if prev_latest else None,
            "avg_yoy": yoy(latest["avg"], prev_latest["avg"]) if prev_latest else None,
            "volunteers_yoy": yoy(latest["volunteers"], prev_latest["volunteers"]) if prev_latest else None,
        },
        "location_catalog": [
            {
                "name": location["name"],
                "slug": location["slug"],
                "first_date": location["first_date"],
                "last_date": location["last_date"],
                "editions": location["editions"],
                "starts": starts_by_location[location["id"]],
            }
            for location in locations
        ],
    }
    write_json(ROOT / "manifest.json", manifest)
    write_text(
        ROOT / "index.html",
        fill_template(
            "root.html",
            {"assets": "assets/", "home": "", "polska": "polska/", "lokalizacje": "lokalizacje/"},
        ),
    )

    poland_cumulative = monthly_cumulative(all_editions)
    poland_index = {
        "generated": generated_at,
        "first_date": all_editions[0]["event_date"],
        "last_date": last_date,
        "editions": len(all_editions),
        "starts": total_starts,
        "locations": len(locations),
        "years": years,
        "latest": manifest["latest"],
        "yearly": yearly_rows,
        "months": poland_month_grid(all_editions, years),
        "monthly_cumulative": poland_cumulative,
        "report_month": report_month_of(poland_cumulative, years[-1]),
        "year": years[-1],
    }
    write_json(ROOT / "polska" / "data.json", poland_index)
    write_text(
        ROOT / "polska" / "index.html",
        fill_template(
            "poland-index.html",
            {"assets": "../assets/", "home": "../", "polska": "", "lokalizacje": "../lokalizacje/"},
        ),
    )

    year_map = {
        "assets": "../../assets/",
        "home": "../../",
        "polska": "../",
        "lokalizacje": "../../lokalizacje/",
    }
    for year in years:
        year_dir = ROOT / "polska" / str(year)
        prev_kpi = poland_kpis.get(year - 1)
        prev_ranking = {item["id"]: item for item in prev_kpi["ranking"]} if prev_kpi else {}
        write_json(
            year_dir / "data.json",
            poland_year_payload(
                poland_kpis[year],
                prev_kpi,
                poland_kpis,
                years,
                slug_by_id,
                prev_ranking,
                month_grid_through(all_editions, years, year),
                yearly_through(yearly_rows, year),
                monthly_cumulative(all_editions, year),
            ),
        )
        mapping = dict(year_map)
        mapping["year"] = str(year)
        for filename, template in POLAND_YEAR_PAGES:
            write_text(year_dir / filename, fill_template(template, mapping))

    locations_manifest = {
        "generated": generated_at,
        "last_date": last_date,
        "locations": manifest["location_catalog"],
    }
    write_json(ROOT / "lokalizacje" / "catalog.json", locations_manifest)
    write_text(
        ROOT / "lokalizacje" / "index.html",
        fill_template(
            "locations-index.html",
            {
                "assets": "../assets/",
                "home": "../",
                "polska": "../polska/",
                "lokalizacje": "",
            },
        ),
    )

    loc_index_map = {
        "assets": "../../assets/",
        "home": "../../",
        "polska": "../../polska/",
        "lokalizacje": "../",
    }
    loc_year_map_base = {
        "assets": "../../../assets/",
        "home": "../../../",
        "polska": "../../../polska/",
        "lokalizacje": "../../",
    }

    for location in locations:
        loc_editions = editions_by_location[location["id"]]
        loc_years = years_of(loc_editions)
        loc_kpis = {
            year: location_year_kpis(loc_editions, year, location["first_date"]) for year in loc_years
        }
        loc_dir = ROOT / "lokalizacje" / location["slug"]
        yearly = []
        prev_loc = None
        for year in loc_years:
            kpi = loc_kpis[year]
            yearly.append(
                {
                    "year": year,
                    "editions": kpi["editions_count"],
                    "starts": kpi["starts"],
                    "avg": kpi["avg"],
                    "median": kpi["median"],
                    "volunteers": kpi["volunteers"],
                    "vol_avg": kpi["vol_avg"],
                    "vol_median": median([row["volunteers_count"] for row in kpi["editions"]]),
                    "starts_yoy": yoy(kpi["starts"], prev_loc["starts"]) if prev_loc else None,
                    "avg_yoy": yoy(kpi["avg"], prev_loc["avg"]) if prev_loc else None,
                    "median_yoy": yoy(kpi["median"], prev_loc["median"]) if prev_loc else None,
                }
            )
            prev_loc = kpi
        latest_loc = loc_kpis[loc_years[-1]]
        prev_latest_loc = loc_kpis.get(loc_years[-1] - 1)
        loc_cumulative = monthly_cumulative(loc_editions)
        write_json(
            loc_dir / "data.json",
            {
                "name": location["name"],
                "slug": location["slug"],
                "first_date": location["first_date"],
                "last_date": location["last_date"],
                "editions": location["editions"],
                "starts": starts_by_location[location["id"]],
                "avg": starts_by_location[location["id"]] / location["editions"],
                "volunteers": sum(row["volunteers_count"] for row in loc_editions),
                "years": loc_years,
                "yearly": yearly,
                "heatmap": poland_month_grid(loc_editions, loc_years),
                "monthly_cumulative": loc_cumulative,
                "report_month": report_month_of(loc_cumulative, loc_years[-1]),
                "year": loc_years[-1],
                "latest": {
                    "year": latest_loc["year"],
                    "starts": latest_loc["starts"],
                    "starts_yoy": yoy(latest_loc["starts"], prev_latest_loc["starts"]) if prev_latest_loc else None,
                },
            },
        )
        write_text(loc_dir / "index.html", fill_template("location-index.html", loc_index_map))
        for year in loc_years:
            year_dir = loc_dir / str(year)
            write_json(
                year_dir / "data.json",
                location_year_payload(
                    location,
                    loc_kpis[year],
                    loc_kpis.get(year - 1),
                    loc_kpis,
                    loc_years,
                    slug_by_id,
                    month_grid_through(loc_editions, loc_years, year),
                    yearly_through(yearly, year),
                    monthly_cumulative(loc_editions, year),
                ),
            )
            mapping = dict(loc_year_map_base)
            mapping["year"] = str(year)
            for filename, template in LOCATION_YEAR_PAGES:
                write_text(year_dir / filename, fill_template(template, mapping))

    print(
        f"Zapisano stronę HTML: Polska {years[0]}-{years[-1]}, {len(locations)} lokalizacji, stan {last_date}"
    )


if __name__ == "__main__":
    main()
