from __future__ import annotations

import re
import sqlite3
import unicodedata
from collections import Counter, defaultdict
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parent
DB_PATH = ROOT.parents[2] / "parkrun_project_v2_all" / "data" / "app.db"
POLAND_START = date(2011, 10, 15)
EDITION_MILESTONES = (1, 50, 100, 150, 200, 250, 300, 350, 400, 450, 500, 550, 600, 650, 700, 750)
MONTHS_PL = (
    "styczeń",
    "luty",
    "marzec",
    "kwiecień",
    "maj",
    "czerwiec",
    "lipiec",
    "sierpień",
    "wrzesień",
    "październik",
    "listopad",
    "grudzień",
)
SLUG_MAP = str.maketrans(
    {
        "ą": "a",
        "ć": "c",
        "ę": "e",
        "ł": "l",
        "ń": "n",
        "ó": "o",
        "ś": "s",
        "ź": "z",
        "ż": "z",
    }
)


def connect() -> sqlite3.Connection:
    con = sqlite3.connect(f"file:{DB_PATH.as_posix()}?mode=ro", uri=True)
    con.row_factory = sqlite3.Row
    return con


def parse_time(value: str | None) -> int | None:
    if not value or ":" not in value:
        return None
    parts = value.strip().split(":")
    try:
        nums = [int(p) for p in parts]
    except ValueError:
        return None
    if len(nums) == 2:
        return nums[0] * 60 + nums[1]
    if len(nums) == 3:
        return nums[0] * 3600 + nums[1] * 60 + nums[2]
    return None


def fmt_int(n: int | float | None) -> str:
    if n is None:
        return "—"
    return f"{int(n):,}".replace(",", " ")


def fmt_num(n: float | None, digits: int = 1) -> str:
    if n is None:
        return "—"
    sign = "-" if n < 0 else ""
    value = abs(n)
    whole, frac = f"{value:.{digits}f}".split(".")
    grouped = f"{int(whole):,}".replace(",", " ")
    if digits == 0:
        return f"{sign}{grouped}"
    return f"{sign}{grouped},{frac}"


def fmt_pct(n: float | None) -> str:
    if n is None:
        return "—"
    sign = "+" if n > 0 else ""
    return f"{sign}{fmt_num(n, 1)}%"


def plural(n: int, one: str, few: str, many: str) -> str:
    n_abs = abs(int(n))
    if n_abs == 1:
        return one
    if 12 <= (n_abs % 100) <= 14:
        return many
    if 2 <= (n_abs % 10) <= 4:
        return few
    return many


def fmt_count(n: int, one: str, few: str, many: str) -> str:
    return f"{fmt_int(n)} {plural(n, one, few, many)}"


def fmt_time(seconds: int | None) -> str:
    if seconds is None:
        return "—"
    hours, rem = divmod(seconds, 3600)
    minutes, secs = divmod(rem, 60)
    if hours:
        return f"{hours}:{minutes:02d}:{secs:02d}"
    return f"{minutes}:{secs:02d}"


def median(values: list[float]) -> float | None:
    if not values:
        return None
    ordered = sorted(values)
    n = len(ordered)
    mid = n // 2
    if n % 2:
        return float(ordered[mid])
    return (ordered[mid - 1] + ordered[mid]) / 2


def yoy(current: float | None, previous: float | None) -> float | None:
    if current is None or previous in (None, 0):
        return None
    return (current - previous) / previous * 100


def trend_word(delta_pct: float | None) -> str:
    if delta_pct is None:
        return "brak porównania"
    if delta_pct > 1:
        return "wzrost"
    if delta_pct < -1:
        return "spadek"
    return "stabilnie"


def slugify(name: str) -> str:
    text = unicodedata.normalize("NFKC", name).lower().translate(SLUG_MAP)
    text = re.sub(r"[^a-z0-9]+", "-", text).strip("-")
    return text or "lokalizacja"


def load_locations(cur: sqlite3.Cursor) -> list[dict]:
    rows = cur.execute(
        """
        SELECT l.id, l.name, l.home_page_url,
               MIN(e.event_date) AS first_date,
               MAX(e.event_date) AS last_date,
               COUNT(e.id) AS editions
        FROM locations l
        JOIN event_editions e ON e.location_id = l.id
        GROUP BY l.id, l.name, l.home_page_url
        ORDER BY l.name
        """
    )
    used: dict[str, int] = {}
    locations = []
    for row in rows:
        slug = slugify(row["name"])
        if slug in used:
            slug = f"{slug}-{row['id']}"
        used[slug] = row["id"]
        locations.append(
            {
                "id": row["id"],
                "name": row["name"],
                "slug": slug,
                "home_page_url": row["home_page_url"],
                "first_date": row["first_date"],
                "last_date": row["last_date"],
                "editions": row["editions"],
            }
        )
    return locations


def load_editions(cur: sqlite3.Cursor, location_id: int | None = None) -> list[dict]:
    sql = """
        SELECT e.location_id, l.name AS location_name, e.edition_number, e.event_date,
               e.finishers_count, e.volunteers_count,
               e.first_male_name, e.first_male_time,
               e.first_female_name, e.first_female_time
        FROM event_editions e
        JOIN locations l ON l.id = e.location_id
    """
    params: tuple = ()
    if location_id is not None:
        sql += " WHERE e.location_id = ?"
        params = (location_id,)
    sql += " ORDER BY e.event_date, e.location_id, e.edition_number"
    return [dict(row) for row in cur.execute(sql, params)]


def years_of(editions: list[dict]) -> list[int]:
    return sorted({int(row["event_date"][:4]) for row in editions})


def in_year(editions: list[dict], year: int) -> list[dict]:
    prefix = str(year)
    return [row for row in editions if row["event_date"].startswith(prefix)]


def best_time(editions: list[dict], name_key: str, time_key: str) -> dict | None:
    best = None
    for row in editions:
        seconds = parse_time(row[time_key])
        name = (row[name_key] or "").strip()
        if seconds is None or not name:
            continue
        if best is None or seconds < best["seconds"]:
            best = {
                "seconds": seconds,
                "time": row[time_key],
                "name": name,
                "date": row["event_date"],
                "location": row["location_name"],
                "edition_number": row["edition_number"],
            }
    return best


def top_winners(editions: list[dict], name_key: str) -> tuple[list[str], int]:
    counts = Counter(
        (row[name_key] or "").strip()
        for row in editions
        if (row[name_key] or "").strip()
    )
    if not counts:
        return [], 0
    top_n = max(counts.values())
    names = sorted(name for name, n in counts.items() if n == top_n)
    return names, top_n


