#!/usr/bin/env python3
"""Fetch a curated, public-use mood board of vintage live rock concert photos.

Queries the Wikimedia Commons Action API for colour photographs of rock
concerts and their crowds in the 1960s, 1970s and 1980s, keeps only images
whose licence is Public Domain / CC0, CC-BY or CC-BY-SA, scores each one for
colour (mean HSV saturation) and writes:

    data/moodboard.json     the curated set, read by the mood board
    data/moodboard.js       the same data as a <script>, so index.html also
                            works when opened straight from disk (file://)
    assets/thumbs/          a local copy of every curated thumbnail

Usage:
    python3 fetch_moodboard.py
    python3 fetch_moodboard.py --per-decade 12 --min-saturation 0.25

Requests are strictly sequential, spaced out, and identified by a descriptive
User-Agent, as the Wikimedia API etiquette and User-Agent policy ask:
https://www.mediawiki.org/wiki/API:Etiquette
https://foundation.wikimedia.org/wiki/Policy:Wikimedia_Foundation_User-Agent_Policy
"""

from __future__ import annotations

import argparse
import email.utils
import hashlib
import html
import io
import json
import math
import re
import sys
import time
from collections import Counter
from dataclasses import dataclass, field
from datetime import datetime, timezone
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import unquote, urlparse

import requests
from PIL import Image

API_URL = "https://commons.wikimedia.org/w/api.php"

# Replace the URL and e-mail with your own before running this regularly.
USER_AGENT = (
    "VintageRockMoodBoard/1.0 (https://example.com; contact@example.com) "
    f"python-requests/{requests.__version__}"
)

THUMB_WIDTH = 1200
MIN_WIDTH = 800
ALLOWED_MIME = {"image/jpeg", "image/png"}

API_DELAY_SECONDS = 1.0  # pause between any two requests
MAX_RETRIES = 6  # per HTTP request
MAX_API_WAITS = 5  # per API call, when the API itself says "busy, try later"
# After this many searches in a row are refused as "too busy", stop asking for
# the rest of the run; the category sweeps and the cache carry on without it.
SEARCH_FAILURES_BEFORE_SKIP = 2
BACKOFF_BASE_SECONDS = 2.0
BACKOFF_CAP_SECONDS = 120.0
# Replies that mean "not now", sent with HTTP 200: wait, then ask again.
RETRYABLE_API_ERRORS = {"maxlag", "ratelimited", "cirrussearch-too-busy-error"}

TARGET_MIN_PER_DECADE = 10
TARGET_MAX_PER_DECADE = 15
SEARCH_RESULTS_PER_QUERY = 50
PER_QUERY_CAP = 4  # first pass: no single query supplies more than this

# Mean HSV saturation on a 0-1 scale. Greyscale scans sit at 0.00-0.05,
# faded or lightly tinted prints around 0.10-0.20.
MIN_SATURATION = 0.22
# A sepia or duotone print is "saturated" but every pixel has the same hue.
# Above this hue concentration (0 = all hues, 1 = one hue) an image counts as
# toned monochrome, unless it is so saturated that it is plainly stage light.
MAX_HUE_CONCENTRATION = 0.97
STAGE_LIGHT_SATURATION = 0.50

BUCKET_PD = "Public Domain / CC0"
BUCKET_BY = "CC-BY"
BUCKET_BY_SA = "CC-BY-SA"

DECADE_YEARS = {
    "1960s": (1960, 1969),
    "1970s": (1970, 1979),
    "1980s": (1980, 1989),
}

# (search query, year the category itself implies, or None)
SEED_QUERIES: dict[str, list[tuple[str, int | None]]] = {
    "1960s": [
        # The Commons category is "Woodstock Music Festival"; a search for
        # incategory:"Woodstock Festival" matches nothing.
        ('incategory:"Woodstock Music Festival" crowd', 1969),
        ('incategory:"Woodstock Music Festival" stage', 1969),
        ('incategory:"Monterey Pop Festival"', 1967),
        ('incategory:"Isle of Wight Festival 1969"', 1969),
        ('incategory:"Altamont Free Concert"', 1969),
        ('incategory:"Music festivals in 1969" filetype:bitmap', 1969),
    ],
    "1970s": [
        ('incategory:"Isle of Wight Festival 1970"', 1970),
        ('incategory:"Knebworth Festival 1976"', 1976),
        ('incategory:"Glastonbury Festival" 1970s', None),
        ('incategory:"Concerts of the Rolling Stones" 1970s', None),
        ('incategory:"Concerts of Pink Floyd" 1970s', None),
        ('"1970s" rock concert crowd filetype:bitmap', None),
    ],
    "1980s": [
        ('incategory:"Live Aid 1985"', 1985),
        ('incategory:"US Festival"', None),
        ('incategory:"Concerts of Duran Duran" 1980s', None),
        ('incategory:"Monsters of Rock" 1980s', None),
        ('incategory:"Heavy metal concerts" 1980s', None),
        ('"1980s" rock concert audience filetype:bitmap', None),
    ],
}

# Plain-text searches, tried in order and only while a decade is still short
# of its target after the seed queries. They do not depend on a category
# existing under an exact name, and every result still has to pass the same
# licence, date and colour checks.
SUPPLEMENTARY_QUERIES: dict[str, list[str]] = {
    "1960s": [
        'incategory:"Woodstock Music Festival"',
        "Woodstock 1969 festival audience",
        '"1960s" rock concert crowd',
        "pop festival 1969 crowd",
        '"Summer of Love" 1967 concert',
        "rock festival 1968 audience",
        '"pop festival" 1969',
        '"rock festival" 1969',
        "hippies 1969 festival",
        "hippies 1967 concert",
        '"Human Be-In"',
        '"Hyde Park" concert 1969',
        '"pop festival" 1968',
        "rock band concert 1966",
    ],
    "1970s": [
        '"1970s" rock festival audience',
        "rock concert 1975 stage crowd",
        "pop festival 1970 crowd",
        "open air rock festival 1977",
        '"rock festival" 1970',
        '"pop festival" 1971',
        '"Summer Jam at Watkins Glen"',
        '"California Jam"',
        '"rock concert" 1973',
        '"Roskilde Festival" 1978',
        '"Reading Festival" 1975',
        "rock concert 1977 audience",
        '"rock festival" 1979',
    ],
    "1980s": [
        '"1980s" rock festival crowd',
        "rock concert 1985 stage crowd",
        "Live Aid 1985 Wembley",
        "US Festival 1983 concert",
        '"Live Aid" 1985',
        '"US Festival" 1982',
        '"Monsters of Rock" 1984',
        '"Rock in Rio" 1985',
        '"rock concert" 1983',
        '"rock festival" 1986',
        '"Roskilde Festival" 1987',
        "rock concert 1988 audience",
    ],
}
# Keep widening until a decade has this many times its target, so there is
# something left to choose from after a person strikes files out by eye.
SUPPLEMENTARY_BUFFER = 2

