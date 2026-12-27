"""Shared freshness checks for civic briefs and time-sensitive news."""

from __future__ import annotations

import datetime as dt
import re
from zoneinfo import ZoneInfo

TZ = ZoneInfo("America/Toronto")
UTC = dt.timezone.utc
LOCAL_WINDOW = dt.timedelta(hours=36)
BREAKING_WINDOW = dt.timedelta(hours=3)


def instant(value, *, date_ok=False) -> dt.datetime | None:
    """Compare in UTC, including across Toronto clock changes."""
    raw = str(value or "").strip()
    if not date_ok and not re.search(r"[T ]\d\d:\d\d", raw):
        return None
    try:
        parsed = dt.datetime.fromisoformat(raw.replace("Z", "+00:00"))
        if parsed.tzinfo is None:
            parsed = parsed.replace(tzinfo=TZ)
        return parsed.astimezone(UTC)
    except (ValueError, OverflowError):
        return None


def expired(item: dict, now: dt.datetime) -> bool:
    if any(str(item.get(key)).lower() in {"expired", "cancelled", "canceled", "withdrawn"}
           for key in ("status", "lifecycleStatus", "eventStatus", "incidentStatus")):
        return True
    if item.get("expiresAt"):
        until = instant(item["expiresAt"], date_ok=True)
        return not until or until <= now.astimezone(UTC)
    return False


def valid_headline(value) -> bool:
    words = re.findall(r"\w+", str(value or "").casefold())
    # Catch templated navigation text, including repeated multiword labels.
    for size in range(1, min(6, len(words) // 3) + 1):
        if any(words[i:i+size] * 3 == words[i:i+size*3] for i in range(len(words)-size*3+1)):
            return False
    return bool(words)


def current_scan(record: dict, monitor: dict, now: dt.datetime) -> bool:
    """A cached scan can't be promoted by regenerating the queue today."""
    checked = instant(monitor.get("checkedAt"))
    return bool(
        checked and checked == instant(record.get("sourcesCheckedAt"))
        and checked <= now.astimezone(UTC)
        and checked.astimezone(TZ).date() == now.astimezone(TZ).date()
    )


def fresh_brief(item: dict, now: dt.datetime) -> bool:
    # Require actual source metadata. The display date alone was historically
    # filled in from the crawl date for undated notices.
    urgent = item.get("radarClass") == "Breaking"
    stamp = instant(item.get("published") or item.get("sourcePublishedAt"), date_ok=not urgent)
    return bool(
        stamp and not expired(item, now)
        and dt.timedelta() <= now.astimezone(UTC) - stamp <= (BREAKING_WINDOW if urgent else LOCAL_WINDOW)
        and valid_headline(item.get("headline") or item.get("title"))
    )


def breaking_current(item: dict, now: dt.datetime) -> bool:
    """Context, discovery and crawler refreshes never restart the urgent window."""
    source = (
        item.get("lastMeaningfulUpdate") or item.get("meaningfulUpdatedAt")
        or item.get("updatedAt") or item.get("publishedAt") or item.get("datePublished")
    )
    stamp = instant(source)
    return bool(
        stamp and not expired(item, now)
        and dt.timedelta() <= now.astimezone(UTC) - stamp <= BREAKING_WINDOW
    )
