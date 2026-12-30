# Vintage concert vibe: a rock concert mood board

A local mood board of colour photographs of live rock concerts and their
crowds in the 1960s, 1970s and 1980s, with a jam-band thread running through
it. Every image comes from Wikimedia Commons and is public domain, CC0, CC-BY
or CC-BY-SA.

The page is laid out like a pin board: a cover photo with the title over it,
a line of board details, then a grid of rounded photos whose first tile is a
stack of coloured "Ideas you might love" chips.

There is no backend and no build step: one Python script collects the data,
and three static files show it.

## Run it

```sh
cd vintage-rock-moodboard

# 1. Collect the photographs (needs Python 3.9+)
python3 -m pip install requests Pillow
python3 fetch_moodboard.py

# 2. Look at the board
python3 -m http.server 8000
# then open http://localhost:8000/
```

Opening `index.html` straight from disk also works, because the script
writes the data as `data/moodboard.js` next to `data/moodboard.json`.

The board in this folder is already populated, so step 1 is only needed to
refresh it.

## What the script does

`fetch_moodboard.py` searches the Commons Action API (`generator=search`,
File namespace, `filetype:bitmap`) in three passes:

1. **Jam-band searches** (`JAM_BAND_QUERIES`): Grateful Dead, Allman Brothers
   Band, Jefferson Airplane and others. Each result is filed under whichever
   decade its date falls in.
2. **Seed searches** (`SEED_QUERIES`): festival and concert categories, per
   decade.
3. **Supplementary searches** (`SUPPLEMENTARY_QUERIES`): plain-text searches,
   run in order and only while a decade is still short of twice its target.
   The seed categories turn out to be small on Commons, and several do not
   exist under the names one would guess, so this pass is what fills the
   board.

It keeps an image only if all of these hold:

| Check | Rule |
| --- | --- |
| Format | `image/jpeg` or `image/png`, original at least 800 px wide |
| Licence | Public Domain / CC0, CC-BY or CC-BY-SA. NC, ND, fair use, GFDL-only, unknown and missing licences are dropped |
| Era | The photo's date falls in the decade. Evidence, strongest first: the file's own date, a year in its title, a year in its description, the year of the category it was found in |
| Subject | Title and description do not name a poster, ticket, plaque, memorial, museum exhibit and so on |
| Colour | Mean HSV saturation of the thumbnail is at least 0.22, and the hues are not all the same (which is what a sepia or duotone print looks like) |
| Blocklist | The file is not listed in `data/blocklist.txt` |

It then keeps the 15 most colourful per decade. Up to five places per decade
are held for jam-band photographs, and no single search supplies more than
four of the rest on the first pass, so one festival cannot fill a decade.

Each photo also gets tags, which drive the idea chips on the page:

| Tag | Chip | Comes from |
| --- | --- | --- |
| `festival` | Festival fields | A festival named in the title or description |
| `crowd` | Crowd energy | Crowd, audience, fans, dancing and similar words |
| `stage` | On stage | Stage, performing, in concert and similar words |
| `daylight` | Sunlit days | Mean brightness above 0.50 |
| `stage-lights` | Stage lights | Mean brightness below 0.36 |
| `jam-band` | Jam band vibe | A jam band or one of its members named in the title or description |

The cover is the most colourful wide photograph, a crowd shot if there is one.

Saturation can tell colour from black and white. It cannot tell a crowd from
a guitar on a stand. `data/blocklist.txt` is where a person rules files out
by eye: one Commons file title per line, `#` for comments. Run the script
again and the next most colourful candidates take their place.

Options:

```sh
python3 fetch_moodboard.py --per-decade 12        # keep 12 per decade
python3 fetch_moodboard.py --min-saturation 0.30  # stricter colour threshold
python3 fetch_moodboard.py --refresh              # ignore the search cache
python3 fetch_moodboard.py --delay 2              # slower, for a busy network
```

### Being a good API citizen

- Every request carries a descriptive `User-Agent`. **Replace the placeholder
  URL and e-mail in `USER_AGENT` with your own** before running this
  regularly; Wikimedia asks for a real contact.
- Requests are strictly sequential, at least one second apart.
- `429`, `5xx`, `maxlag` and "search too busy" replies are retried with
  exponential backoff, honouring `Retry-After`.
- Search results and thumbnails are cached under `.cache/` (git-ignored), so
  a second run asks Commons for nothing it already has.
- Thumbnails come from `thumb.wikimedia.org`. The host that serves original
  files turns scripted downloads away under Wikimedia's robot policy, so for
  an original narrower than 1,200 px the script asks for the next standard
  thumbnail size down (960 or 500 px) instead of the original.

If you run this behind a firewall, it needs `commons.wikimedia.org` and
`thumb.wikimedia.org`.

## Files

| Path | What it is |
| --- | --- |
| `fetch_moodboard.py` | Collects, filters, scores and downloads |
| `index.html`, `styles.css`, `app.js` | The mood board |
| `data/moodboard.json` | The curated set, with licence and credit for each image |
| `data/moodboard.js` | The same data as a script, for `file://` |
| `data/blocklist.txt` | Files ruled out by eye |
| `assets/thumbs/` | Local copies of the thumbnails, so the board works offline |

Each record in `data/moodboard.json` has `id`, `decade`, `title`, `thumbUrl`,
`fullUrl`, `commonsPageUrl`, `width`, `height`, `licenseBucket`,
`licenseShortName`, `licenseUrl`, `artist`, `description`, `colorScore` and
`querySource`, plus `year`, `yearEvidence`, `dateTaken`, `fileTitle`,
`localThumb`, `credit`, `tags`, `brightness` and `sha1`. The file also
records the cover (`coverId`), the counts, and a `fetchReport` saying how
many candidates each decade had and why the rest were dropped.

## Using the board

- **Filter** by era and licence, search titles, artists and descriptions, and
  switch between colour-vibrancy and chronological order. On a phone the
  filter bar is one sticky row; the Filters button opens the rest.
- **Idea chips** ("Jam band vibe", "Crowd energy", "Stage lights" and so on)
  narrow the board to one theme. Tap a chip again to clear it.
- **Heart** a photo to shortlist it; "Favorites Only" shows the shortlist.
- **Click** a photo to inspect it. `←` and `→` move through the current
  filter, `Esc` closes. The side panel has the description, photographer,
  licence, source links, a "Copy Attribution" button and a notes box.
- **Export favorites** in the header writes `favorites_credits.md` or
  `favorites_credits.json`: every shortlisted photo with its note and a
  ready-to-use credit line.

Favorites and notes are stored in this browser's `localStorage` only.

## Licences

The photographs keep their own licences; each record carries the licence name,
its URL and the photographer. CC-BY and CC-BY-SA images must be credited when
used, and CC-BY-SA derivatives must carry the same licence. Check the Commons
page linked from each photo before publishing: a licence tag on Commons is the
uploader's claim, not a guarantee.
