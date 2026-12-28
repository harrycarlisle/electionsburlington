#!/usr/bin/env python3
"""Maintain the Burlington calendar from public organizer schedules. All wall times are Toronto.

Run every six hours. --offline archives ended sessions without a network request.
A failed fetch never masquerades as an empty calendar. Missing sessions are flagged,
not silently cancelled. Explicit cancellations leave the public list immediately.
"""
import argparse
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, date, timedelta
import html
from html.parser import HTMLParser
import json
from pathlib import Path
import re
from urllib.parse import urlencode, urlsplit
from urllib.request import Request, urlopen
from zoneinfo import ZoneInfo

DATA = Path(__file__).resolve().parents[1] / "data"
TZ = ZoneInfo("America/Toronto")
CITY = "https://www.burlington.ca/news-and-notices/posts/upcoming-festivals-and-events/"
SKATE = CITY + "free-holiday-skating/"
LIGHTS = CITY + "burlington-festival-of-lights/"
WINTER = "https://www.rbg.ca/events-experiences/featured-experiences/winter-wonders/"
BPL = "https://attend.bpl.on.ca"
BIA = "https://burlingtondowntown.ca"
SEASON_END = {"lights": date(2027,1,4), "winter": date(2027,1,3), "skating": date(2027,1,2)}


def fetch(url):
    req = Request(url, headers={"User-Agent":"BurlingtonNewsCalendar/1.0 (+https://burlingtonnews.ca/)"})
    with urlopen(req, timeout=20) as r:
        if r.status != 200 or urlsplit(r.url).hostname != urlsplit(url).hostname:
            raise ValueError("Unexpected response or redirect")
        buf = r.read(4_000_001)
        if len(buf) > 4_000_000:
            raise ValueError("Response exceeds feed limit")
        return buf.decode("utf-8")


def clean(s):
    return " ".join(re.sub(r"<[^>]*>", " ", html.unescape(str(s or ""))).split())


class Main(HTMLParser):
    def __init__(self, body):
        super().__init__()
        self.inside, self.parts = False, []
        self.feed(body)

    def handle_starttag(self, tag, attrs):
        if tag == "main":
            self.inside = True

    def handle_endtag(self, tag):
        if tag == "main":
            self.inside = False

    def handle_data(self, text):
        if self.inside and clean(text):
            self.parts.append(clean(text))


def local(value):
    stamp = datetime.fromisoformat(value)
    if stamp.tzinfo:
        return stamp.astimezone(TZ)
    first = stamp.replace(tzinfo=TZ)
    if first.utcoffset() != first.replace(fold=1).utcoffset():
        raise ValueError("Ambiguous wall time")
    return first


def clock(t):
    if t.hour == 0 and not t.minute:
        return "midnight"
    if t.hour == 12 and not t.minute:
        return "noon"
    return str(t.hour % 12 or 12) + (t.strftime(":%M") if t.minute else "") + (" a.m." if t.hour < 12 else " p.m.")


def entry(uid, title, category, start, end, venue, address, source, who, summary, details, **extra):
    if end <= start or not all([title, venue, address, summary, details]):
        raise ValueError("Unverified duration or required event field missing")
    label = f"{start:%a, %b} {start.day} · {clock(start)} to {clock(end)}"
    return dict(id=uid, title=title, category=category, start=start.isoformat(), end=end.isoformat(),
                dateLabel=label, venue=venue, location=f"{venue}, {address}, Burlington", scope="Burlington",
                city="Burlington", source=source, sourceName=who, summary=summary, details=details, **extra)