def month_peak(editions: list[dict]) -> dict | None:
    months: dict[int, dict] = {}
    for row in editions:
        month = int(row["event_date"][5:7])
        bucket = months.setdefault(month, {"editions": 0, "starts": 0})
        bucket["editions"] += 1
        bucket["starts"] += row["finishers_count"]
    if not months:
        return None
    month_id = max(months, key=lambda m: (months[m]["starts"], months[m]["editions"]))
    return {
        "label": MONTHS_PL[month_id - 1],
        "starts": months[month_id]["starts"],
        "editions": months[month_id]["editions"],
        "avg": months[month_id]["starts"] / months[month_id]["editions"],
    }


def day_totals(editions: list[dict]) -> list[dict]:
    days: dict[str, dict] = {}
    for row in editions:
        bucket = days.setdefault(
            row["event_date"],
            {"date": row["event_date"], "starts": 0, "editions": 0, "locations": set()},
        )
        bucket["starts"] += row["finishers_count"]
        bucket["editions"] += 1
        bucket["locations"].add(row["location_id"])
    result = []
    for item in days.values():
        result.append(
            {
                "date": item["date"],
                "starts": item["starts"],
                "editions": item["editions"],
                "locations": len(item["locations"]),
            }
        )
    result.sort(key=lambda item: item["date"])
    return result


def anniversary_window(start: date, year: int, editions: list[dict]) -> dict | None:
    years_alive = year - start.year
    try:
        target = date(year, start.month, start.day)
    except ValueError:
        target = date(year, start.month, 28)
    if years_alive < 0:
        return None
    if years_alive == 0:
        first = editions[0] if editions else None
        return {"kind": "start", "years": 0, "target": start.isoformat(), "first": first}
    before = None
    after = None
    for row in editions:
        edition_day = date.fromisoformat(row["event_date"])
        if edition_day <= target:
            before = row
        elif after is None:
            after = row
    pause = before is None or (target - date.fromisoformat(before["event_date"])).days > 10
    kind = "jubileusz" if years_alive % 5 == 0 else "kolejny rok"
    return {
        "kind": kind,
        "years": years_alive,
        "target": target.isoformat(),
        "before": before,
        "after": after,
        "pause": pause,
    }


def location_year_kpis(editions: list[dict], year: int, first_date: str) -> dict:
    rows = in_year(editions, year)
    starts = sum(row["finishers_count"] for row in rows)
    vols = sum(row["volunteers_count"] for row in rows)
    finishers = [row["finishers_count"] for row in rows]
    max_ed = max(rows, key=lambda r: (r["finishers_count"], -r["edition_number"])) if rows else None
    min_ed = min(rows, key=lambda r: (r["finishers_count"], r["edition_number"])) if rows else None
    max_vol = max(rows, key=lambda r: (r["volunteers_count"], -r["edition_number"])) if rows else None
    male_names, male_wins = top_winners(rows, "first_male_name")
    female_names, female_wins = top_winners(rows, "first_female_name")
    special = [
        row
        for row in rows
        if row["event_date"][5:] in {"01-01", "12-24", "12-25", "12-26", "12-31"}
        or date.fromisoformat(row["event_date"]).weekday() != 5
    ]
    return {
        "year": year,
        "editions": rows,
        "editions_count": len(rows),
        "starts": starts,
        "volunteers": vols,
        "avg": (starts / len(rows)) if rows else None,
        "median": median(finishers),
        "vol_avg": (vols / len(rows)) if rows else None,
        "min_p": min(finishers) if finishers else None,
        "max_p": max(finishers) if finishers else None,
        "first_date": rows[0]["event_date"] if rows else None,
        "last_date": rows[-1]["event_date"] if rows else None,
        "first_edition": rows[0]["edition_number"] if rows else None,
        "last_edition": rows[-1]["edition_number"] if rows else None,
        "best_m": best_time(rows, "first_male_name", "first_male_time"),
        "best_f": best_time(rows, "first_female_name", "first_female_time"),
        "male_winners": male_names,
        "male_wins": male_wins,
        "female_winners": female_names,
        "female_wins": female_wins,
        "best_month": month_peak(rows),
        "max_ed": max_ed,
        "min_ed": min_ed,
        "max_vol": max_vol,
        "special": special,
        "milestones": [row for row in rows if row["edition_number"] in EDITION_MILESTONES],
        "anniversary": anniversary_window(date.fromisoformat(first_date), year, rows),
        "top_editions": sorted(rows, key=lambda r: (-r["finishers_count"], r["event_date"]))[:5],
    }


def poland_year_kpis(editions: list[dict], year: int, first_dates: dict[int, str]) -> dict:
    rows = in_year(editions, year)
    starts = sum(row["finishers_count"] for row in rows)
    vols = sum(row["volunteers_count"] for row in rows)
    finishers = [row["finishers_count"] for row in rows]
    days = day_totals(rows)
    day_starts = [item["starts"] for item in days]
    locations = {row["location_id"] for row in rows}
    new_locations = sorted(
        {
            row["location_name"]
            for row in rows
            if first_dates[row["location_id"]].startswith(str(year))
        }
    )
    by_location: dict[int, dict] = {}
    for row in rows:
        bucket = by_location.setdefault(
            row["location_id"],
            {
                "name": row["location_name"],
                "editions": 0,
                "starts": 0,
                "volunteers": 0,
            },
        )
        bucket["editions"] += 1
        bucket["starts"] += row["finishers_count"]
        bucket["volunteers"] += row["volunteers_count"]
    ranking = []
    for location_id, item in by_location.items():
        ranking.append(
            {
                "id": location_id,
                "name": item["name"],
                "editions": item["editions"],
                "starts": item["starts"],
                "avg": item["starts"] / item["editions"],
                "volunteers": item["volunteers"],
            }
        )
    ranking.sort(key=lambda item: (-item["starts"], item["name"]))
    top_share = (ranking[0]["starts"] / starts * 100) if ranking and starts else None
    top10_share = (sum(item["starts"] for item in ranking[:10]) / starts * 100) if ranking and starts else None
    record_day = max(days, key=lambda item: (item["starts"], item["date"])) if days else None
    special_days = [
        item
        for item in days
        if item["date"][5:] in {"01-01", "12-24", "12-25", "12-26", "12-31"}
        or date.fromisoformat(item["date"]).weekday() != 5
    ]
    return {
        "year": year,
        "editions": rows,
        "editions_count": len(rows),
        "starts": starts,
        "volunteers": vols,
        "avg": (starts / len(rows)) if rows else None,
        "median": median(finishers),
        "vol_avg": (vols / len(rows)) if rows else None,
        "locations": len(locations),
        "new_locations": new_locations,
        "days": len(days),
        "avg_day": (starts / len(days)) if days else None,
        "median_day": median(day_starts),
        "avg_locations_day": (sum(item["locations"] for item in days) / len(days)) if days else None,
        "first_date": rows[0]["event_date"] if rows else None,
        "last_date": rows[-1]["event_date"] if rows else None,
        "best_month": month_peak(rows),
        "record_day": record_day,
        "top_editions": sorted(rows, key=lambda r: (-r["finishers_count"], r["event_date"]))[:8],
        "ranking": ranking,
        "top_share": top_share,
        "top10_share": top10_share,
        "best_m": best_time(rows, "first_male_name", "first_male_time"),
        "best_f": best_time(rows, "first_female_name", "first_female_time"),
        "special_days": special_days,
        "anniversary": anniversary_window(POLAND_START, year, rows),
        "day_rows": days,
    }


