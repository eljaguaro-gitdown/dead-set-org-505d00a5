# Design direction for ShowStory

Paste everything below the line into the Claude Code session that is building
ShowStory. There is nothing to attach: the prompt tells the session where to
fetch the files in Google Drive.

---

This is the design direction for ShowStory: the style, tone, layout and
emotion I want the app to sit on top of. Treat it as the backdrop for the
whole app. Match it exactly. Do not reinterpret it, modernise it or blend it
with what the app looks like today.

## Fetch the design pack first

Everything is in my Google Drive, in the folder
**ShowStory / Design Pack — Vintage Concert Vibe**:

- Folder link: https://drive.google.com/drive/folders/1t4xF6uiUIWX91ta5YtnPKGEKSuBd4pI3
- Folder ID: `1t4xF6uiUIWX91ta5YtnPKGEKSuBd4pI3`

Use the Google Drive connector to download every file below by its ID, and
save them in this project as `show-story-design-pack/`, keeping the file names
and the `photos/` subfolder.

| File | Drive ID | What it is |
| --- | --- | --- |
| `vintage-concert-vibe-reference.png` | `1lgNHUIQA77vFF8BCwJa04vte_nWmlHwV` | The reference: the board on desktop and on a phone. Look at this first. |
| `detail-view.png` | `1ywbZBxrHx90jRKkaENbpjYIMBITTjGB7` | The photo detail view |
| `vintage-concert-vibe-reference.pdf` | `16o2icnHlkfOPCKu3PtwySqJT1QAWCX08` | The same three views, one per page |
| `photos.json` | `1PLF6FxwLh5uOzUyDFQqfJVKcgWE3JE0S` | Each photo's file name, what it shows and its credit line |
| `CREDITS.md` | `15CRHwdKQ1d0gMoGthZSS6J8xIunh9N8O` | The licence rules and credits in plain words |

The 18 photographs are in the subfolder `photos` (folder ID
`1xhWZfVOOPXLu-Dm7tWNnXE4raXNysBDE`):

| File | Drive ID |
| --- | --- |
| `photos/12192396.jpg` | `1uUWsUTk5fg7lhdB5CkHDCORXm3svtSuS` |
| `photos/13259768.png` | `1UCJ9zPhFDtlRJDZ88jLoeJzQtx2HiC3G` |
| `photos/13303154.png` | `1wazLXdDR8zbcKrwexuuME4Wd-8G1eth6` |
| `photos/191943420.jpg` | `1d8RIm_PhA69PtGLSqJEmuoH2RTJ8OvZG` |
| `photos/191943423.jpg` | `1u8e4Xaqb4cIj87f8iBlmQa27c-_xikWH` |
| `photos/191943425.jpg` | `1a6fdOjo3PSt-JZKrWWuPcc1TbR8en3ps` |
| `photos/25483022.jpg` | `1dpPkRdnckGT-99IwAW6ri3gNH73ivMX3` |
| `photos/25483053.jpg` | `1FxiBNz_jz-guYJhTwiiwpekXExCH-xAI` |
| `photos/4090790.jpg` | `1ttMMAZkcf6jrd_0vVWzJsJmWfqDnyBdy` |
| `photos/4091282.jpg` | `1dLU-Mk0GQH2yEJurZYt9gVyNosGmB05A` |
| `photos/4457713.jpg` | `1sg8iyjoHCoGXKUR2nHJO43NnTSnpwhkj` |
| `photos/49917928.jpg` | `1GJLY6A6ZY792fxtPO7pyLesOC-dyM2UA` |
| `photos/6221646.jpg` | `1RjgYvyWt1urihZ9_N4JZYvFfylrS_LpW` |
| `photos/65931350.jpg` | `1Ko1okkk7dF74RVGWHNCom8McNMYxXH9A` |
| `photos/6693748.jpg` | `1RIEP7Y-fdNXKU2kvW5bbSk8FAv92lrIZ` |
| `photos/75531140.jpg` | `1Z1b3ZDMv8zQwGQOg0Xt6xOFzhC7p9lPa` |
| `photos/75531159.jpg` | `1TypeyfwLrO0YTvIjugZvdAhp-9XrBW3w` |
| `photos/91540741.jpg` | `1WOa6UGoQ0uA9Kq2EDoO11pt5mI_1IpvO` |

When you are done there should be 5 files in `show-story-design-pack/` and 18
in `show-story-design-pack/photos/`. If you have no Google Drive tools in this
session, or any download fails, stop and tell me which file. Do not carry on
without the reference, and do not substitute other images.

## The feeling

You are in the crowd. It is warm, raw and communal: open fields, long sets,
stage light through smoke, strangers with their arms in the air. The colour is
analogue film, a little sun-faded, never neon. The mood is jam band, not
grunge: generous and loose, not angry or dark.

The photographs carry all of the emotion. The interface is quiet and gets out
of their way. If a screen feels designed, it is too loud.