# First-party public session IDs are stable even for recurring programs at different branches.
# Use our own notes for repeat programs. Do not copy the long HTML description or staff data.
LIB_NOTES = {
    "Noon Year's Eve Party": "Families can play games, dance and count down to noon. Space is limited.",
    "Tales for Toddlers": "A story and song session for one- to three-year-olds and their caregivers.",
    "Family Storytime": "Children and caregivers join the branch for stories and songs.",
    "Baby Rhyme Time Stay & Play": "Caregivers and babies up to a year old can stay and play after the stories.",
    "PJ Storytime": "An evening story session before bedtime.",
    "Family STEAM Time": "Families build and test their own designs with loose parts.",
    "STEAM Time": "A hands-on science and design session for ages six to nine.",
    "Music & Rhythm Storytime": "Stories and music for ages one to five with a caregiver.",
    "Mini Tinker Time": "Children aged one to five explore hands-on activities with a caregiver.",
    "Chess & Games Meetup": "Find a chess or board game opponent at the library.",
    "Knit 'n' Natter": "Bring your knitting or another fibre project and meet other makers.",
    "Paws for Stories": "Readers aged six to 12 practise with a St. John Ambulance therapy dog.",
    "Holiday Paint by Sticker for Kids": "Children aged nine to 12 use stickers to make a picture.",
    "Current Events Meetup": "Meet neighbours for a conversation about the news.",
    "Family Coding Foundations": "Children aged six to nine try coding with a caregiver.",
    "Mini Playdate": "Young children and caregivers play together at the library.",
    "Mini Movement": "A movement session for young children.",
    "Doodle Drawing Meetup": "Spend some time sketching with other people from the neighbourhood.",
    "Sit To Be Fit": "Join other adults at the library for group exercise.",
    "I'm an Author": "A six-week writing series for ages nine to 13.",
    "Queer Peers with pflag Halton": "A youth-led peer group for ages 12 to 18.",
    "Canadian Citizenship Test: Get Ready": "A session on what to expect from the citizenship test.",
    "Heartfulness Cleansing & Meditation": "A guided session focused on meditation and relaxation.",
    "Kids & Me Drop-in": "Parents can bring their children up to age six.",
    "Just Breathe Drop-in": "A chance to practise mindfulness at the library.",
    "Mother Goose & Baby Play and Chat": "A play session for caregivers and babies up to 12 months.",
    "How a Composer Creates": "Hear from Hamilton Philharmonic composer-in-residence Abigail Richardson-Schulte.",
    "Tech Explorers": "Children aged six to nine try out new technology.",
    "Nintendo Switch Hangout": "A video game session for ages nine to 12.",
    "Make a New Year's Vision Board": "Make a visual plan for the year ahead. Check the age group for this session.",
    "Master Your Inbox & Data Protection": "Chris Bint discusses managing email and protecting personal information.",
    "Tech Cafe": "Bring a technology question for one-on-one help.",
    "Intro to eResources": "Find the digital resources available with a library card.",
    "Just Walk": "A short health talk leads into a group walk.",
    "Stress Relief for the Body": "A workshop on breathing exercises and relaxing tense muscles.",
    "Embroidery Machine 101": "Learn to stitch a design with the library’s embroidery machine.",
    "Intro to eBooks": "Learn to borrow digital books in Libby.",
    "MS Word l": "An introduction to creating and editing documents.",
    "MS Word ll": "Practise shortcuts for editing documents in Word.",
    "The TiBert et Douzie Show": "A live performance mixing juggling, fiddle tunes and stories.",
    "Sewing Machine Basics": "An introduction to machine sewing for adults.",
    "Dating After Loss": "A conversation about relationships after bereavement.",
    "3D Design with Tinkercad": "Learn to model objects in three dimensions.",
    "Memory, Forgetfulness & Aging": "A discussion of how memory changes with age.",
    "Embroidery Design": "Learn to draw an original pattern in embroidery software.",
    "Live with Less. Live with Intention": "A session on deciding which belongings to keep later in life.",
    "Gary Barwin on Death & Comedy": "Hear from the author of The Comedian’s Book of the Dead.",
    "Nina and the Missing Night Storytime": "Local author Natalia Paruzel-Gibson joins families with children aged three to seven.",
    "Emergency Preparedness Workshop": "Learn about planning for emergencies with the Canadian Red Cross.",
    "My Family in Clay": "Children aged six to 12 work with an adult to sculpt a family memory.",
    "Gratitude, Meditation & Clay Play": "A clay activity and meditation for children aged six to 12 with an adult.",
    "Healthy Joints & Herbal Wisdom": "A tea tasting accompanies a discussion of osteoarthritis.",
    "Chair Yoga": "A seated exercise session for adults.",
    "H.O.B. Maker Meet-Up": "Meet makers from Hamilton, Oakville and Burlington.",
}