# Jam-band searches. They are not tied to a decade: each result is filed
# under whichever decade its date falls in, so one search feeds all three.
JAM_BAND_QUERIES = [
    '"Grateful Dead" concert',
    '"Jerry Garcia" live',
    '"Allman Brothers Band"',
    '"Jefferson Airplane" concert',
    "Santana band concert",
    '"Quicksilver Messenger Service"',
    '"Hot Tuna"',
    '"Little Feat"',
]
JAM_BAND_SLOTS = 5  # places per decade held for jam-band photographs

# Stage and crowd searches: the working concert photographers whose archives
# are on Commons, and the tours and festivals they covered. This is where the
# board's best frames come from (a band mid-song, fans at the rail), which
# the brief's category queries rarely reach. Like the jam-band searches they
# are not tied to a decade: each result is filed under the decade its date
# names. Off by default; --stage-searches turns them on.
STAGE_QUERIES = [
    # Photographers
    '"Jim Summaria" concert',
    '"Jim Summaria" 1973',
    '"Jim Summaria" 1975',
    '"Jim Summaria" 1977',
    '"Chris Hakkens" concert',
    '"Chris Hakkens" 1978',
    '"Chris Hakkens" 1981',
    '"Carl Lender" concert',
    '"Carl Lender" 1977',
    '"Carl Lender" 1982',
    '"Helge Øverås" concert',
    '"Helge Øverås" 1982',
    '"Helge Øverås" 1984',
    '"Klaus Hiltscher" 1977',
    '"Klaus Hiltscher" 1979',
    '"Klaus Hiltscher" 1982',
    '"Gorupdebesanez" concert',
    '"Gorupdebesanez" 1980',
    '"Gorupdebesanez" 1985',
    '"Bill Ebbesen" Roskilde',
    '"Eddie Mallin" concert',
    '"Yves Lorson" concert',
    '"Lioneldecoster" concert',
    '"David Gans" "Grateful Dead"',
    '"Bryan Costales" 1967',
    '"Ric Manning" Woodstock',
    '"Derek Redmond" Woodstock',
    '"Mark Goff" Woodstock',
    '"Dina Regine" concert',
    '"Ueli Frey" 1977',
    '"Ueli Frey" 1980',
    '"Steve Alexander" concert 1987',
    '"Tim Duncan" concert',
    '"Hunter Desportes" concert',
    '"Zoran Veselinovic" concert',
    '"Michael Conen" concert',
    # Festivals and one-off shows
    '"Monterey Pop Festival" 1967',
    '"Isle of Wight Festival" 1969',
    '"Hyde Park" concert 1969 "Rolling Stones"',
    '"Bath Festival" 1970 Blues',
    '"Atlanta Pop Festival" 1970',
    '"Summer Jam at Watkins Glen" 1973',
    '"California Jam" 1974',
    '"Knebworth" concert 1976',
    '"Knebworth" 1979 "Led Zeppelin"',
    '"Reading Festival" 1975',
    '"Reading Festival" 1983',
    '"Roskilde Festival" 1978',
    '"Day on the Green" Oakland',
    '"US Festival" 1983',
    '"Live Aid" 1985 Wembley',
    '"Rock am Ring" 1985',
    '"Rock Werchter" 1984',
    '"Pinkpop" 1979',
    '"Glastonbury Festival" 1971',
    '"Glastonbury Festival" 1984',
    # Tours
    '"Led Zeppelin" concert 1973',
    '"Led Zeppelin" concert 1975',
    '"Rolling Stones" concert 1972',
    '"Rolling Stones" concert 1981',
    '"The Who" concert 1976',
    '"Pink Floyd" concert 1973',
    '"Pink Floyd" concert 1988',
    '"Queen" concert 1977 "Freddie Mercury"',
    '"Queen" concert 1984 "Freddie Mercury"',
    '"Bruce Springsteen" concert 1978',
    '"Bruce Springsteen" concert 1985',
    '"U2" concert 1983',
    '"U2" concert 1987',
    '"AC/DC" concert 1980',
    '"Van Halen" concert 1982',
    '"Frank Zappa" concert 1977',
    '"Bob Marley" concert 1980',
    '"The Clash" concert 1980',
    '"Ramones" concert 1977',
    '"David Bowie" concert 1978',
    '"David Bowie" concert 1983',
    '"Jimi Hendrix" 1967 stage',
    '"Janis Joplin" 1969 concert',
    '"The Doors" concert 1968',
    '"Fleetwood Mac" concert 1977',
    '"Lynyrd Skynyrd" concert 1976',
    '"Allman Brothers" concert 1973',
    '"Neil Young" concert 1976',
    '"Bob Dylan" concert 1978',
    '"Iron Maiden" concert 1982',
    '"Dire Straits" concert 1985',
    '"Genesis" concert 1977',
]

# Commons categories read directly, file by file (generator=categorymembers).
# Search is the main route, but the search service rate-limits busy networks
# hard and its index only matches the words on a file's page; the category
# tree is where Commons actually files concert photographs.
# Each entry is (category, how many levels of sub-categories to follow), in
# the order they are read: the decades with the fewest photographs first.
CATEGORY_SWEEPS: list[tuple[str, int]] = (
    [(f"Music festivals in {year}", 1) for year in range(1980, 1990)]
    + [("Monsters of Rock", 1)]
    + [("Grateful Dead", 1), ("Jefferson Airplane", 1), ("Santana (band)", 1)]
    + [(f"Music festivals in {year}", 1) for year in range(1965, 1970)]
    + [(f"Music festivals in {year}", 1) for year in range(1970, 1980)]
    + [("Rock concerts in the United States", 1),
       ("Rock concerts in the United Kingdom", 1),
       ("Rock concerts in the Netherlands", 1)]
)
CATEGORY_MEMBER_LIMIT = 200  # files and sub-categories read per category
# Sub-categories that hold objects, not photographs of people at a show.
SKIP_SUBCATEGORY = re.compile(
    r"tickets?|posters?|logos?|albums?|covers|memorabilia|merchandise|maps|"
    r"audio|videos?|documents|plaques|tribute|discograph|sheet music|"
    r"instruments|equipment|venues?|locations?", re.IGNORECASE)