def join_names(names: list[str]) -> str:
    if not names:
        return "—"
    if len(names) == 1:
        return names[0]
    return ", ".join(names[:-1]) + " i " + names[-1]


def rank_by(all_kpis: dict[int, dict], year: int, key: str) -> int:
    ordered = sorted(all_kpis.values(), key=lambda item: item[key] or 0, reverse=True)
    for index, item in enumerate(ordered, start=1):
        if item["year"] == year:
            return index
    return 0


def comparison_table(prev: dict, kpi: dict, rows: list[tuple[str, str, str]]) -> list[str]:
    lines = [
        "| Metryka | Poprzedni rok | Ten rok | Zmiana | Ocena |",
        "|---|---|---|---|---|",
    ]
    for label, key, kind in rows:
        old = prev[key]
        new = kpi[key]
        delta = yoy(float(new) if new is not None else None, float(old) if old is not None else None)
        if kind == "int":
            old_txt, new_txt = fmt_int(old), fmt_int(new)
        else:
            old_txt, new_txt = fmt_num(old), fmt_num(new)
        lines.append(f"| {label} | {old_txt} | {new_txt} | {fmt_pct(delta)} | {trend_word(delta)} |")
    return lines


SHORT_SEASON_SHARE = 0.75
MIN_FULL_COUNTRY_DAYS = 40
MIN_EXTRA_EDITIONS = 10


def empty_tally() -> dict:
    return {"up": 0, "down": 0, "stable": 0, "n": 0}


def add_tally(tally: dict, delta_pct: float | None) -> None:
    word = trend_word(delta_pct)
    if word == "wzrost":
        tally["up"] += 1
    elif word == "spadek":
        tally["down"] += 1
    else:
        tally["stable"] += 1
    tally["n"] += 1


def tally_rows(rows: list[dict]) -> dict:
    avg = empty_tally()
    starts = empty_tally()
    for row in rows:
        add_tally(avg, row["avg_pct"])
        add_tally(starts, row["starts_pct"])
    return {"avg": avg, "starts": starts}


def short_previous_season(prev_editions: int, now_editions: int, prev_days: int) -> bool:
    if prev_days < MIN_FULL_COUNTRY_DAYS:
        return False
    return prev_editions < prev_days * SHORT_SEASON_SHARE and now_editions >= prev_editions + MIN_EXTRA_EDITIONS


def location_yoy_summary(prev: dict, kpi: dict) -> dict:
    prev_map = {item["id"]: item for item in prev["ranking"]}
    comparable = []
    short_prev = []
    new_names = []
    returned_names = []
    new_set = set(kpi["new_locations"])
    for item in kpi["ranking"]:
        old = prev_map.get(item["id"])
        if not old or not old["starts"]:
            if item["name"] in new_set:
                new_names.append(item["name"])
            else:
                returned_names.append(item["name"])
            continue
        row = {
            "id": item["id"],
            "name": item["name"],
            "prev_editions": old["editions"],
            "editions": item["editions"],
            "prev_starts": old["starts"],
            "starts": item["starts"],
            "prev_avg": old["avg"],
            "avg": item["avg"],
            "starts_pct": yoy(item["starts"], old["starts"]),
            "avg_pct": yoy(item["avg"], old["avg"]),
        }
        comparable.append(row)
        if short_previous_season(old["editions"], item["editions"], prev["days"]):
            short_prev.append(row)
    short_ids = {row["id"] for row in short_prev}
    full = [row for row in comparable if row["id"] not in short_ids]
    short_prev.sort(key=lambda row: row["name"])
    new_names.sort()
    returned_names.sort()
    full_growth = [row for row in full if (row["starts_pct"] or 0) > 0]
    full_growth.sort(key=lambda row: (-(row["starts_pct"] or 0), row["name"]))
    return {
        "comparable": len(comparable),
        "all": tally_rows(comparable),
        "full": tally_rows(full),
        "short_prev": short_prev,
        "new_names": new_names,
        "returned_names": returned_names,
        "full_growth": full_growth,
    }


def stayed_word(n: int) -> str:
    return plural(n, "została", "zostały", "zostało")


def tally_sentence(avg: dict, starts: dict) -> str:
    avg_stable = (
        f", a {avg['stable']} {stayed_word(avg['stable'])} przy podobnym wyniku" if avg["stable"] else ""
    )
    starts_stable = (
        f", a {starts['stable']} {stayed_word(starts['stable'])} przy podobnym wyniku" if starts["stable"] else ""
    )
    return (
        f"średnią na edycję zwiększyło {avg['up']}, zmniejszyło {avg['down']}{avg_stable}. "
        f"Frekwencję, czyli sumę ukończonych biegów, poprawiło {starts['up']}, "
        f"zmniejszyło {starts['down']}{starts_stable}."
    )