## What to copy from the reference

**Colour**

| Role | Value |
| --- | --- |
| Page background | `#0e0e10` |
| Raised surface (cards, tiles) | `#17171a` |
| Panel | `#131316` |
| Text | `#f2ebdd` (warm off-white, never pure white) |
| Muted text | `#b0a899` |
| Soft text | `#8d8679` |
| Hairlines | `rgba(242, 235, 221, 0.12)`, stronger `0.24` |
| The one accent | `#ff8a3d` (focus rings, link hover, the dot in the vinyl mark) |
| Favourite heart | `#ff4f6e` |
| Status dots | green `#62d394`, blue `#74b0ff`, amber `#f6b84b` |
| Topic chips | `#c0392b`, `#8e44ad`, `#2f55d4`, `#2e7d46`, `#b85c1e`, `#c2372c`, white text |

Colour comes from the photographs and the topic chips. Everything else is
near-black and off-white. No gradients on surfaces or buttons.

**Type**

- One neutral grotesque sans for everything: Helvetica Neue, falling back to
  the system sans, or Inter where neither exists.
- Headlines are bold (700), tight (`letter-spacing: -0.03em`, `line-height: 1`)
  and large: about 2.3–3.4rem on a phone, 2.8–4.2rem on desktop.
- Body is 15px at 1.5 line height. A lead sentence is 1.3rem.
- Small labels and counters are monospace, 10.5–12px, uppercase, with
  `letter-spacing: 0.14em`.
- Sentence case everywhere except those mono labels.

**Shape and spacing**

- 16px corner radius on every photo and tile. Buttons and filters are fully
  round pills.
- 16px gaps between tiles on desktop, 8px on a phone.
- Side gutters are `clamp(16px, 3.2vw, 44px)`.
- No drop shadows and no borders on photographs.

**Texture**

- A faint film grain over the page background only. Never over a photograph.

**Photographs**

- Full colour, shown as shot: never tinted, filtered, duotoned or blurred.
- Natural proportions in a masonry grid, never cropped to uniform squares.
  Two columns on a phone; three, four, then five as the screen widens.
- Nothing sits on a photo until it is hovered or tapped. Then: a dark gradient
  from the bottom with a mono badge and a short title, and a heart top right.

**Layout**

- Phone: a cover photograph runs edge to edge with the title set over its
  lower edge on a dark gradient. Below it: one meta line (icon, count, range),
  a one-sentence tagline, a "by" line with a small round vinyl mark, and one
  cream pill button. Then a single sticky row of controls. Then the grid.
- Desktop: title and details on the left, the cover as a rounded photo on the
  right, the same sticky row, the same grid.
- The first tile of the grid is not a photo. It is a heading and a stack of
  coloured topic chips.
- A photo appears once on a screen. If it is the cover, it is not in the grid.

**Controls**

- Pills are outlined by default. Selected is a cream fill (`#f2ebdd`) with
  near-black text. The primary button is the same cream pill.
- Focus ring: 2px `#ff8a3d`, 2px offset.

**Motion**

- Tiles rise 8px and fade in over 0.4s. Overlays fade in 0.2s. Nothing else
  moves. Honour reduced-motion.

**Words**

- Short, warm and plain, like a friend describing a show: "Colour, crowds and
  long jams." No exclamation marks, no marketing words, no jargon.

## The photographs

Use the 18 photos in `photos/` as the backdrop: covers, headers, empty states,
the first thing someone sees. The app's own content sits on top of them.

- Every photo you use carries its credit. `photos.json` has a ready
  `creditLine` for each; build a credits screen from it and show the credit
  wherever a photo is the main subject. One photo has required wording, noted
  in `CREDITS.md`.
- Do not edit the image files. Twelve are CC-BY-SA, and a changed file has to
  be shared under the same licence. Lay gradients and text over them in the
  interface instead.
- Do not put a recognisable performer or fan in the app icon, a store listing
  or an advert. The licence covers the photograph, not the person in it.
- Do not add stock or generated imagery. If you need a photo that is not in
  the pack, ask me.

## How I want you to work

1. Fetch the pack as described above. Open
   `vintage-concert-vibe-reference.png` first, then `detail-view.png`.
2. Read the app as it stands. Before changing anything, tell me where the
   current interface departs from the reference and the order you would fix it
   in. Wait for my answer.
3. Put the values above in the one place the app keeps its theme, and restyle
   through that. Do not scatter hex codes.
4. Start with the first screen a person sees, on a phone, and show me that
   before going further.

This is a restyle. Do not change what the app does, rename features, rewrite
what screens say beyond matching the tone above, or add dependencies for it.
Keep text over photographs at 4.5:1 contrast or better by using the gradient.

## Done means

For each main screen, a screenshot at 390px wide and one at desktop width,
placed next to the reference, with a short list of anything that still
differs and why.