def library(day, get, cancelled, issues):
    opts = json.dumps(dict(private=False, date=day.isoformat(), days=31), separators=(",", ":"))
    events = json.loads(get(BPL + "/eeventcaldata?" + urlencode(dict(event_type=0, req=opts))))
    places = json.loads(get("https://api.communico.co/v1/bpl/locations"))
    branches = {p["id"]:p for p in places if p.get("line1") and p.get("locality") == "Burlington"}
    if not isinstance(events, list) or not events or not branches:
        raise ValueError("Library calendar or branch list unavailable")
    for e in events:
        if not str(e["id"]).isdigit():
            raise ValueError("Invalid library ID")
        uid = "bpl-" + e["id"]
        if str(e["changed"]) == "1":
            cancelled.add(uid)
            continue
        if str(e["private_event"]) != "0" or e["event_type"] != "INPERSON" or e["location"] == "Virtual":
            continue
        if e["changed"] not in (None, "0", 0) or e.get("changed_venue") in ("1",1):
            issues.append((uid, "Library reports changed time or venue"))
            continue
        place = branches.get(e.get("location_id"))
        if not place or place["name"] != e["location"] or e.get("venue_type") not in (None, "internal"):
            issues.append((uid, "Non-branch venue needs confirmation"))
            continue
        title = clean(e["title"])
        start, end = local(e["raw_start_time"]), local(e["raw_end_time"])
        source = BPL + "/event/" + e["id"]
        if source != e["url"] or start.date() != end.date() or end <= start or not title:
            issues.append((uid, "Review event link or times"))
            continue
        tags = clean(e.get("tags"))
        age = {"Children School Years":"School-age children", "Children Early Years":"Young children",
               "Adult":"Adults", "Teen":"Teens"}.get(e.get("ages"), clean(e.get("ages")))
        room = clean(e.get("venues"))
        reg = str(e.get("allow_reg")) == "1" or str(e.get("third_party_reg")) == "1"
        booking = "Check registration and available places with the library." if reg else "Check drop-in details with the branch."
        # Current editor-written notes are tied to this programme season only.
        summary = LIB_NOTES.get(title) if start.date() < date(2027, 2, 1) else None
        if not summary and "Book Club" in title:
            summary = "Check the branch listing for the current title before the discussion."
        if title == "Afternoon at the Movies" and clean(e.get("description")).startswith("Featuring "):
            summary = "The branch is screening " + clean(e["description"])[10:].rstrip(".") + "."
        if not summary:
            summary = f"{tags or 'Library program'} at the {place['name']} branch."
        detail = " ".join(filter(None, [summary, (room + ".") if room else ""]))
        extra = dict(booking=booking, topic=tags, age=age, familyFriendly=age in ("School-age children", "Young children"))
        if (str(e.get("registration_cost")) == "0" and str(e.get("enable_billing")) == "0"
                and str(e.get("third_party_reg")) == "0" and not re.search(
                    r"\$\s*\d|admission fee|paid entry|charge of|materials fee", e.get("long_description") or "", re.I)):
            extra.update(isFree=True, price="Free")
        yield entry(uid, title, "Library", start, end, place["name"] + " Library", place["line1"],
                    source, "Burlington Public Library", summary, detail, **extra)


# The BIA sometimes omits the venue. Only add one when confirmed against BPAC's own calendar.
SHOWS = {
    62241: ("2026-12-29 14:30:00", "Sing along at a screening of The Greatest Showman."),
    62259: ("2027-01-22 19:30:00", "Elvira Kurt hosts a night of stand-up and improv in the Main Theatre."),
}