def location_yoy_paragraphs(prev: dict, kpi: dict) -> list[str]:
    summary = location_yoy_summary(prev, kpi)
    if not summary["comparable"]:
        return []
    paragraphs = [
        (
            f"Wśród {fmt_count(summary['comparable'], 'lokalizacji', 'lokalizacji', 'lokalizacji')} "
            f"aktywnych w {prev['year']} i {kpi['year']} {tally_sentence(summary['all']['avg'], summary['all']['starts'])}"
        )
    ]
    short = summary["short_prev"]
    if short:
        bits = [
            (
                f"{row['name']} ({fmt_count(row['prev_editions'], 'edycja', 'edycje', 'edycji')} w {prev['year']}, "
                f"{fmt_count(row['editions'], 'edycja', 'edycje', 'edycji')} w {kpi['year']}; "
                f"suma {fmt_pct(row['starts_pct'])}, średnia {fmt_pct(row['avg_pct'])})"
            )
            for row in short
        ]
        paragraphs.append(
            f"Krótszy sezon w {prev['year']} miały: "
            + join_names(bits)
            + f". Przy takiej różnicy liczby edycji suma biegów r/r pokazuje głównie dłuższy kalendarz w {kpi['year']}. "
            "Do oceny frekwencji tych lokalizacji ważniejsza jest średnia na edycję."
        )
        paragraphs.append(
            f"Wśród lokalizacji z pełniejszym sezonem w {prev['year']} "
            + tally_sentence(summary["full"]["avg"], summary["full"]["starts"])
        )
    if summary["new_names"]:
        paragraphs.append(
            f"Bez porównania rok do roku zostaje "
            f"{fmt_count(len(summary['new_names']), 'nowa lokalizacja', 'nowe lokalizacje', 'nowych lokalizacji')}: "
            + join_names(summary["new_names"])
            + "."
        )
    if summary["returned_names"]:
        paragraphs.append(
            f"Po przerwie wróciło {fmt_count(len(summary['returned_names']), 'lokalizacja', 'lokalizacje', 'lokalizacji')}: "
            + join_names(summary["returned_names"])
            + "."
        )
    return paragraphs


def location_changes(prev: dict, kpi: dict) -> dict:
    prev_map = {item["id"]: item for item in prev["ranking"]}
    now_map = {item["id"]: item for item in kpi["ranking"]}
    growth = []
    for item in kpi["ranking"]:
        old = prev_map.get(item["id"])
        if not old or old["editions"] < 10 or item["editions"] < 10 or not old["starts"]:
            continue
        growth.append(
            {
                "name": item["name"],
                "prev_starts": old["starts"],
                "starts": item["starts"],
                "pct": yoy(item["starts"], old["starts"]),
            }
        )
    growth.sort(key=lambda item: (-(item["pct"] or 0), item["name"]))
    drops = [item for item in growth if (item["pct"] or 0) < 0]
    drops.sort(key=lambda item: ((item["pct"] or 0), item["name"]))
    silent = sorted(
        prev_map[location_id]["name"]
        for location_id in prev_map
        if location_id not in now_map
    )
    return {
        "growth": [item for item in growth if (item["pct"] or 0) > 0][:5],
        "drop": drops[:5],
        "silent": silent,
    }


def same_day_last_year(prev: dict | None, day: str | None) -> dict | None:
    if not prev or not day:
        return None
    month_day = day[5:]
    current = date.fromisoformat(day)
    try:
        target = current.replace(year=current.year - 1)
    except ValueError:
        target = date(current.year - 1, current.month, 28)
    nearest = None
    nearest_delta = None
    for item in prev["day_rows"]:
        if item["date"][5:] == month_day:
            return item
        delta = abs((date.fromisoformat(item["date"]) - target).days)
        if nearest is None or delta < nearest_delta:
            nearest = item
            nearest_delta = delta
    if nearest is not None and nearest_delta is not None and nearest_delta <= 3:
        return nearest
    return None


def covid_note(year: int, prev_year: int | None) -> str | None:
    years = {year}
    if prev_year is not None:
        years.add(prev_year)
    if years & {2020, 2021}:
        return (
            "Lata 2020–2021 obejmują przerwę pandemiczną, więc porównanie sum z pełnym sezonem "
            "trzeba czytać razem z liczbą edycji i dni parkrunu."
        )
    return None


