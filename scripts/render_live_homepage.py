#!/usr/bin/env python3
"""Render the homepage using live editorial rules without mutating base ranking code."""
from __future__ import annotations

import datetime as dt
import re

import render_homepage as base
from story_lifecycle import is_resolved

FRESH_LOCAL_MAX_AGE = dt.timedelta(hours=36)
UTILITY_CATEGORIES = {"traffic", "transit", "weather", "roads"}
GENERIC_IMAGES = {"/assets/editorial/home-share.webp", "assets/editorial/home-share.webp"}
BASE_TIMESTAMP = base.timestamp


def display_headline(value) -> str:
    """Homepage article cards do not end in a full stop; ? and ! remain intact."""
    return re.sub(r"\.+$", "", str(value or "").strip())


def display_item(item: dict) -> dict:
    row = dict(item)
    if row.get("headline"):
        row["headline"] = display_headline(row.get("headline"))
    if row.get("shortHeadline"):
        row["shortHeadline"] = display_headline(row.get("shortHeadline"))
    return row


def item_timestamp(item: dict) -> dt.datetime | None:
    """A why-now placement can have a context time without pretending the story was republished."""
    context = base.parse_time(item.get("contextTimestamp"))
    if context:
        return context
    if is_resolved(item):
        published = base.parse_time(item.get("publishedAt") or item.get("datePublished"))
        if published:
            return published
    return BASE_TIMESTAMP(item)


def editorial_family(item: dict) -> str:
    value = " ".join(
        str(item.get(key) or "").strip().lower()
        for key in ("editorialFamily", "kind", "label", "category", "topic")
    )
    if re.search(r"home rules|permit|parking|bylaw|service", value):
        return "service"
    if re.search(r"public safety|police|crime|shooting|fire", value):
        return "public-safety"
    if re.search(r"traffic|transport|road|qew|collision", value):
        return "traffic"
    if re.search(r"history|mystery|heritage", value):
        return "history"
    if re.search(r"development|construction|housing", value):
        return "development"
    if re.search(r"food|restaurant|drink", value):
        return "food"
    if "sport" in value:
        return "sports"
    if re.search(r"event|festival", value):
        return "events"
    if re.search(r"school|education", value):
        return "schools"
    if re.search(r"election|council|politic", value):
        return "civic"
    return str(item.get("topic") or item.get("category") or item.get("label") or item.get("id") or "other").lower()


def pick_diverse(items: list[dict], limit: int) -> list[dict]:
    picked: list[dict] = []
    families: set[str] = set()
    for item in items:
        family = editorial_family(item)
        if family in families:
            continue
        picked.append(display_item(item))
        families.add(family)
        if len(picked) >= limit:
            break
    return picked


def has_meaningful_update(item: dict) -> bool:
    published = base.parse_time(item.get("publishedAt") or item.get("datePublished"))
    updated = base.parse_time(item.get("lastMeaningfulUpdate") or item.get("meaningfulUpdatedAt"))
    return bool(published and updated and updated > published + dt.timedelta(minutes=5))


def has_why_now(item: dict) -> bool:
    if item.get("localUpdateEligible") is False:
        return False
    if item.get("anniversaryMatch"):
        return True
    if item.get("localUpdateReason") or item.get("contextSignal") or item.get("relatedCurrentEvent"):
        return True
    if has_meaningful_update(item):
        return True
    source = str(item.get("sourceName") or "").strip().lower()
    if source == "burlington news":
        return False
    return bool(source)


def local_rank(item: dict) -> float:
    base_score = float(item.get("localUpdateScore") or 0)
    if item.get("anniversaryMatch"):
        return base_score + 4.0
    if item.get("localUpdateReason") or item.get("contextSignal") or item.get("relatedCurrentEvent"):
        return base_score + 3.5
    if has_meaningful_update(item):
        return base_score + 2.5
    return base_score + 1.0