JAM_BAND_NAMES = re.compile(
    r"\b(grateful dead|jerry garcia|bob weir|phil lesh|pigpen|allman brothers|"
    r"duane allman|gregg allman|dickey betts|santana|jefferson airplane|"
    r"hot tuna|quicksilver messenger|little feat|new riders of the purple sage|"
    r"phish|widespread panic)\b",
    re.IGNORECASE,
)

# Tags behind the board's "Ideas you might love" chips. These three come
# from the words on the Commons page; two more come from the pixels.
TEXT_TAGS = {
    "jam-band": JAM_BAND_NAMES,
    "festival": re.compile(
        r"\b(festivals?|woodstock|monterey pop|isle of wight|altamont|knebworth|"
        r"glastonbury|live aid|us festival|monsters of rock)\b", re.IGNORECASE),
    "crowd": re.compile(
        r"\b(crowds?|audiences?|fans|spectators|hippies|dancing|dancers?|"
        r"festival-?goers|concert-?goers|people)\b", re.IGNORECASE),
    "stage": re.compile(
        r"\b(on stage|onstage|stage|performing|performs?|performance|playing|"
        r"in concert|live (at|in))\b", re.IGNORECASE),
}
# Mean HSV value (brightness), 0-1.
STAGE_LIGHTS_BELOW = 0.36
DAYLIGHT_ABOVE = 0.50

EXTMETADATA_FIELDS = (
    "LicenseShortName",
    "LicenseUrl",
    "UsageTerms",
    "Copyrighted",
    "Artist",
    "Credit",
    "ImageDescription",
    "DateTimeOriginal",
)

# A category about a festival also holds its posters, tickets and the plaque
# that stands in the field today. None of those is a live photograph.
NOT_A_CONCERT_PHOTO = re.compile(
    r"\b(posters?|tickets?|logos?|maps?|plaques?|memorials?|monuments?|"
    r"signs?|flyers?|handbills?|ads?|adverts?|advertisements?|album|"
    r"newspapers?|programmes?|badges?|stamps?|statues?|museums?|graves?|"
    r"autographs?|artwork|drawings?|paintings?|diagrams?|documents?|"
    r"wristbands?|backstage pass|t-shirts?|press conference|site of|"
    r"publicity|exhibits?|exhibitions?|replicas?|fragments?|souvenirs?)\b",
    re.IGNORECASE,
)

# "Music festivals in <year>" on Commons is every kind of festival. These are
# the ones that came back and are not rock: song contests, jazz sets, folk
# gatherings, a motor race with a stage at one end.
NOT_A_ROCK_SHOW = re.compile(
    r"sanremo|eurovision|song contest|schlager|montreux|miles davis|"
    r"george benson|weather report|jaco pastorius|dizzy gillespie|"
    r"burg waldeck|waldeck-festival|werner[- ]rennen|printemps de bourges|"
    r"folk festival|opera|orchestra|symphon",
    re.IGNORECASE,
)

# A plain-text search returns whatever page happens to contain its words: a
# search for "rock festival 1968 audience" once returned an aerial view of a
# park. So a photo found that way must say, in its own title or description,
# that it shows people at a show. A photo filed in a concert category has
# already been sorted by a person and does not need to.
CONCERT_WORDS = re.compile(
    r"\b(concerts?|gigs?|live|on ?stage|stage|performing|performs?|performance|"
    r"crowds?|audiences?|fans|spectators|festival-?goers|concert-?goers|"
    r"dancing|dancers?|singers?|vocalists?|guitarists?|bassists?|drummers?|"
    r"bands?|musicians?|rock and roll|rock 'n' roll)\b",
    re.IGNORECASE,
)

YEAR_RE = re.compile(r"(?<!\d)(19\d{2}|20\d{2})(?!\d)")


def log(message: str) -> None:
    print(message, file=sys.stderr, flush=True)


# --------------------------------------------------------------------------
# Text helpers
# --------------------------------------------------------------------------


class _TextExtractor(HTMLParser):
    """Collects the visible text of an HTML fragment."""

    _HIDDEN = {"style", "script"}
    _BLOCK = {"br", "p", "div", "li", "tr", "td", "th", "table", "span"}

    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.parts: list[str] = []
        self._hidden_depth = 0

    def handle_starttag(self, tag, attrs):
        if tag in self._HIDDEN:
            self._hidden_depth += 1
        elif tag in self._BLOCK:
            self.parts.append(" ")

    def handle_endtag(self, tag):
        if tag in self._HIDDEN and self._hidden_depth:
            self._hidden_depth -= 1
        elif tag in self._BLOCK:
            self.parts.append(" ")

    def handle_data(self, data):
        if not self._hidden_depth:
            self.parts.append(data)


def strip_html(value: object) -> str:
    """Return the plain text of an extmetadata value, whitespace collapsed."""
    if value is None:
        return ""
    parser = _TextExtractor()
    parser.feed(str(value))
    parser.close()
    text = html.unescape("".join(parser.parts))
    text = re.sub(r"\s+", " ", text).strip()
    # Punctuation that was separated from its word by a removed tag.
    return re.sub(r"\s+([,.;:])", r"\1", text)


def truncate(text: str, limit: int) -> str:
    if len(text) <= limit:
        return text
    return text[: limit - 1].rsplit(" ", 1)[0].rstrip(",.;: ") + "…"


def display_title(file_title: str) -> str:
    """'File:Woodstock_crowd.jpg' -> 'Woodstock crowd'."""
    title = file_title.split(":", 1)[-1]
    title = re.sub(r"\.(jpe?g|png)$", "", title, flags=re.IGNORECASE)
    return title.replace("_", " ").strip()


def years_in(text: str) -> list[int]:
    return [int(y) for y in YEAR_RE.findall(text or "")]


# --------------------------------------------------------------------------
# Licence and era checks
# --------------------------------------------------------------------------


def meta_value(extmetadata: dict, key: str) -> str:
    entry = extmetadata.get(key) or {}
    value = entry.get("value", "") if isinstance(entry, dict) else entry
    return "" if value is None else str(value)