def downtown(day, get, cancelled, issues):
    query = urlencode(dict(start_date=day.isoformat(), end_date=(day+timedelta(days=31)).isoformat(), per_page=50))
    data = json.loads(get(BIA + "/wp-json/tribe/events/v1/events/?" + query))
    if not isinstance(data["events"], list) or data["total_pages"] > 1:
        raise ValueError("Incomplete downtown schedule")
    for e in data["events"]:
        uid = "bia-" + str(e["id"])
        title = clean(e["title"])
        if e["id"] == 60355:
            issues.append((uid, "Conflicting BIA and performing arts centre dates. Confirm before listing."))
            continue
        if re.search(r"\bcancell?ed\b", title, re.I) or e.get("event_status") in ("canceled", "cancelled"):
            cancelled.add(uid)
            continue
        if e["all_day"] or e["is_virtual"] or e["status"] != "publish" or e["hide_from_listings"]:
            continue
        if e["timezone"] != "America/Toronto" or not e["url"].startswith(BIA + "/events/"):
            issues.append((uid, "Unconfirmed timezone or source"))
            continue
        start, end = local(e["start_date"]), local(e["end_date"])
        if start.date() != end.date() or end <= start or re.search("postponed|rescheduled", title, re.I):
            issues.append((uid, "Check changed or multi-session dates"))
            continue
        venue = e.get("venue") or {}
        if e["id"] in SHOWS and SHOWS[e["id"]][0] == e["start_date"]:
            name, address = "Burlington Performing Arts Centre", "440 Locust Street"
            summary = SHOWS[e["id"]][1]
        elif venue.get("city") == "Burlington" and venue.get("address") and venue.get("venue"):
            name, address = clean(venue["venue"]), clean(venue["address"])
            summary = f"{title} at {name}."
        else:
            issues.append((uid, "Missing confirmed venue"))
            continue
        booking = "Confirm tickets and the running time with the organizer."
        extra = dict(booking=booking)
        if e.get("cost") and e.get("cost_details", {}).get("currency_code") == "CAD":
            extra["price"] = clean(e["cost"])
            if extra["price"].lower() in ("free", "$0", "$0.00"):
                extra["isFree"] = True
        yield entry(uid, title, "Downtown", start, end, name, address, e["url"], "Burlington Downtown",
                    summary, summary + " " + booking, **extra)


ARENAS = {
    "Aldershot Arena": ("Aldershot Arena", "494 Townsend Avenue"),
    "Skyway Arena": ("Skyway Community Centre", "129 Kenwood Avenue"),
    "Mountainside Arena": ("Mountainside Community Centre", "2205 Mount Forest Drive"),
    "Mainway Rink 2": ("Mainway Arena, Rink 2", "4015 Mainway"),
    **{f"Appleby Rink {i}": (f"Appleby Ice Centre, Rink {i}", "1201 Appleby Line") for i in range(1, 5)}
}


def organizer(url, get, *required):
    parts = Main(get(url)).parts
    text = " ".join(parts).replace("If the event is cancelled, you will receive a credit", "")
    if not all(s in text for s in required) or re.search(r"\bcancell?ed\b|\bpostponed\b", text, re.I):
        raise ValueError("Schedule change or cancellation needs review")
    return parts


def skating(day, get, cancelled, issues):
    parts = organizer(SKATE, get, "Tim Hortons Free Holiday Skating", "Drop-in only", "Dec. 28, 2026", "Jan. 2, 2027")
    current = None
    for i, line in enumerate(parts):
        if re.fullmatch(r"\w+day, (?:Dec|Jan)\. \d{1,2}, 20\d\d", line):
            current = datetime.strptime(line, "%A, %b. %d, %Y").replace(tzinfo=TZ)
            if current.strftime("%A") != line.split(",")[0]:
                raise ValueError("Day does not agree with date")
        if not current or line not in ARENAS:
            continue
        a, b = [s.strip().replace(".", "").replace("Noon", "12 pm") for s in re.split(r"[-–]", parts[i+1])]
        if not a.endswith(("am", "pm")):
            a += " " + b[-2:]
        def at(s):
            t = datetime.strptime(s, "%I:%M %p" if ":" in s else "%I %p")
            return current.replace(hour=t.hour, minute=t.minute)
        venue, address = ARENAS[line]
        summary = "Free public skating during the school break. Admission is first come, first served."
        uid = f"skate-{current:%Y%m%d}-" + line.replace(" ", "-").lower()
        yield entry(uid, "Free holiday skate at " + venue, "Skating", at(a), at(b), venue, address,
                    SKATE, "City of Burlington", summary, summary + " Check the City’s drop-in schedule for cancellations before heading out.",
                    price="Free", isFree=True, familyFriendly=True, series="burlington-free-holiday-skating-2026",
                    booking="No advance booking. Entry stops when the rink reaches capacity.", weight=8)


def lights(day, get, cancelled, issues):
    # Official City schedule. Use one entry per evening so daytime searches do not claim lights are on.
    organizer(LIGHTS, get, "Burlington Festival of Lights", "Nov. 27, 2026 to Jan. 3, 2027",
              "4 p.m. to Midnight daily", "Spencer Smith Park", "1400 Lakeshore Rd", "more than 60")
    start = local("2026-11-27T16:00:00")
    while start.date() <= date(2027,1,3):
        summary = "Walk past more than 60 light displays along the waterfront in Spencer Smith Park."
        yield entry("lights-" + str(start.date()), "Burlington Festival of Lights", "Festival",
                    start, start + timedelta(hours=8), "Spencer Smith Park", "1400 Lakeshore Road",
                    LIGHTS, "City of Burlington", summary, summary + " The lights come on at 4 p.m. and stay on until midnight.",
                    price="Free", isFree=True, familyFriendly=True, series="burlington-festival-of-lights-2026", weight=9)
        start += timedelta(days=1)