def render_poland_year(
    kpi: dict,
    prev: dict | None,
    all_kpis: dict[int, dict],
    generated_at: str,
) -> str:
    year = kpi["year"]
    lines = [
        f"# parkrun Polska — rok {year}",
        "",
        f"Zakres: {kpi['first_date']} – {kpi['last_date']}.",
        f"Źródło: `app.db` z aplikacji parkrun (`run.bat`). Wygenerowano: {generated_at}.",
        "",
        "## 1. Statystyki ogólne",
        "",
        "| Metryka | Wartość |",
        "|---|---|",
        f"| Edycje | {fmt_int(kpi['editions_count'])} |",
        f"| Dni parkrunu | {fmt_int(kpi['days'])} |",
        f"| Aktywne lokalizacje | {fmt_int(kpi['locations'])} |",
        f"| Nowe lokalizacje | {fmt_int(len(kpi['new_locations']))} |",
        f"| Ukończone biegi | {fmt_int(kpi['starts'])} |",
        f"| Średnia na edycję | {fmt_num(kpi['avg'])} |",
        f"| Mediana na edycję | {fmt_num(kpi['median'])} |",
        f"| Średnia osób w dzień parkrunu | {fmt_num(kpi['avg_day'])} |",
        f"| Średnio lokalizacji w dzień parkrunu | {fmt_num(kpi['avg_locations_day'])} |",
        f"| Dyżury wolontariackie | {fmt_int(kpi['volunteers'])} |",
        f"| Średnio wolontariuszy na edycję | {fmt_num(kpi['vol_avg'])} |",
    ]
    if kpi["best_m"]:
        best = kpi["best_m"]
        lines.append(
            f"| Najszybszy zwycięzca M | {best['time']} — {best['name']} "
            f"({best['location']}, {best['date']}) |"
        )
    if kpi["best_f"]:
        best = kpi["best_f"]
        lines.append(
            f"| Najszybsza zwyciężczyni K | {best['time']} — {best['name']} "
            f"({best['location']}, {best['date']}) |"
        )
    lines += ["", "## 2. Porównanie z poprzednim rokiem", ""]
    if prev is None:
        lines.append("To pierwszy rok parkrunu w Polsce, więc nie ma porównania rok do roku.")
        lines.append(
            f"Pierwsza edycja odbyła się {POLAND_START.isoformat()} w Gdyni."
        )
    else:
        lines.extend(
            comparison_table(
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
            )
        )
        lines.append("")
        start_delta = yoy(kpi["starts"], prev["starts"])
        avg_delta = yoy(kpi["avg"], prev["avg"])
        loc_delta = yoy(kpi["locations"], prev["locations"])
        lines.append(
            f"Suma ukończonych biegów: **{trend_word(start_delta)}** ({fmt_pct(start_delta)}). "
            f"Średnia na edycję: **{trend_word(avg_delta)}** ({fmt_pct(avg_delta)}). "
            f"Liczba lokalizacji: **{trend_word(loc_delta)}** ({fmt_pct(loc_delta)})."
        )
        note = covid_note(year, prev["year"])
        if note:
            lines.append(note)
        if prev["editions_count"] != kpi["editions_count"] or prev["locations"] != kpi["locations"]:
            lines.append(
                "Gdy przybywa lokalizacji albo zmienia się liczba edycji, suma krajowa i średnia "
                "na edycję mogą iść w inną stronę. Do oceny typowej frekwencji ważniejsza jest mediana."
            )
    lines += ["", "## 3. Miejsce roku w historii", ""]
    lines.append(f"- Ukończone biegi: **{rank_by(all_kpis, year, 'starts')}.** miejsce wśród lat w danych.")
    lines.append(f"- Średnia na edycję: **{rank_by(all_kpis, year, 'avg')}.** miejsce.")
    lines.append(f"- Aktywne lokalizacje: **{rank_by(all_kpis, year, 'locations')}.** miejsce.")
    if max(all_kpis.values(), key=lambda item: item["starts"])["year"] == year:
        lines.append("- To rekordowy rok pod względem liczby ukończonych biegów w Polsce.")
    lines += ["", "## 4. Jubileusze i kamienie milowe", ""]
    anni = kpi["anniversary"]
    if anni:
        if anni["kind"] == "start":
            first = anni["first"]
            lines.append(
                f"- **Start parkrunu w Polsce.** {first['event_date']}, {first['location_name']}, "
                f"{fmt_count(first['finishers_count'], 'osoba', 'osoby', 'osób')}."
            )
        else:
            lines.append(f"- **{anni['years']}. urodziny parkrunu w Polsce** przypadają {anni['target']}.")
            if anni.get("pause"):
                lines.append("- W okolicy urodzin nie było edycji.")
            elif anni.get("before"):
                before_day = next(
                    (item for item in kpi["day_rows"] if item["date"] == anni["before"]["event_date"]),
                    None,
                )
                if before_day:
                    lines.append(
                        f"- Dzień parkrunu w tygodniu urodzin: {before_day['date']}, "
                        f"{fmt_count(before_day['starts'], 'osoba', 'osoby', 'osób')} "
                        f"w {fmt_count(before_day['locations'], 'lokalizacji', 'lokalizacjach', 'lokalizacjach')}."
                    )
            if anni["years"] in {5, 10, 15}:
                lines.append(f"- To rok jubileuszowy: parkrun w Polsce kończy {anni['years']} lat.")
    if kpi["new_locations"]:
        lines.append("- Nowe lokalizacje w tym roku: " + ", ".join(kpi["new_locations"]) + ".")
    else:
        lines.append("- W tym roku nie wystartowała żadna nowa lokalizacja.")
    lines += ["", "## 5. Edycje i dni parkrunu", ""]
    if kpi["best_month"]:
        bm = kpi["best_month"]
        lines.append(
            f"- Najmocniejszy miesiąc: **{bm['label']}** — {fmt_int(bm['starts'])} ukończonych biegów, "
            f"{fmt_count(bm['editions'], 'edycja', 'edycje', 'edycji')}."
        )
    if kpi["record_day"]:
        day = kpi["record_day"]
        lines.append(
            f"- Najmocniejszy dzień: **{day['date']}** — {fmt_int(day['starts'])} osób "
            f"w {fmt_count(day['locations'], 'lokalizacji', 'lokalizacjach', 'lokalizacjach')}."
        )
        prev_same = same_day_last_year(prev, day["date"])
        if prev_same:
            delta = yoy(day["starts"], prev_same["starts"])
            label = (
                "Ten sam dzień rok wcześniej"
                if prev_same["date"][5:] == day["date"][5:]
                else "Najbliższy dzień parkrunu rok wcześniej"
            )
            lines.append(
                f"- {label} ({prev_same['date']}): {fmt_int(prev_same['starts'])} osób, "
                f"zmiana {fmt_pct(delta)} ({trend_word(delta)})."
            )
    holiday = [
        item
        for item in kpi["special_days"]
        if item["date"][5:] in {"01-01", "12-24", "12-25", "12-26", "12-31"}
    ]
    other_special = [item for item in kpi["special_days"] if item not in holiday]
    if holiday:
        bits = []
        for item in holiday:
            text = f"{item['date']} ({fmt_int(item['starts'])} os., {item['locations']} lok.)"
            prev_same = same_day_last_year(prev, item["date"])
            if prev_same:
                text += f", rok wcześniej {fmt_int(prev_same['starts'])} os"
            bits.append(text)
        lines.append("- Nowy Rok, święta i dni poza sobotą: " + "; ".join(bits) + ".")
    if other_special:
        bits = [
            f"{item['date']} ({fmt_int(item['starts'])} os., {item['locations']} lok.)"
            for item in other_special
        ]
        lines.append("- Inne dni poza sobotą: " + "; ".join(bits) + ".")
    lines.append("")
    lines.append("Największe edycje roku:")
    lines.append("")
    lines.append("| Lokalizacja | Edycja | Data | Osoby | Wolontariusze |")
    lines.append("|---|---|---|---|---|")
    for row in kpi["top_editions"]:
        lines.append(
            f"| {row['location_name']} | #{row['edition_number']} | {row['event_date']} | "
            f"{fmt_int(row['finishers_count'])} | {fmt_int(row['volunteers_count'])} |"
        )
    lines += ["", "## 6. Lokalizacje", ""]
    lines.append("Czołówka roku według sumy ukończonych biegów:")
    lines.append("")
    lines.append("| Lokalizacja | Edycje | Starty | Śr./edycję | Wolontariat |")
    lines.append("|---|---|---|---|---|")
    for item in kpi["ranking"][:10]:
        lines.append(
            f"| {item['name']} | {item['editions']} | {fmt_int(item['starts'])} | "
            f"{fmt_num(item['avg'])} | {fmt_int(item['volunteers'])} |"
        )
    if kpi["ranking"] and kpi["top_share"] is not None:
        top = kpi["ranking"][0]
        lines.append("")
        lines.append(
            f"- Udział największej lokalizacji ({top['name']}): **{fmt_num(kpi['top_share'])}%** "
            f"ukończonych biegów w Polsce."
        )
        lines.append(
            f"- Udział 10 największych lokalizacji: **{fmt_num(kpi['top10_share'])}%**."
        )
    if prev:
        changes = location_changes(prev, kpi)
        if changes["growth"]:
            lines.append("")
            lines.append("Największy wzrost sumy biegów r/r (lokalizacje z co najmniej 10 edycjami w obu latach):")
            lines.append("")
            lines.append("| Lokalizacja | Poprzedni rok | Ten rok | Zmiana |")
            lines.append("|---|---|---|---|")
            for item in changes["growth"]:
                lines.append(
                    f"| {item['name']} | {fmt_int(item['prev_starts'])} | {fmt_int(item['starts'])} | "
                    f"{fmt_pct(item['pct'])} |"
                )
        if changes["drop"]:
            lines.append("")
            lines.append("Największy spadek sumy biegów r/r:")
            lines.append("")
            lines.append("| Lokalizacja | Poprzedni rok | Ten rok | Zmiana |")
            lines.append("|---|---|---|---|")
            for item in changes["drop"]:
                lines.append(
                    f"| {item['name']} | {fmt_int(item['prev_starts'])} | {fmt_int(item['starts'])} | "
                    f"{fmt_pct(item['pct'])} |"
                )
        if changes["silent"]:
            lines.append("")
            lines.append(
                "- Lokalizacje aktywne rok wcześniej, bez edycji w tym roku: "
                + ", ".join(changes["silent"])
                + "."
            )
        else:
            lines.append("- Żadna lokalizacja aktywna rok wcześniej nie zamilkła w tym roku.")
    lines += ["", "## 7. Raport tekstowy", ""]
    paragraph = [
        f"W {year} roku parkrun w Polsce zorganizował "
        f"{fmt_count(kpi['editions_count'], 'edycję', 'edycje', 'edycji')} "
        f"w {fmt_count(kpi['locations'], 'lokalizacji', 'lokalizacjach', 'lokalizacjach')} "
        f"i zebrał {fmt_count(kpi['starts'], 'ukończony bieg', 'ukończone biegi', 'ukończonych biegów')}."
    ]
    if prev:
        start_delta = yoy(kpi["starts"], prev["starts"])
        avg_delta = yoy(kpi["avg"], prev["avg"])
        paragraph.append(
            f"Względem {prev['year']} suma biegów to {trend_word(start_delta)} {fmt_pct(start_delta)}, "
            f"a średnia na edycję to {trend_word(avg_delta)} {fmt_pct(avg_delta)}."
        )
        paragraph.extend(location_yoy_paragraphs(prev, kpi))
    paragraph.append(
        f"Typowa edycja miała {fmt_num(kpi['median'])} osób, a średnio {fmt_num(kpi['avg'])}. "
        f"W dzień parkrunu biegało średnio {fmt_num(kpi['avg_day'])} osób."
    )
    if kpi["new_locations"]:
        paragraph.append(
            f"Wystartowało {fmt_count(len(kpi['new_locations']), 'nowa lokalizacja', 'nowe lokalizacje', 'nowych lokalizacji')}."
        )
    if anni and anni["kind"] != "start":
        paragraph.append(f"Rok obejmuje {anni['years']}. urodziny parkrunu w Polsce ({anni['target']}).")
    if kpi["record_day"]:
        paragraph.append(
            f"Najmocniejszy dzień to {kpi['record_day']['date']} "
            f"z {fmt_int(kpi['record_day']['starts'])} osobami."
        )
    if kpi["ranking"]:
        top = kpi["ranking"][0]
        paragraph.append(
            f"Najwięcej ukończonych biegów miała lokalizacja {top['name']} ({fmt_int(top['starts'])}, "
            f"{fmt_num(kpi['top_share'])}% kraju)."
        )
    if prev:
        summary = location_yoy_summary(prev, kpi)
        if summary["full_growth"]:
            best = summary["full_growth"][0]
            paragraph.append(
                f"Najmocniej urosła lokalizacja {best['name']} ({fmt_pct(best['starts_pct'])} r/r)."
            )
    paragraph.append(f"Wolontariusze obsadzili {fmt_int(kpi['volunteers'])} dyżurów.")
    lines.append(" ".join(paragraph))
    lines.append("")
    return "\n".join(lines)