def classify_license(
    short_name: str, license_url: str, usage_terms: str, copyrighted: str
) -> str | None:
    """Return one of the three allowed buckets, or None to drop the image."""
    names = f"{short_name} {usage_terms}".lower()
    words = re.sub(r"[^a-z0-9]+", " ", names).split()
    url = (license_url or "").lower()

    restricted = (
        "nc" in words
        or "nd" in words
        or "noncommercial" in words
        or "noderivs" in words
        or "noderivatives" in words
        or "fair use" in names
        or "non-free" in names
        or re.search(r"/by-(nc|nd)", url) is not None
    )
    if restricted:
        return None

    short_words = re.sub(r"[^a-z0-9]+", " ", short_name.lower()).split()
    if (
        "cc0" in words
        or "public domain" in names
        or (short_words and short_words[0] == "pd")
        or "/publicdomain/" in url
    ):
        return BUCKET_PD

    joined = " ".join(words)
    if re.search(r"\bcc by sa\b", joined) or "/licenses/by-sa/" in url:
        return BUCKET_BY_SA
    if re.search(r"\bcc by\b", joined) or "/licenses/by/" in url:
        return BUCKET_BY
    if copyrighted.strip().lower() == "false":
        return BUCKET_PD
    return None


def verify_decade(
    decade: str,
    date_original: str,
    file_title: str,
    description: str,
    implied_year: int | None,
) -> tuple[int, str] | None:
    """Return (year, evidence) when the photo belongs to the decade, else None.

    Evidence, strongest first: the file's own date, a year in its title, a
    year in its description, the year of the category it was found in.
    """
    low, high = DECADE_YEARS[decade]

    def in_decade(years: list[int]) -> int | None:
        return next((y for y in years if low <= y <= high), None)

    date_years = years_in(date_original)
    title_year = in_decade(years_in(file_title))

    if date_years:
        if low <= date_years[0] <= high:
            return date_years[0], "date"
        # A scanned slide often carries the day it was scanned. Trust the
        # title's year only when the recorded date is clearly a later scan
        # and the title does not itself name a modern year ("... 1967 ...
        # at the museum (2019-05-13)").
        modern_title = any(y >= 1995 for y in years_in(file_title))
        if title_year is not None and date_years[0] >= 1995 and not modern_title:
            return title_year, "title"
        return None
    if title_year is not None:
        return title_year, "title"
    description_year = in_decade(years_in(description))
    if description_year is not None:
        return description_year, "description"
    if implied_year is not None and low <= implied_year <= high:
        return implied_year, "category"
    return None


# --------------------------------------------------------------------------
# Colour analysis
# --------------------------------------------------------------------------

_HUE_COS = [math.cos(2 * math.pi * h / 256) for h in range(256)]
_HUE_SIN = [math.sin(2 * math.pi * h / 256) for h in range(256)]


def color_stats(image: Image.Image) -> tuple[float, float, float]:
    """Return (mean HSV saturation, hue concentration, mean HSV value), each 0-1.

    Hue concentration is the length of the mean hue vector over the pixels
    that have a visible colour: near 1 means one hue (sepia, duotone), lower
    means several hues (a real colour photograph).
    """
    sample = image.convert("RGB")
    sample.thumbnail((200, 200))
    raw = sample.convert("HSV").tobytes()  # H, S, V, H, S, V, ...
    pixel_count = len(raw) // 3
    if not pixel_count:
        return 0.0, 1.0, 0.0

    total_saturation = total_value = 0
    cos_sum = sin_sum = 0.0
    coloured = 0
    for offset in range(0, len(raw), 3):
        hue, saturation, value = raw[offset], raw[offset + 1], raw[offset + 2]
        total_saturation += saturation
        total_value += value
        if saturation > 38 and value > 50:  # visibly coloured, not near-black
            cos_sum += _HUE_COS[hue]
            sin_sum += _HUE_SIN[hue]
            coloured += 1

    mean_saturation = total_saturation / (255 * pixel_count)
    concentration = math.hypot(cos_sum, sin_sum) / coloured if coloured else 1.0
    return mean_saturation, concentration, total_value / (255 * pixel_count)


def is_colour_photo(mean_saturation: float, concentration: float, minimum: float) -> bool:
    """True for a colour photograph, False for greyscale, faded or toned prints."""
    if mean_saturation < minimum:
        return False
    toned_monochrome = (
        concentration > MAX_HUE_CONCENTRATION
        and mean_saturation < STAGE_LIGHT_SATURATION
    )
    return not toned_monochrome


# --------------------------------------------------------------------------
# Polite HTTP client
# --------------------------------------------------------------------------


class CommonsClient:
    """One request at a time, a pause between requests, backoff on 429/5xx."""

    def __init__(self, delay: float = API_DELAY_SECONDS) -> None:
        self.delay = delay
        self.session = requests.Session()
        self.session.headers.update(
            {"User-Agent": USER_AGENT, "Accept-Encoding": "gzip"}
        )
        self._last_request = 0.0
        self.request_count = 0
        self.offline = False  # True: answer searches from the cache only
        self.search_failures = 0  # searches in a row that the service refused

    def _throttle(self) -> None:
        wait = self.delay - (time.monotonic() - self._last_request)
        if wait > 0:
            time.sleep(wait)

    @staticmethod
    def _retry_after(response: requests.Response) -> float | None:
        header = response.headers.get("Retry-After")
        if not header:
            return None
        try:
            return max(0.0, float(header))
        except ValueError:
            pass
        try:
            when = email.utils.parsedate_to_datetime(header)
            return max(0.0, (when - datetime.now(timezone.utc)).total_seconds())
        except (TypeError, ValueError):
            return None

    @staticmethod
    def _backoff(attempt: int) -> float:
        return min(BACKOFF_CAP_SECONDS, BACKOFF_BASE_SECONDS * (2**attempt))

    def get(self, url: str, params: dict | None = None) -> requests.Response:
        last_error = "no attempt made"
        for attempt in range(MAX_RETRIES):
            self._throttle()
            try:
                response = self.session.get(url, params=params, timeout=45)
            except requests.exceptions.ProxyError as error:
                # A proxy that refuses the host will refuse it every time.
                raise RuntimeError(
                    f"cannot reach {urlparse(url).netloc} through the network proxy: {error}"
                ) from error
            except requests.RequestException as error:
                last_error = f"{type(error).__name__}: {error}"
                wait = self._backoff(attempt)
                log(f"    network error ({last_error}); retrying in {wait:.0f}s")
                self._last_request = time.monotonic()
                time.sleep(wait)
                continue
            finally:
                self._last_request = time.monotonic()
                self.request_count += 1

            status = response.status_code
            if status == 429 or status >= 500:
                wait = max(self._retry_after(response) or 0.0, self._backoff(attempt))
                last_error = f"HTTP {status}"
                log(f"    {last_error}; backing off {wait:.0f}s")
                time.sleep(wait)
                continue
            if status == 403:
                reason = " ".join(response.text[:160].split())
                raise RuntimeError(
                    f"HTTP 403 from {urlparse(url).netloc} ({reason}). Wikimedia "
                    "refuses clients without a descriptive User-Agent and real "
                    "contact details; check USER_AGENT."
                )
            response.raise_for_status()
            return response
        raise RuntimeError(f"gave up on {url} after {MAX_RETRIES} attempts ({last_error})")

    def api(self, params: dict) -> dict:
        """Call the Action API; treat "busy" and "lagged" replies as a request to wait."""
        query = {"format": "json", "formatversion": "2", "maxlag": "5", **params}
        for attempt in range(MAX_API_WAITS):
            response = self.get(API_URL, params=query)
            payload = response.json()
            error = payload.get("error")
            if not error:
                return payload
            if error.get("code") in RETRYABLE_API_ERRORS:
                wait = max(self._retry_after(response) or 0.0, self._backoff(attempt))
                log(f"    API asked us to wait ({error.get('code')}); sleeping {wait:.0f}s")
                time.sleep(wait)
                continue
            raise RuntimeError(f"API error: {error.get('code')}: {error.get('info')}")
        raise RuntimeError("API kept asking us to wait; try again later")