def winter(day, get, cancelled, issues):
    # The generic RBG recurrence omits exception dates. Only use the explicit operating dates.
    organizer(WINTER, get, "2026 Operational Dates", "December 27-30 (Sun-Wed)", "January 2 to 3 (Sat-Sun)",
              "5:30 to 10 p.m.", "Hendrie Park", "Adult $22", "Child (age 3 to 12) $18", "Parking is included",
              "680 Plains Road W", "Infant / Toddler (age 0-2) FREE", "+HST & $2 Service Fee")
    for d in ["2026-12-27", "2026-12-28", "2026-12-29", "2026-12-30", "2027-01-02", "2027-01-03"]:
        summary = "Follow the light installations through Hendrie Park, then head inside for the botanical train display."
        yield entry("winter-wonders-" + d, "Winter Wonders at RBG", "Outdoor lights", local(d+"T17:30"), local(d+"T22:00"),
                    "Hendrie Park", "680 Plains Road West", WINTER, "Royal Botanical Gardens",
                    summary, summary + " Enter through RBG Centre. Book a timed ticket before you go.",
                    price="Adults $22, children 3–12 $18, plus HST and a $2 service fee. Ages 0–2 free.",
                    booking="Timed tickets required in advance.", parking="Parking is included at RBG Centre.",
                    isFree=False, familyFriendly=True, series="winter-wonders-rbg-2026", weight=8)


BUDGET = "https://www.burlington.ca/council-and-city-administration/budget-and-finances/budget/proposed-budget/"
SEASON_END["budget"] = date(2027, 1, 14)

def budget(day, get, cancelled, issues):
    parts = organizer(BUDGET, get, "proposed 2027 budget", "Both meetings are hybrid")
    body = " ".join(parts).replace("–","-").replace("’","'")
    for n, label, venue, room, street in [
        (12,"Tuesday","Alton Community Centre",1,"3040 Tim Dobbie Dr."),
        (14,"Thursday","Burlington Seniors’ Centre",3,"2285 New St.")]:
        address = f"Community Room {room}, {street}"
        check = f"{label}, Jan. {n}, 7 - 8:30 p.m. at {venue}, {address}".replace("’","'")
        if check not in body:
            raise ValueError("Town hall time or venue changed")
        stamp = f"2027-01-{n}"
        yield entry("budget-"+stamp, "Burlington’s proposed 2027 budget town hall", "City Hall",
                    local(stamp+"T19:00"),local(stamp+"T20:30"),venue,address,BUDGET,"City of Burlington",
                    "Ask questions about the proposed 2027 budget in person or online.",
                    "Bring a question about spending or property taxes. For the online meeting, follow the City’s link to Get Involved Burlington.")

SOURCES = dict(budget=budget, bpl=library, downtown=downtown, skating=skating, lights=lights, winter=winter)


def pull(name, now, get):
    cancelled, issues, found = set(), [], {}
    try:
        for e in SOURCES[name](now.date(), get, cancelled, issues):
            if local(e["end"]) <= now:
                continue
            if e["id"] in found and found[e["id"]] != e:
                raise ValueError("Conflicting session details")
            found[e["id"]] = e
        if set(found) & cancelled:
            raise ValueError("Conflicting cancellation status")
        return found, cancelled, issues, None
    except Exception as exc:
        # Reject the whole source on structural errors. Never write a half-read response.
        return {}, set(), [], type(exc).__name__ + ": " + str(exc)[:140]


def same_session(e):
    return (e["source"].rstrip("/"), local(e["start"]), local(e["end"]))