def is_editorial_story(item: dict) -> bool:
    category = str(item.get("category") or item.get("topic") or item.get("label") or "").strip().lower()
    image = base.image_url(item)
    return bool(
        item.get("headline")
        and base.public_url(item)
        and image
        and category not in UTILITY_CATEGORIES
        and image not in GENERIC_IMAGES
    )


def selected_breaking_visible(live: dict, archive: dict, now: dt.datetime) -> list[dict]:
    current = [
        row for row in (live.get("lifecycleUpdates") or []) + (live.get("items") or [])
        if isinstance(row, dict)
        and row.get("headline")
        and base.public_url(row)
    ]
    current = base.unique(current)

    if live.get("mode") == "breaking":
        breaking = [
            item for item in current
            if not is_resolved(item)
            and base.breaking_current(item, now)
        ]
        breaking.sort(
            key=lambda row: base.timestamp(row) or dt.datetime.min.replace(tzinfo=base.TZ),
            reverse=True,
        )
        if breaking:
            return pick_diverse(breaking, 2)

    # Match the client-side freshness cutoff even when publishing is paused.
    archive_rows = [
        row for row in (archive.get("items") or [])
        if isinstance(row, dict)
        and row.get("headline")
        and base.public_url(row)
        and base.clean(row.get("status")).lower() != "expired"
    ]
    local = base.unique(current + archive_rows)
    local.sort(
        key=lambda row: base.timestamp(row) or dt.datetime.min.replace(tzinfo=base.TZ),
        reverse=True,
    )
    fresh = [row for row in local if row.get("localUpdateEligible") is not False and base.age(row, now) <= FRESH_LOCAL_MAX_AGE]
    return fresh[:1]


def editorial_hero(home: dict, live: dict, archive: dict, now: dt.datetime):
    if live.get("mode") == "breaking":
        for item in live.get("items") or []:
            if (
                is_editorial_story(item)
                and not is_resolved(item)
                and base.breaking_current(item, now)
            ):
                return display_item(item)

    for item in home.get("feature") or []:
        if is_editorial_story(item):
            return display_item(item)
    for item in home.get("latest") or []:
        if is_editorial_story(item):
            return display_item(item)
    return None


def diverse_newest_items(home: dict, archive: dict, hero: dict | None, now: dt.datetime) -> list[dict]:
    # Top picks may rotate for variety. Latest follows publication order.
    queue = [*home.get("latest", []), *home.get("feature", []),
             *home.get("rail", []), *archive.get("items", [])]
    blocked = {base.public_url(row) for row in queue if row.get("archiveHidden") or
               ("gates" in row and any((row.get("gates") or {}).get(key) != "passed"
                for key in ("evidence", "burlington", "imageRights", "duplicate")))}
    seen = {base.public_url(hero or {})}
    rows = []
    for item in queue:
        stamp = base.publication_time(item)
        path = base.public_url(item)
        active = base.parse_time(item.get("activeFrom"))
        if (not stamp or not path or not item.get("headline") or path in blocked or
            (active and active.date() > now.date()) or base.expired(item, now) or
            str(item.get("status", "")).lower() in ("expired","draft","withdrawn") or
            re.search(r"short\s*story|fiction", str([item.get(k) for k in ("kind","type","label")]), re.I)):
            continue
        if dt.timedelta(0) <= now - stamp <= base.NEWEST_MAX_AGE:
            rows.append((stamp, path, item))
    latest = []
    for _, path, item in sorted(rows, key=lambda row: row[0], reverse=True):
        if path not in seen:
            latest.append(display_item(item))
            seen.add(path)
    return latest[:3]


def main() -> int:
    base.timestamp = item_timestamp
    base.LOCAL_UPDATE_MAX_AGE = FRESH_LOCAL_MAX_AGE
    base.breaking_visible = selected_breaking_visible
    base.choose_hero = editorial_hero
    base.newest_items = diverse_newest_items
    return base.main()


if __name__ == "__main__":
    raise SystemExit(main())