# --------------------------------------------------------------------------
# Search and candidate building
# --------------------------------------------------------------------------


@dataclass
class Candidate:
    page_id: int
    file_title: str
    sha1: str
    decade: str
    year: int
    year_evidence: str
    thumb_url: str
    full_url: str
    commons_page_url: str
    width: int
    height: int
    mime: str
    license_bucket: str
    license_short_name: str
    license_url: str
    artist: str
    credit: str
    description: str
    date_original: str
    query_source: str
    tags: list[str] = field(default_factory=list)
    color_score: float = 0.0
    hue_concentration: float = 0.0
    brightness: float = 0.0
    thumb_bytes: bytes = field(default=b"", repr=False)

    @property
    def thumb_extension(self) -> str:
        suffix = Path(urlparse(self.thumb_url).path).suffix.lower()
        return ".png" if suffix == ".png" else ".jpg"


def with_bitmap_filter(query: str) -> str:
    return query if "filetype:bitmap" in query else f"{query} filetype:bitmap"


IMAGEINFO_PARAMS = {
    "action": "query",
    "prop": "imageinfo",
    "iiprop": "url|size|mime|sha1|extmetadata",
    "iiurlwidth": str(THUMB_WIDTH),
    "iiextmetadatalanguage": "en",
    "iiextmetadatafilter": "|".join(EXTMETADATA_FIELDS),
}


def _cached_pages(
    client: CommonsClient, cache_key: str, params: dict, limit: int,
    cache_dir: Path, refresh: bool,
) -> list[dict]:
    """Run a generator query to `limit` pages, with an on-disk cache.

    Cached, so tuning the filters and running again does not ask Commons the
    same question twice. --refresh asks again.
    """
    cached = cache_dir / f"{hashlib.sha1(cache_key.encode('utf-8')).hexdigest()}.json"
    if cached.exists() and not refresh:
        return json.loads(cached.read_text(encoding="utf-8"))
    if client.offline:
        raise NotFetched("not in the cache, and --offline was given")
    pages: dict[int, dict] = {}
    continuation: dict = {}
    while len(pages) < limit:
        payload = client.api({**IMAGEINFO_PARAMS, **params, **continuation})
        for page in payload.get("query", {}).get("pages", []):
            known = pages.setdefault(page["pageid"], page)
            if "imageinfo" in page and "imageinfo" not in known:
                known["imageinfo"] = page["imageinfo"]
        continuation = payload.get("continue") or {}
        if not continuation:
            break
    results = sorted(pages.values(), key=lambda p: p.get("index", 0))[:limit]
    cached.write_text(json.dumps(results, ensure_ascii=False), encoding="utf-8")
    return results


def search_files(
    client: CommonsClient, query: str, limit: int, cache_dir: Path, refresh: bool
) -> list[dict]:
    """Run one search and return its File pages in search-rank order."""
    query = with_bitmap_filter(query)
    params = {
        "generator": "search",
        "gsrsearch": query,
        "gsrnamespace": "6",
        "gsrlimit": str(min(limit, 50)),
    }
    key = f"{query}|{limit}"
    cached = cache_dir / f"{hashlib.sha1(key.encode('utf-8')).hexdigest()}.json"
    if cached.exists() and not refresh:
        return json.loads(cached.read_text(encoding="utf-8"))
    if client.search_failures >= SEARCH_FAILURES_BEFORE_SKIP:
        raise NotFetched("skipped: the search service has been too busy this run")
    try:
        pages = _cached_pages(client, key, params, limit, cache_dir, refresh)
    except NotFetched:
        raise
    except RuntimeError:
        client.search_failures += 1
        raise
    client.search_failures = 0  # only a live answer clears the count
    return pages


class NotFetched(RuntimeError):
    """Raised for a category that is not cached when no more may be fetched."""


def category_tree_files(
    client: CommonsClient, root: str, depth: int, cache_dir: Path, refresh: bool,
    budget: list[int],
) -> tuple[list[dict], int]:
    """Return the files in a Commons category and its sub-categories.

    This reads the category listing (generator=categorymembers), not the
    search index, so it still works when the search service answers "too
    busy". One request per category brings back its files and the names of
    its sub-categories. `budget[0]` is how many categories may still be
    fetched this run; cached ones are free. Returns (files, categories that
    were skipped because the budget ran out).
    """
    files: list[dict] = []
    skipped = 0
    queue = [(root, 0)]
    visited = {root}
    while queue:
        name, level = queue.pop(0)
        key = f"categorymembers|{name}|{CATEGORY_MEMBER_LIMIT}"
        cached = cache_dir / f"{hashlib.sha1(key.encode('utf-8')).hexdigest()}.json"
        if (refresh or not cached.exists()) and budget[0] <= 0:
            skipped += 1
            continue
        if refresh or not cached.exists():
            budget[0] -= 1
        params = {
            "generator": "categorymembers",
            "gcmtitle": f"Category:{name}",
            "gcmtype": "file|subcat",
            "gcmlimit": "50",
        }
        try:
            members = _cached_pages(client, key, params, CATEGORY_MEMBER_LIMIT,
                                    cache_dir, refresh)
        except RuntimeError as error:
            log(f"    could not read Category:{name}: {error}")
            skipped += 1
            continue
        for page in members:
            if page.get("ns") == 6:
                files.append(page)
            elif page.get("ns") == 14 and level < depth:
                child = page["title"].split(":", 1)[-1]
                if child not in visited and not SKIP_SUBCATEGORY.search(child):
                    visited.add(child)
                    queue.append((child, level + 1))
    return files, skipped