def write(path, obj):
    tmp = path.with_suffix(".tmp")
    tmp.write_text(json.dumps(obj, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    tmp.replace(path)


def refresh(root, now, offline=False, get=fetch):
    live, archive, nearby, log = [root/s for s in (
        "explore-events.json", "explore-events-archive.json", "explore-events-nearby.json", "event-refresh.json")]
    # Fail before any write if the existing local stores are damaged.
    current, past, neighbors = [json.loads(p.read_text(encoding="utf-8")) for p in (live, archive, nearby)]
    stamp = now.replace(microsecond=0).isoformat()
    report = dict(updated=stamp, sources={}, review=[], expired=0, merged=0, added=0, cancelled=0)
    old = {e["id"]:e for e in past["events"]}
    active = {e["id"]:e for e in current["events"]}
    keys = {same_session(e):e for e in active.values()}
    still_nearby = []
    for item in neighbors["events"]:
        if local(item["end"]) > now:
            still_nearby.append(item)
            continue
        # The old nearby feed has a second ID for the same Hamilton salsa session.
        preferred = keys.get(same_session(item))
        if preferred and item["id"] != preferred["id"]:
            preferred["alternateIds"] = sorted({*preferred.get("alternateIds", []), item["id"]})
            report["merged"] += 1
        else:
            active.setdefault(item["id"], item)

    def retire(uid, reason):
        e = active.pop(uid)
        old[uid] = dict(e, archivedAt=stamp, archiveReason=reason)
        report[reason] += 1

    for uid in list(active):
        if local(active[uid]["end"]) <= now:
            retire(uid, "expired")
    if not offline:
        names = [n for n in SOURCES if n not in SEASON_END or now.date() <= SEASON_END[n]]
        with ThreadPoolExecutor(max_workers=3) as pool:
            results = list(pool.map(lambda n: pull(n, now, get), names))
        for name, (items, cancelled, issues, error) in zip(names, results):
            previously = {uid for uid,e in active.items() if e.get("feed") == name}
            health = dict(ok=not error, count=len(items), cancellationsSeen=len(cancelled))
            report["sources"][name] = health
            if error:
                health["error"] = error
                issues.append((name, error))
            for uid in previously & cancelled:
                retire(uid, "cancelled")
            for uid in previously - items.keys() - cancelled:
                active[uid]["status"] = "check-needed"
                if not error:
                    issues.append((uid, "Previously listed, now missing. Confirm before travel."))
            for uid, e in items.items():
                if uid in old and old[uid].get("archiveReason") == "cancelled":
                    issues.append((uid, "Cancelled event has reappeared. Confirm reinstatement."))
                    continue
                prior = active.get(uid)
                if prior and prior.get("feed") != name:
                    issues.append((uid, "Source ID collision"))
                    continue
                if prior and any(prior[k] != e[k] for k in ("start","end","location")):
                    issues.append((uid, "Organizer updated time or location"))
                if not prior:
                    report["added"] += 1
                old.pop(uid, None)
                active[uid] = dict(e, feed=name, verifiedAt=stamp)
            report["review"].extend(dict(source=name, id=uid, reason=reason) for uid, reason in issues)

    events = sorted(active.values(), key=lambda e:(local(e["start"]), -e.get("weight", 0), e["id"]))
    for e in events:
        if not all(e.get(k) for k in ("id", "title", "start", "end", "location", "source", "verifiedAt")):
            raise ValueError("Invalid listing: " + e.get("id","?"))
        if e.get("image") and not (root.parent / e["image"].lstrip("/")).is_file():
            report["review"].append(dict(id=e["id"], source="images", reason="Missing file. Using category art."))
            e.pop("image")
    if report["expired"] or report["cancelled"] or len(old) != len(past["events"]):
        past.update(updated=stamp, events=sorted(old.values(), key=lambda e:local(e["end"]), reverse=True))
        write(archive, past)
    if len(still_nearby) != len(neighbors["events"]):
        neighbors.update(updated=stamp, events=still_nearby)
        write(nearby, neighbors)
    if not offline or report["expired"]:
        current.update(updated=stamp, events=events, freshnessPolicy="Check schedules every six hours. Archive finished and cancelled sessions.")
        write(live, current)
    report["active"] = len(events)
    if not offline:
        write(log, report)
    return report


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--offline", action="store_true", help="Expire old sessions without querying organizers")
    args = parser.parse_args()
    result = refresh(DATA, datetime.now(TZ), args.offline)
    for key, health in result["sources"].items():
        print(key, health)
        if not health["ok"]:
            print(f"::warning::Review the {key} event feed. Previous listings retained with a warning.")
    print("Calendar:", {k:v for k,v in result.items() if k not in ("sources","review")})
    if result["review"]:
        print("::warning::Review exceptions in data/event-refresh.json")