def render_location_year(
    location: dict,
    kpi: dict,
    prev: dict | None,
    all_kpis: dict[int, dict],
    generated_at: str,
) -> str:
    year = kpi["year"]
    lines = [
        f"# parkrun {location['name']} — rok {year}",
        "",
        f"Zakres: {kpi['first_date']} – {kpi['last_date']}, "
        f"edycje #{kpi['first_edition']}–#{kpi['last_edition']}.",
        f"Źródło: `app.db`. Wygenerowano: {generated_at}.",
        f"Raport krajowy: [Polska {year}](../../polska/{year}.md).",
        "",
        "## 1. Statystyki ogólne",
        "",
        "| Metryka | Wartość |",
        "|---|---|",
        f"| Edycje | {kpi['editions_count']} |",
        f"| Ukończone biegi | {fmt_int(kpi['starts'])} |",
        f"| Średnia na edycję | {fmt_num(kpi['avg'])} |",
        f"| Mediana na edycję | {fmt_num(kpi['median'])} |",
        f"| Najmniej / najwięcej na edycji | {kpi['min_p']} / {kpi['max_p']} |",
        f"| Dyżury wolontariackie | {fmt_int(kpi['volunteers'])} |",
        f"| Średnio wolontariuszy na edycję | {fmt_num(kpi['vol_avg'])} |",
    ]
    if kpi["best_m"]:
        lines.append(
            f"| Najszybszy zwycięzca M | {kpi['best_m']['time']} — {kpi['best_m']['name']} ({kpi['best_m']['date']}) |"
        )
    if kpi["best_f"]:
        lines.append(
            f"| Najszybsza zwyciężczyni K | {kpi['best_f']['time']} — {kpi['best_f']['name']} ({kpi['best_f']['date']}) |"
        )
    lines += ["", "## 2. Porównanie z poprzednim rokiem", ""]
    if prev is None:
        lines.append("To pierwszy rok tej lokalizacji w danych, więc nie ma porównania rok do roku.")
        lines.append(f"Pierwsza edycja: {location['first_date']}.")
    else:
        lines.extend(
            comparison_table(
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
            )
        )
        lines.append("")
        start_delta = yoy(kpi["starts"], prev["starts"])
        avg_delta = yoy(kpi["avg"], prev["avg"])
        lines.append(
            f"Suma ukończonych biegów: **{trend_word(start_delta)}** ({fmt_pct(start_delta)}). "
            f"Średnia na edycję: **{trend_word(avg_delta)}** ({fmt_pct(avg_delta)})."
        )
        note = covid_note(year, prev["year"])
        if note:
            lines.append(note)
        if prev["editions_count"] != kpi["editions_count"]:
            lines.append(
                "Liczba edycji różni się od poprzedniego roku, dlatego suma i średnia mogą iść "
                "w inną stronę. Do oceny formy sezonu ważniejsza jest średnia i mediana."
            )
    lines += ["", "## 3. Miejsce roku w historii lokalizacji", ""]
    lines.append(f"- Ukończone biegi: **{rank_by(all_kpis, year, 'starts')}.** miejsce.")
    lines.append(f"- Średnia na edycję: **{rank_by(all_kpis, year, 'avg')}.** miejsce.")
    if max(all_kpis.values(), key=lambda item: item["starts"])["year"] == year:
        lines.append("- To rekordowy rok tej lokalizacji pod względem sumy ukończonych biegów.")
    lines += ["", "## 4. Jubileusze i kamienie milowe", ""]
    anni = kpi["anniversary"]
    if anni:
        if anni["kind"] == "start":
            first = anni["first"]
            lines.append(
                f"- **Start lokalizacji.** Edycja #{first['edition_number']} ({first['event_date']}), "
                f"{fmt_count(first['finishers_count'], 'osoba', 'osoby', 'osób')}."
            )
        else:
            lines.append(f"- **{anni['years']}. urodziny** przypadają {anni['target']}.")
            if anni.get("pause"):
                lines.append("- W okolicy urodzin nie było edycji.")
            else:
                if anni.get("before"):
                    before = anni["before"]
                    lines.append(
                        f"- Edycja w tygodniu urodzin: #{before['edition_number']} "
                        f"({before['event_date']}), "
                        f"{fmt_count(before['finishers_count'], 'osoba', 'osoby', 'osób')}."
                    )
                if anni.get("after"):
                    after = anni["after"]
                    lines.append(
                        f"- Pierwsza edycja po urodzinach: #{after['edition_number']} "
                        f"({after['event_date']}), "
                        f"{fmt_count(after['finishers_count'], 'osoba', 'osoby', 'osób')}."
                    )
            if anni["years"] in {5, 10, 15}:
                lines.append(f"- To rok jubileuszowy: parkrun {location['name']} kończy {anni['years']} lat.")
    if kpi["milestones"]:
        for row in kpi["milestones"]:
            lines.append(
                f"- Edycja jubileuszowa **#{row['edition_number']}** ({row['event_date']}): "
                f"{fmt_count(row['finishers_count'], 'osoba', 'osoby', 'osób')}."
            )
    else:
        lines.append("- W tym roku nie było okrągłej edycji z listy 50/100/150/…")
    lines += ["", "## 5. Edycje", ""]
    if kpi["best_month"]:
        bm = kpi["best_month"]
        lines.append(
            f"- Najmocniejszy miesiąc: **{bm['label']}** — {fmt_int(bm['starts'])} ukończonych biegów, "
            f"średnio {fmt_num(bm['avg'])} na edycję "
            f"({fmt_count(bm['editions'], 'edycja', 'edycje', 'edycji')})."
        )
    if kpi["max_ed"]:
        lines.append(
            f"- Najwyższa frekwencja: **{fmt_count(kpi['max_ed']['finishers_count'], 'osoba', 'osoby', 'osób')}** "
            f"(#{kpi['max_ed']['edition_number']}, {kpi['max_ed']['event_date']})."
        )
    if kpi["min_ed"]:
        lines.append(
            f"- Najniższa frekwencja: **{fmt_count(kpi['min_ed']['finishers_count'], 'osoba', 'osoby', 'osób')}** "
            f"(#{kpi['min_ed']['edition_number']}, {kpi['min_ed']['event_date']})."
        )
    if kpi["max_vol"]:
        lines.append(
            f"- Najwięcej wolontariuszy na edycji: **{kpi['max_vol']['volunteers_count']}** "
            f"(#{kpi['max_vol']['edition_number']}, {kpi['max_vol']['event_date']})."
        )
    if kpi["special"]:
        bits = [
            f"#{row['edition_number']} {row['event_date']} "
            f"({fmt_count(row['finishers_count'], 'osoba', 'osoby', 'osób')})"
            for row in kpi["special"]
        ]
        lines.append("- Edycje świąteczne albo poza sobotą: " + "; ".join(bits) + ".")
    lines.append("")
    lines.append("| Edycja | Data | Osoby | Wolontariusze | 1. M | Czas M | 1. K | Czas K |")
    lines.append("|---|---|---|---|---|---|---|---|")
    for row in kpi["editions"]:
        lines.append(
            f"| #{row['edition_number']} | {row['event_date']} | {row['finishers_count']} | "
            f"{row['volunteers_count']} | {row['first_male_name'] or '—'} | {row['first_male_time'] or '—'} | "
            f"{row['first_female_name'] or '—'} | {row['first_female_time'] or '—'} |"
        )
    lines += ["", "## 6. Zwycięzcy edycji", ""]
    lines.append(
        f"- Najwięcej zwycięstw M: **{join_names(kpi['male_winners'])}** ({kpi['male_wins']})."
    )
    lines.append(
        f"- Najwięcej zwycięstw K: **{join_names(kpi['female_winners'])}** ({kpi['female_wins']})."
    )
    lines += ["", "## 7. Raport tekstowy", ""]
    paragraph = [
        f"W {year} roku parkrun {location['name']} zorganizował "
        f"{fmt_count(kpi['editions_count'], 'edycję', 'edycje', 'edycji')} "
        f"i {fmt_count(kpi['starts'], 'ukończony bieg', 'ukończone biegi', 'ukończonych biegów')}."
    ]
    if prev:
        start_delta = yoy(kpi["starts"], prev["starts"])
        avg_delta = yoy(kpi["avg"], prev["avg"])
        paragraph.append(
            f"Względem {prev['year']} suma biegów to {trend_word(start_delta)} {fmt_pct(start_delta)}, "
            f"a średnia na edycję to {trend_word(avg_delta)} {fmt_pct(avg_delta)}."
        )
    paragraph.append(
        f"Na typowej edycji było {fmt_num(kpi['median'])} osób, a średnio {fmt_num(kpi['avg'])}."
    )
    if kpi["max_ed"]:
        paragraph.append(
            f"Rekord roku padł {kpi['max_ed']['event_date']} przy "
            f"{fmt_count(kpi['max_ed']['finishers_count'], 'osobie', 'osobach', 'osobach')}."
        )
    if anni and anni["kind"] != "start":
        paragraph.append(f"Rok obejmuje {anni['years']}. urodziny lokalizacji ({anni['target']}).")
        if anni.get("pause"):
            paragraph.append("W dniu urodzin parkrun był w przerwie.")
        elif anni.get("before"):
            paragraph.append(
                f"W tygodniu urodzin odbyła się edycja #{anni['before']['edition_number']} "
                f"z {fmt_count(anni['before']['finishers_count'], 'osobą', 'osobami', 'osobami')}."
            )
    if kpi["milestones"]:
        nums = ", ".join(f"#{row['edition_number']}" for row in kpi["milestones"])
        paragraph.append(f"Odbyły się edycje jubileuszowe: {nums}.")
    paragraph.append(f"Wolontariusze obsadzili {fmt_int(kpi['volunteers'])} dyżurów.")
    lines.append(" ".join(paragraph))
    lines.append("")
    return "\n".join(lines)