def without_tracking(url: str) -> str:
    """Drop the utm_* parameters the API now appends to file links."""
    parts = urlparse(url)
    kept = [pair for pair in parts.query.split("&") if pair and not pair.startswith("utm_")]
    return parts._replace(query="&".join(kept)).geturl()


def build_candidate(
    page: dict, decade: str, query: str, implied_year: int | None, drops: Counter,
    needs_concert_words: bool = False,
) -> Candidate | None:
    info = (page.get("imageinfo") or [None])[0]
    if not info:
        drops["no image info"] += 1
        return None
    if info.get("mime") not in ALLOWED_MIME:
        drops["not JPEG/PNG"] += 1
        return None
    if int(info.get("width") or 0) < MIN_WIDTH:
        drops[f"narrower than {MIN_WIDTH}px"] += 1
        return None

    meta = info.get("extmetadata") or {}
    short_name = strip_html(meta_value(meta, "LicenseShortName"))
    license_url = meta_value(meta, "LicenseUrl").strip()
    bucket = classify_license(
        short_name,
        license_url,
        strip_html(meta_value(meta, "UsageTerms")),
        meta_value(meta, "Copyrighted"),
    )
    if bucket is None:
        drops["licence not PD/CC0, CC-BY or CC-BY-SA"] += 1
        return None

    file_title = page["title"]
    description = strip_html(meta_value(meta, "ImageDescription"))
    if NOT_A_CONCERT_PHOTO.search(f"{display_title(file_title)} {description[:300]}"):
        drops["poster, ticket, memorial or similar"] += 1
        return None
    if NOT_A_ROCK_SHOW.search(f"{display_title(file_title)} {description[:300]}"):
        drops["not a rock show"] += 1
        return None
    if needs_concert_words and not CONCERT_WORDS.search(
            f"{display_title(file_title)} {description}"):
        drops["text search hit that does not describe a concert"] += 1
        return None

    date_original = strip_html(meta_value(meta, "DateTimeOriginal"))
    verified = verify_decade(decade, date_original, file_title, description, implied_year)
    if verified is None:
        drops["date not in the decade"] += 1
        return None
    year, evidence = verified

    if license_url.startswith("//"):
        license_url = "https:" + license_url
    if not license_url.startswith("http"):
        license_url = ""

    return Candidate(
        page_id=page["pageid"],
        file_title=file_title,
        sha1=info.get("sha1", ""),
        decade=decade,
        year=year,
        year_evidence=evidence,
        thumb_url=without_tracking(info.get("thumburl") or info["url"]),
        full_url=without_tracking(info["url"]),
        commons_page_url=without_tracking(info.get("descriptionurl", "")),
        width=int(info["width"]),
        height=int(info["height"]),
        mime=info["mime"],
        license_bucket=bucket,
        license_short_name=short_name or bucket,
        license_url=license_url,
        artist=truncate(strip_html(meta_value(meta, "Artist")), 200) or "Unknown author",
        credit=truncate(strip_html(meta_value(meta, "Credit")), 200),
        description=truncate(description, 1200),
        date_original=truncate(date_original, 80),
        query_source=query,
        tags=[tag for tag, pattern in TEXT_TAGS.items()
              if pattern.search(f"{display_title(file_title)} {description}")],
    )


def load_blocklist(path: Path) -> set[str]:
    """File titles a person has ruled out by eye, one per line, # for comments."""
    if not path.exists():
        return set()
    titles = set()
    for line in path.read_text(encoding="utf-8").splitlines():
        line = line.split("#", 1)[0].strip()
        if line:
            titles.add(line if line.startswith("File:") else f"File:{line}")
    return titles


# Widths Commons keeps ready-made thumbnails at, largest first.
STANDARD_THUMB_WIDTHS = (1280, 960, 500, 330)


def scaled_thumb_url(candidate: Candidate) -> str | None:
    """The largest standard thumbnail that is smaller than the original.

    For an original narrower than THUMB_WIDTH the API answers with the
    original file itself, and the host that serves originals turns away
    scripted downloads under Wikimedia's robot policy. The thumbnail host
    does not, so ask it for the next size down.
    """
    match = re.match(r"^/wikipedia/commons/([0-9a-f])/([0-9a-f]{2})/([^/]+)$",
                     urlparse(candidate.full_url).path)
    width = next((w for w in STANDARD_THUMB_WIDTHS if w < candidate.width), None)
    if not match or width is None:
        return None
    first, pair, name = match.groups()
    # Very long file names are shortened to "thumbnail.<ext>" by Commons.
    extension = Path(unquote(name)).suffix
    thumb_name = name if len(unquote(name).encode("utf-8")) <= 160 else f"thumbnail{extension}"
    return (f"https://thumb.wikimedia.org/wikipedia/commons/thumb/"
            f"{first}/{pair}/{name}/{width}px-{thumb_name}")


def fetch_thumbnail(client: CommonsClient, candidate: Candidate, cache_dir: Path) -> bytes:
    """Download a thumbnail once; later runs read it from the local cache."""

    def cache_path(url: str) -> Path:
        key = hashlib.sha1(url.encode("utf-8")).hexdigest()
        return cache_dir / f"{key}{candidate.thumb_extension}"

    is_original = urlparse(candidate.thumb_url).netloc == "upload.wikimedia.org"
    fallback = scaled_thumb_url(candidate) if is_original else None
    urls = [candidate.thumb_url] + ([fallback] if fallback else [])

    for url in urls:  # anything already on disk wins
        if cache_path(url).exists():
            candidate.thumb_url = url
            return cache_path(url).read_bytes()

    error: Exception | None = None
    for url in urls:
        try:
            data = client.get(url).content
        except RuntimeError as refused:
            error = refused
            continue
        cache_path(url).write_bytes(data)
        candidate.thumb_url = url
        return data
    raise error or RuntimeError("no thumbnail URL")