def render_poland_index(all_kpis: dict[int, dict], generated_at: str, last_date: str) -> str:
    years = sorted(all_kpis)
    lines = [
        "# Podsumowania roczne — parkrun Polska",
        "",
        f"Lata {years[0]}–{years[-1]}. Ostatnia edycja w danych: {last_date}.",
        f"Źródło: `app.db`. Wygenerowano: {generated_at}.",
        "",
        "| Rok | Raport | Edycje | Lokalizacje | Ukończone biegi | Śr./edycję | r/r biegi | r/r średnia |",
        "|---|---|---|---|---|---|---|---|",
    ]
    prev = None
    for year in years:
        kpi = all_kpis[year]
        start_delta = yoy(kpi["starts"], prev["starts"]) if prev else None
        avg_delta = yoy(kpi["avg"], prev["avg"]) if prev else None
        lines.append(
            f"| {year} | [{year}.md]({year}.md) | {fmt_int(kpi['editions_count'])} | {kpi['locations']} | "
            f"{fmt_int(kpi['starts'])} | {fmt_num(kpi['avg'])} | {fmt_pct(start_delta)} | {fmt_pct(avg_delta)} |"
        )
        prev = kpi
    lines.append("")
    return "\n".join(lines)


def render_location_index(location: dict, all_kpis: dict[int, dict], generated_at: str) -> str:
    years = sorted(all_kpis)
    lines = [
        f"# Podsumowania roczne — parkrun {location['name']}",
        "",
        f"Lata {years[0]}–{years[-1]}. Pierwsza edycja: {location['first_date']}.",
        f"Źródło: `app.db`. Wygenerowano: {generated_at}.",
        "",
        "| Rok | Raport | Edycje | Ukończone biegi | Śr./edycję | r/r biegi | r/r średnia |",
        "|---|---|---|---|---|---|---|",
    ]
    prev = None
    for year in years:
        kpi = all_kpis[year]
        start_delta = yoy(kpi["starts"], prev["starts"]) if prev else None
        avg_delta = yoy(kpi["avg"], prev["avg"]) if prev else None
        lines.append(
            f"| {year} | [{year}.md]({year}.md) | {kpi['editions_count']} | {fmt_int(kpi['starts'])} | "
            f"{fmt_num(kpi['avg'])} | {fmt_pct(start_delta)} | {fmt_pct(avg_delta)} |"
        )
        prev = kpi
    lines.append("")
    return "\n".join(lines)