def select_for_decade(candidates: list[Candidate], target: int) -> list[Candidate]:
    """Most colourful first, spread across the queries, jam bands represented."""
    ranked = sorted(candidates, key=lambda c: c.color_score, reverse=True)
    chosen = [c for c in ranked if "jam-band" in c.tags][: min(JAM_BAND_SLOTS, target)]
    per_query: Counter = Counter(c.query_source for c in chosen)
    for candidate in ranked:
        if len(chosen) >= target:
            break
        if candidate not in chosen and per_query[candidate.query_source] < PER_QUERY_CAP:
            chosen.append(candidate)
            per_query[candidate.query_source] += 1
    for candidate in ranked:  # top up if the spread left the decade short
        if len(chosen) >= target:
            break
        if candidate not in chosen:
            chosen.append(candidate)
    return sorted(chosen, key=lambda c: c.color_score, reverse=True)


def to_record(candidate: Candidate) -> dict:
    return {
        "id": f"commons-{candidate.page_id}",
        "decade": candidate.decade,
        "year": candidate.year,
        "yearEvidence": candidate.year_evidence,
        "dateTaken": candidate.date_original,
        "title": display_title(candidate.file_title),
        "fileTitle": candidate.file_title,
        "thumbUrl": candidate.thumb_url,
        "localThumb": f"assets/thumbs/{candidate.page_id}{candidate.thumb_extension}",
        "fullUrl": candidate.full_url,
        "commonsPageUrl": candidate.commons_page_url,
        "width": candidate.width,
        "height": candidate.height,
        "licenseBucket": candidate.license_bucket,
        "licenseShortName": candidate.license_short_name,
        "licenseUrl": candidate.license_url,
        "artist": candidate.artist,
        "credit": candidate.credit,
        "description": candidate.description,
        "colorScore": round(candidate.color_score, 4),
        "brightness": round(candidate.brightness, 4),
        "tags": candidate.tags,
        "querySource": candidate.query_source,
        "sha1": candidate.sha1,
    }


# --------------------------------------------------------------------------
# Main
# --------------------------------------------------------------------------


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    parser.add_argument("--out-dir", type=Path, default=Path(__file__).resolve().parent,
                        help="folder that holds data/ and assets/ (default: next to this script)")
    parser.add_argument("--per-decade", type=int, default=TARGET_MAX_PER_DECADE,
                        help=f"images to keep per decade (default {TARGET_MAX_PER_DECADE})")
    parser.add_argument("--min-saturation", type=float, default=MIN_SATURATION,
                        help=f"mean HSV saturation an image must reach, 0-1 (default {MIN_SATURATION})")
    parser.add_argument("--results-per-query", type=int, default=SEARCH_RESULTS_PER_QUERY,
                        help=f"search results to read per seed query (default {SEARCH_RESULTS_PER_QUERY})")
    parser.add_argument("--delay", type=float, default=API_DELAY_SECONDS,
                        help=f"seconds between requests (default {API_DELAY_SECONDS})")
    parser.add_argument("--offline", action="store_true",
                        help="build the board from cached searches and categories only "
                             "(thumbnails are still downloaded)")
    parser.add_argument("--category-budget", type=int, default=250,
                        help="most categories to read from Commons in one run (default 250)")
    parser.add_argument("--stage-searches", action="store_true",
                        help="also search the concert photographers, tours and festivals "
                             "in STAGE_QUERIES (about 90 more searches)")
    parser.add_argument("--refresh", action="store_true",
                        help="ignore cached search results and ask Commons again")
    args = parser.parse_args()

    out_dir: Path = args.out_dir
    data_dir = out_dir / "data"
    thumbs_dir = out_dir / "assets" / "thumbs"
    cache_dir = out_dir / ".cache" / "thumbs"
    search_cache_dir = out_dir / ".cache" / "search"
    for folder in (data_dir, thumbs_dir, cache_dir, search_cache_dir):
        folder.mkdir(parents=True, exist_ok=True)

    blocklist = load_blocklist(data_dir / "blocklist.txt")
    client = CommonsClient(delay=args.delay)
    client.offline = args.offline
    seen_titles: set[str] = set()
    seen_sha1: set[str] = set()
    curated: list[Candidate] = []
    report: dict[str, dict] = {}
    failed_queries: list[str] = []

    # Sources that are not tied to a decade come first: jam-band searches
    # and category sweeps. Each result goes to the decade its date names.
    log("\n=== jam bands and category sweeps (all decades) ===")
    filed_by_decade: dict[str, list[Candidate]] = {decade: [] for decade in SEED_QUERIES}
    open_sources = (
        [("search", query, query, False)
         for query in (STAGE_QUERIES if args.stage_searches else [])]
        + [("category", sweep, f'category:"{sweep[0]}"', False) for sweep in CATEGORY_SWEEPS]
        + [("search", query, query, True) for query in JAM_BAND_QUERIES]
    )
    category_budget = [0 if args.offline else args.category_budget]
    for kind, name, label, jam_only in open_sources:
        try:
            if kind == "search":
                pages = search_files(client, name, args.results_per_query,
                                     search_cache_dir, args.refresh)
            else:
                pages, skipped = category_tree_files(
                    client, name[0], name[1], search_cache_dir, args.refresh,
                    category_budget)
                if skipped:
                    log(f"  {label}\n    {skipped} categories not read yet")
                    failed_queries.append(f"{label} ({skipped} categories not read yet)")
        except RuntimeError as error:
            log(f"  {label}\n    FAILED: {error}")
            failed_queries.append(label)
            continue
        filed = 0
        for page in pages:
            title = page["title"]
            sha1 = ((page.get("imageinfo") or [{}])[0]).get("sha1", "")
            if title in seen_titles or (sha1 and sha1 in seen_sha1) or title in blocklist:
                continue
            for decade in SEED_QUERIES:
                candidate = build_candidate(page, decade, label, None, Counter())
                if candidate and (not jam_only or "jam-band" in candidate.tags):
                    seen_titles.add(title)
                    if sha1:
                        seen_sha1.add(sha1)
                    filed_by_decade[decade].append(candidate)
                    filed += 1
                    break
        log(f"  {label}\n    {len(pages)} files, {filed} pass licence, size and date checks")

    for decade, queries in SEED_QUERIES.items():
        log(f"\n=== {decade} ===")
        drops: Counter = Counter()
        considered: set[str] = set()
        colourful: list[Candidate] = []
        candidate_count = 0

        def run_query(query: str, implied_year: int | None) -> list[Candidate]:
            """Search once and return the results that pass every metadata check."""
            try:
                pages = search_files(client, query, args.results_per_query,
                                     search_cache_dir, args.refresh)
            except RuntimeError as error:  # one stubborn query must not end the run
                log(f"  {query}\n    FAILED: {error}")
                failed_queries.append(query)
                return []
            passed: list[Candidate] = []
            for page in pages:
                title = page["title"]
                sha1 = ((page.get("imageinfo") or [{}])[0]).get("sha1", "")
                # Accepted once, anywhere: the same file under two queries, or
                # the same bytes under two titles, appears on the board once.
                if title in seen_titles or (sha1 and sha1 in seen_sha1):
                    drops["duplicate of an earlier result"] += 1
                    continue
                if title in considered:
                    continue  # already judged for this decade
                considered.add(title)
                if title in blocklist:
                    drops["on data/blocklist.txt"] += 1
                    continue
                candidate = build_candidate(
                    page, decade, query, implied_year, drops,
                    needs_concert_words=not query.startswith("incategory:"))
                if candidate:
                    seen_titles.add(title)
                    if sha1:
                        seen_sha1.add(sha1)
                    passed.append(candidate)
            log(f"  {query}\n    {len(pages)} results, {len(passed)} pass licence, size and date checks")
            return passed

        def score(candidates: list[Candidate]) -> None:
            """Download each thumbnail and keep the ones that are colour photographs."""
            for candidate in candidates:
                try:
                    candidate.thumb_bytes = fetch_thumbnail(client, candidate, cache_dir)
                    with Image.open(io.BytesIO(candidate.thumb_bytes)) as image:
                        (candidate.color_score, candidate.hue_concentration,
                         candidate.brightness) = color_stats(image)
                except Exception as error:  # one bad file must not end the run
                    drops["thumbnail could not be read"] += 1
                    log(f"    skipped {candidate.file_title}: {error}")
                    continue
                if is_colour_photo(candidate.color_score, candidate.hue_concentration,
                                   args.min_saturation):
                    if candidate.brightness < STAGE_LIGHTS_BELOW:
                        candidate.tags.append("stage-lights")
                    elif candidate.brightness > DAYLIGHT_ABOVE:
                        candidate.tags.append("daylight")
                    colourful.append(candidate)
                else:
                    drops["greyscale, monochrome or too faded"] += 1

        seed_candidates: list[Candidate] = list(filed_by_decade[decade])
        for query, implied_year in queries:
            seed_candidates.extend(run_query(query, implied_year))
        candidate_count += len(seed_candidates)
        log(f"  scoring colour on {len(seed_candidates)} candidates")
        score(seed_candidates)
        log(f"  {len(colourful)} colour photographs before the supplementary searches")

        # The seed categories are small. Widen the net only as far as needed.
        supplementary_used: list[str] = []
        for query in SUPPLEMENTARY_QUERIES.get(decade, []):
            if len(colourful) >= args.per_decade * SUPPLEMENTARY_BUFFER:
                break
            extra = run_query(query, None)
            supplementary_used.append(query)
            candidate_count += len(extra)
            score(extra)
            log(f"    {len(colourful)} colour photographs so far")

        chosen = select_for_decade(colourful, args.per_decade)
        curated.extend(chosen)
        report[decade] = {
            "candidates": candidate_count,
            "colourful": len(colourful),
            "selected": len(chosen),
            "supplementaryQueriesUsed": supplementary_used,
            "dropped": dict(drops.most_common()),
        }
        log(f"  kept the {len(chosen)} most vivid of {len(colourful)}")
        if len(chosen) < TARGET_MIN_PER_DECADE:
            log(f"  WARNING: fewer than {TARGET_MIN_PER_DECADE} images for {decade}")

    # Write thumbnails, removing any left over from an earlier run.
    wanted = set()
    for candidate in curated:
        name = f"{candidate.page_id}{candidate.thumb_extension}"
        wanted.add(name)
        (thumbs_dir / name).write_bytes(candidate.thumb_bytes)
    for stale in thumbs_dir.iterdir():
        if stale.is_file() and stale.name not in wanted and stale.name != ".gitkeep":
            stale.unlink()

    records = [to_record(c) for c in curated]

    # The board's cover: the most vivid wide photograph, a crowd if there is one.
    wide = [c for c in curated if c.width / c.height >= 1.3] or curated
    crowds = [c for c in wide if "crowd" in c.tags] or wide
    cover = max(crowds, key=lambda c: c.color_score, default=None)
    by_tag = Counter(tag for r in records for tag in r["tags"])
    by_decade = Counter(r["decade"] for r in records)
    by_license = Counter(r["licenseBucket"] for r in records)
    payload = {
        "generatedAt": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "source": "Wikimedia Commons (https://commons.wikimedia.org)",
        "minSaturation": args.min_saturation,
        "counts": {
            "total": len(records),
            "byDecade": {d: by_decade.get(d, 0) for d in SEED_QUERIES},
            "byLicense": {b: by_license.get(b, 0) for b in (BUCKET_PD, BUCKET_BY, BUCKET_BY_SA)},
            "byTag": dict(by_tag.most_common()),
        },
        "coverId": f"commons-{cover.page_id}" if cover else None,
        "tagCounts": dict(by_tag.most_common()),
        "fetchReport": report,
        "failedQueries": failed_queries,
        "images": records,
    }
    text = json.dumps(payload, ensure_ascii=False, indent=2)
    (data_dir / "moodboard.json").write_text(text + "\n", encoding="utf-8")
    # "</" cannot appear inside a <script>; JSON allows "<\/" in its place.
    (data_dir / "moodboard.js").write_text(
        "window.MOODBOARD_DATA = " + text.replace("</", "<\\/") + ";\n", encoding="utf-8"
    )

    print(f"\nCurated {len(records)} images in {client.request_count} requests.")
    print("\nPer decade:")
    for decade in SEED_QUERIES:
        print(f"  {decade}: {by_decade.get(decade, 0)}")
    print("\nPer licence bucket:")
    for bucket in (BUCKET_PD, BUCKET_BY, BUCKET_BY_SA):
        print(f"  {bucket}: {by_license.get(bucket, 0)}")
    print("\nPer tag:")
    for tag, count in by_tag.most_common():
        print(f"  {tag}: {count}")
    if failed_queries:
        print("\nQueries that could not be run (run again to retry them):")
        for query in failed_queries:
            print(f"  {query}")
    print(f"\nWrote {data_dir / 'moodboard.json'}")
    print(f"Wrote {data_dir / 'moodboard.js'}")
    print(f"Wrote {len(wanted)} thumbnails to {thumbs_dir}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