def render_locations_catalog(locations: list[dict], generated_at: str) -> str:
    lines = [
        "# Lokalizacje parkrun w Polsce",
        "",
        f"Liczba lokalizacji z edycjami: {len(locations)}.",
        f"Źródło: `app.db`. Wygenerowano: {generated_at}.",
        "",
        "| Lokalizacja | Raporty | Pierwsza edycja | Ostatnia edycja | Edycje |",
        "|---|---|---|---|---|",
    ]
    for location in locations:
        lines.append(
            f"| {location['name']} | [{location['slug']}/index.md]({location['slug']}/index.md) | "
            f"{location['first_date']} | {location['last_date']} | {location['editions']} |"
        )
    lines.append("")
    return "\n".join(lines)


def render_root_index(generated_at: str, last_date: str, location_count: int) -> str:
    return "\n".join(
        [
            "# parkrun_years",
            "",
            "Roczne podsumowania parkrun w Polsce na podstawie `app.db`.",
            "",
            f"- Polska ogólnie: [polska/index.md](polska/index.md)",
            f"- Pojedyncze lokalizacje ({location_count}): [lokalizacje/index.md](lokalizacje/index.md)",
            f"- Katalog statystyk: [STATYSTYKI_MOZLIWE.md](STATYSTYKI_MOZLIWE.md)",
            "",
            f"Ostatnia edycja w danych: {last_date}. Wygenerowano: {generated_at}.",
            "",
        ]
    )


def write_text(path: Path, text: str) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(text, encoding="utf-8")


def main() -> None:
    if not DB_PATH.is_file():
        raise FileNotFoundError(f"Brak bazy: {DB_PATH}")
    generated_at = date.today().isoformat()
    con = connect()
    cur = con.cursor()
    locations = load_locations(cur)
    all_editions = load_editions(cur)
    first_dates = {location["id"]: location["first_date"] for location in locations}
    years = years_of(all_editions)
    poland_kpis = {year: poland_year_kpis(all_editions, year, first_dates) for year in years}

    polska_dir = ROOT / "polska"
    for year in years:
        write_text(
            polska_dir / f"{year}.md",
            render_poland_year(poland_kpis[year], poland_kpis.get(year - 1), poland_kpis, generated_at),
        )
    write_text(
        polska_dir / "index.md",
        render_poland_index(poland_kpis, generated_at, poland_kpis[years[-1]]["last_date"]),
    )

    editions_by_location: dict[int, list[dict]] = defaultdict(list)
    for row in all_editions:
        editions_by_location[row["location_id"]].append(row)

    lokalizacje_dir = ROOT / "lokalizacje"
    for location in locations:
        loc_editions = editions_by_location[location["id"]]
        loc_years = years_of(loc_editions)
        loc_kpis = {
            year: location_year_kpis(loc_editions, year, location["first_date"])
            for year in loc_years
        }
        loc_dir = lokalizacje_dir / location["slug"]
        for year in loc_years:
            write_text(
                loc_dir / f"{year}.md",
                render_location_year(
                    location,
                    loc_kpis[year],
                    loc_kpis.get(year - 1),
                    loc_kpis,
                    generated_at,
                ),
            )
        write_text(loc_dir / "index.md", render_location_index(location, loc_kpis, generated_at))

    write_text(lokalizacje_dir / "index.md", render_locations_catalog(locations, generated_at))
    write_text(
        ROOT / "index.md",
        render_root_index(generated_at, all_editions[-1]["event_date"], len(locations)),
    )
    con.close()
    print(f"Zapisano raporty Polski {years[0]}-{years[-1]} i {len(locations)} lokalizacji")


if __name__ == "__main__":
    main()
