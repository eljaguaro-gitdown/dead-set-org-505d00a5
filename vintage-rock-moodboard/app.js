/* Vintage concert vibe mood board. Vanilla JS, no build step.
 *
 * Data comes from data/moodboard.js (a <script> that sets
 * window.MOODBOARD_DATA, so the page works from file://) or, failing that,
 * from data/moodboard.json over HTTP. Favorites and notes live in
 * localStorage and never leave the browser.
 */
(function () {
  "use strict";

  var STORAGE_FAVORITES = "vintage-moodboard:favorites";
  var STORAGE_NOTES = "vintage-moodboard:notes";
  var DECADE_ORDER = { "1960s": 0, "1970s": 1, "1980s": 2 };

  // The "Ideas you might love" chips. Each one filters the board to the
  // photos that fetch_moodboard.py gave that tag.
  var IDEAS = [
    { tag: "festival", label: "Festival fields", color: "#c0392b" },
    { tag: "crowd", label: "Crowd energy", color: "#8e44ad" },
    { tag: "stage", label: "On stage", color: "#2f55d4" },
    { tag: "daylight", label: "Sunlit days", color: "#2e7d46" },
    { tag: "stage-lights", label: "Stage lights", color: "#b85c1e" },
    { tag: "jam-band", label: "Jam band vibe", color: "#c2372c" },
  ];

  var state = {
    images: [],
    byId: {},
    era: "all",
    license: "all",
    idea: null,
    query: "",
    sort: "vibrancy",
    favoritesOnly: false,
    favorites: new Set(),
    notes: {},
    visible: [],
    columns: 0,
    lightbox: { open: false, list: [], index: -1, returnFocus: null },
  };

  var cards = new Map(); // image id -> { root, heart, flag }

  function $(id) { return document.getElementById(id); }

  var el = {
    grid: $("grid"),
    ideas: $("ideas"),
    ideasList: $("ideas-list"),
    cover: $("cover"),
    coverImg: $("cover-img"),
    coverCredit: $("cover-credit"),
    pinCount: $("pin-count"),
    empty: $("empty"),
    emptyTitle: $("empty-title"),
    emptyText: $("empty-text"),
    resetFilters: $("reset-filters"),
    counter: $("counter"),
    filters: $("filters"),
    filtersToggle: $("filters-toggle"),
    activeFilters: $("active-filters"),
    search: $("search"),
    eraPills: $("era-pills"),
    licensePills: $("license-pills"),
    sortToggle: $("sort-toggle"),
    favoritesOnly: $("favorites-only"),
    favCount: $("fav-count"),
    exportBox: $("export"),
    exportToggle: $("export-toggle"),
    exportMenu: $("export-menu"),
    generated: $("generated"),
    toast: $("toast"),
    lightbox: $("lightbox"),
    lbImg: $("lb-img"),
    lbPrev: $("lb-prev"),
    lbNext: $("lb-next"),
    lbClose: $("lb-close"),
    lbPosition: $("lb-position"),
    lbDecade: $("lb-decade"),
    lbLicenseBadge: $("lb-license-badge"),
    lbTitle: $("lb-title"),
    lbDescription: $("lb-description"),
    lbArtist: $("lb-artist"),
    lbEra: $("lb-era"),
    lbDimensions: $("lb-dimensions"),
    lbLicenseLink: $("lb-license-link"),
    lbCommonsLink: $("lb-commons-link"),
    lbFullLink: $("lb-full-link"),
    lbMeter: $("lb-meter"),
    lbScore: $("lb-score"),
    lbCopy: $("lb-copy"),
    lbFav: $("lb-fav"),
    lbFavLabel: $("lb-fav-label"),
    lbAttribution: $("lb-attribution"),
    lbNote: $("lb-note"),
    noteState: $("note-state"),
  };

  /* ---------- Storage ---------- */

  function readStorage(key, fallback) {
    try {
      var raw = window.localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (error) {
      return fallback;
    }
  }

  function writeStorage(key, value) {
    try {
      window.localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch (error) {
      return false;
    }
  }

  // Favorites whose photo is not in the current data set (the board was
  // re-fetched) are kept in storage, so a later fetch can bring them back.
  var orphanFavorites = [];

  function saveFavorites() {
    return writeStorage(STORAGE_FAVORITES, Array.from(state.favorites).concat(orphanFavorites));
  }

  function saveNotes() {
    return writeStorage(STORAGE_NOTES, state.notes);
  }

  /* ---------- Helpers ---------- */

  function safeUrl(value) {
    return typeof value === "string" && /^https?:\/\//i.test(value) ? value : "";
  }

  function make(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }

  var HEART_SVG =
    '<svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true"><path d="M12 20.5s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.6a4.3 4.3 0 0 1 7.5 2.7c0 5.6-7.5 10.2-7.5 10.2z"/></svg>';

  function attributionFor(image) {
    var artist = image.artist || "Unknown author";
    var license = image.licenseShortName || image.licenseBucket;
    var url = safeUrl(image.licenseUrl);
    return '"' + image.title + '" by ' + artist + ", via Wikimedia Commons, " + license +
      (url ? " (" + url + ")" : "");
  }

  var toastTimer = null;
  function toast(message) {
    el.toast.textContent = message;
    el.toast.classList.add("is-visible");
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(function () {
      el.toast.classList.remove("is-visible");
    }, 2200);
  }

  function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) {
      return navigator.clipboard.writeText(text).catch(function () {
        return legacyCopy(text);
      });
    }
    return legacyCopy(text);
  }

  // navigator.clipboard is missing on some file:// and plain-http pages.
  function legacyCopy(text) {
    return new Promise(function (resolve, reject) {
      var area = document.createElement("textarea");
      area.value = text;
      area.setAttribute("readonly", "");
      area.style.position = "fixed";
      area.style.opacity = "0";
      document.body.appendChild(area);
      area.select();
      var ok = false;
      try { ok = document.execCommand("copy"); } catch (error) { ok = false; }
      document.body.removeChild(area);
      if (ok) resolve(); else reject(new Error("copy failed"));
    });
  }

  /* ---------- Filtering and sorting ---------- */

  function matchesQuery(image, query) {
    if (!query) return true;
    var haystack = (image.title + " " + image.artist + " " + image.description).toLowerCase();
    return query.split(/\s+/).every(function (word) { return haystack.indexOf(word) !== -1; });
  }

  function compareChronological(a, b) {
    return (a.year || 0) - (b.year || 0) ||
      (DECADE_ORDER[a.decade] || 0) - (DECADE_ORDER[b.decade] || 0) ||
      String(a.dateTaken || "").localeCompare(String(b.dateTaken || "")) ||
      a.title.localeCompare(b.title);
  }

  function compareVibrancy(a, b) {
    return (b.colorScore || 0) - (a.colorScore || 0) || a.title.localeCompare(b.title);
  }

  // The cover photo is shown once, at the top of the board. It is left out
  // of the grid so that no photograph appears on the page twice.
  function gridImages() {
    return state.images.filter(function (image) { return image.id !== state.coverId; });
  }

  function computeVisible() {
    var query = state.query.trim().toLowerCase();
    var list = gridImages().filter(function (image) {
      if (state.era !== "all" && image.decade !== state.era) return false;
      if (state.license !== "all" && image.licenseBucket !== state.license) return false;
      if (state.idea && image.tags.indexOf(state.idea) === -1) return false;
      if (state.favoritesOnly && !state.favorites.has(image.id)) return false;
      return matchesQuery(image, query);
    });
    list.sort(state.sort === "chronological" ? compareChronological : compareVibrancy);
    return list;
  }

  /* ---------- Cards ---------- */

  function buildCard(image) {
    var root = make("article", "card");
    root.dataset.id = image.id;

    var open = make("button", "card-open");
    open.type = "button";
    open.setAttribute("aria-label", "Inspect: " + image.title);

    var media = make("span", "card-media");
    media.style.aspectRatio = image.width + " / " + image.height;
    var img = document.createElement("img");
    img.loading = "lazy";
    img.decoding = "async";
    img.alt = image.title;
    img.width = image.width;
    img.height = image.height;
    img.src = image.localThumb || image.thumbUrl;
    // Thumbnails are local; fall back to Commons once if a file is missing.
    img.addEventListener("error", function onError() {
      img.removeEventListener("error", onError);
      var remote = safeUrl(image.thumbUrl);
      if (remote && img.src !== remote) img.src = remote;
    });
    media.appendChild(img);
    open.appendChild(media);

    var overlay = make("span", "card-overlay");
    var badges = make("span", "card-badges");
    badges.appendChild(make("span", "badge badge-decade", image.decade));
    var license = make("span", "badge badge-license", image.licenseBucket);
    license.dataset.bucket = image.licenseBucket;
    badges.appendChild(license);
    overlay.appendChild(badges);
    overlay.appendChild(make("span", "card-title", image.title));
    open.appendChild(overlay);
    root.appendChild(open);

    var heart = make("button", "heart");
    heart.type = "button";
    heart.innerHTML = HEART_SVG;
    root.appendChild(heart);

    var flag = make("span", "note-flag", "Note");
    flag.hidden = true;
    root.appendChild(flag);

    open.addEventListener("click", function () { openLightbox(image.id, open); });
    heart.addEventListener("click", function () { toggleFavorite(image.id); });

    var card = { root: root, heart: heart, flag: flag };
    cards.set(image.id, card);
    syncCard(image.id);
    return card;
  }

  function syncCard(id) {
    var card = cards.get(id);
    if (!card) return;
    var favorite = state.favorites.has(id);
    card.heart.setAttribute("aria-pressed", String(favorite));
    card.heart.setAttribute("aria-label",
      (favorite ? "Remove from favorites: " : "Add to favorites: ") + state.byId[id].title);
    card.flag.hidden = !(state.notes[id] && state.notes[id].trim());
  }

  /* ---------- Masonry layout ---------- */

  function columnCountFor(width) {
    if (width < 700) return 2;
    if (width < 1000) return 3;
    if (width < 1400) return 4;
    return 5;
  }

  // Each card goes to the column that is currently shortest, so reading
  // order stays close to the sort order, left to right, top to bottom.
  function layoutGrid() {
    var count = columnCountFor(el.grid.clientWidth || window.innerWidth);
    state.columns = count;
    var columns = [];
    var heights = [];
    var fragment = document.createDocumentFragment();
    for (var i = 0; i < count; i++) {
      var column = make("div", "grid-column");
      columns.push(column);
      heights.push(0);
      fragment.appendChild(column);
    }
    el.grid.replaceChildren(fragment);

    // The ideas tile is the first thing in the first column, as on a pin
    // board. Measure it so the photos beside it fill in level with it.
    if (!el.ideas.hidden) {
      columns[0].appendChild(el.ideas);
      heights[0] = (el.ideas.offsetHeight + 16) / (columns[0].clientWidth || 1);
    }

    state.visible.forEach(function (image) {
      var card = cards.get(image.id) || buildCard(image);
      var target = 0;
      for (var c = 1; c < count; c++) {
        if (heights[c] < heights[target] - 0.001) target = c;
      }
      columns[target].appendChild(card.root);
      heights[target] += image.height / image.width + 0.04;
    });
  }

  /* ---------- Render ---------- */

  function setPressed(container, attribute, value) {
    container.querySelectorAll("button").forEach(function (button) {
      button.setAttribute("aria-pressed", String(button.getAttribute(attribute) === value));
    });
  }

  function render() {
    state.visible = computeVisible();
    layoutGrid();

    var total = gridImages().length;
    el.counter.innerHTML = "";
    el.counter.append("Showing ", make("b", null, String(state.visible.length)), " of ",
      make("b", null, String(total)), " images");

    setPressed(el.eraPills, "data-era", state.era);
    setPressed(el.licensePills, "data-license", state.license);
    setPressed(el.sortToggle, "data-sort", state.sort);
    el.favoritesOnly.setAttribute("aria-pressed", String(state.favoritesOnly));
    el.favCount.textContent = String(state.favorites.size);
    var active = (state.era !== "all") + (state.license !== "all") + Boolean(state.idea) +
      Boolean(state.query.trim()) + state.favoritesOnly;
    el.activeFilters.textContent = String(active);
    el.activeFilters.hidden = active === 0;

    el.ideasList.querySelectorAll("button").forEach(function (button) {
      button.setAttribute("aria-pressed", String(button.dataset.tag === state.idea));
    });
    el.ideas.classList.toggle("has-active", Boolean(state.idea));

    var nothing = state.visible.length === 0;
    el.empty.hidden = !nothing;
    if (nothing && total > 0) {
      var onlyFavorites = state.favoritesOnly && state.favorites.size === 0;
      el.emptyTitle.textContent = onlyFavorites ? "No favorites yet" : "Nothing matches";
      el.emptyText.textContent = onlyFavorites
        ? "Tap the heart on any photo to start a shortlist."
        : "Try a different era, license, idea or search term.";
      el.resetFilters.hidden = false;
    }
  }

  function resetFilters() {
    state.era = "all";
    state.license = "all";
    state.idea = null;
    state.query = "";
    state.favoritesOnly = false;
    el.search.value = "";
    render();
  }

  /* ---------- Favorites ---------- */

  function toggleFavorite(id) {
    var adding = !state.favorites.has(id);
    if (adding) state.favorites.add(id); else state.favorites.delete(id);
    if (!saveFavorites()) toast("Could not save: browser storage is unavailable");
    syncCard(id);
    el.favCount.textContent = String(state.favorites.size);
    if (state.lightbox.open) {
      syncLightboxFavorite();
    } else if (state.favoritesOnly) {
      render();
    }
  }

  /* ---------- Lightbox ---------- */

  function currentImage() {
    return state.lightbox.list[state.lightbox.index] || null;
  }

  function openLightbox(id, returnFocus) {
    // The list is frozen while the lightbox is open, so un-favoriting a
    // photo under "Favorites Only" does not pull it out from under you.
    state.lightbox.list = state.visible.slice();
    state.lightbox.index = state.lightbox.list.findIndex(function (image) { return image.id === id; });
    if (state.lightbox.index < 0) {
      // The cover is not in the grid, so it opens on its own.
      if (!state.byId[id]) return;
      state.lightbox.list = [state.byId[id]];
      state.lightbox.index = 0;
    }
    state.lightbox.open = true;
    state.lightbox.returnFocus = returnFocus || document.activeElement;
    el.lightbox.hidden = false;
    document.body.classList.add("lightbox-open");
    showLightboxImage();
    el.lbClose.focus();
  }

  function closeLightbox() {
    if (!state.lightbox.open) return;
    flushNote();
    state.lightbox.open = false;
    el.lightbox.hidden = true;
    document.body.classList.remove("lightbox-open");
    el.lbImg.removeAttribute("src");
    // Only "Favorites Only" can change what the grid shows from in here.
    if (state.favoritesOnly) render();
    var target = state.lightbox.returnFocus;
    if (target && document.contains(target)) target.focus();
  }

  function stepLightbox(delta) {
    var count = state.lightbox.list.length;
    if (count < 2) return;
    flushNote();
    state.lightbox.index = (state.lightbox.index + delta + count) % count;
    showLightboxImage();
  }

  function setLink(anchor, url, text) {
    var href = safeUrl(url);
    if (text != null) anchor.textContent = text;
    if (href) anchor.href = href; else anchor.removeAttribute("href");
  }

  function showLightboxImage() {
    var image = currentImage();
    if (!image) return;
    var list = state.lightbox.list;

    el.lbImg.alt = image.title;
    el.lbImg.onerror = function () {
      el.lbImg.onerror = null;
      var remote = safeUrl(image.thumbUrl);
      if (remote) el.lbImg.src = remote;
    };
    el.lbImg.src = image.localThumb || image.thumbUrl;

    el.lbPosition.textContent = (state.lightbox.index + 1) + " / " + list.length;
    el.lbPrev.disabled = el.lbNext.disabled = list.length < 2;

    el.lbDecade.textContent = image.decade;
    el.lbLicenseBadge.textContent = image.licenseBucket;
    el.lbLicenseBadge.dataset.bucket = image.licenseBucket;
    el.lbTitle.textContent = image.title;

    var description = (image.description || "").trim();
    el.lbDescription.textContent = description || "No description on Wikimedia Commons.";
    el.lbDescription.classList.toggle("is-empty", !description);

    el.lbArtist.textContent = image.artist || "Unknown author";
    var dated = image.dateTaken && image.dateTaken !== String(image.year) ? image.dateTaken : image.year;
    el.lbEra.textContent = image.decade + (dated ? " · " + dated : "");
    el.lbDimensions.textContent = image.width.toLocaleString() + " × " +
      image.height.toLocaleString() + " px";

    // Public-domain files often carry no licence URL; their Commons page
    // states the grounds instead.
    setLink(el.lbLicenseLink, image.licenseUrl || image.commonsPageUrl,
      image.licenseShortName || image.licenseBucket);
    setLink(el.lbCommonsLink, image.commonsPageUrl);
    setLink(el.lbFullLink, image.fullUrl);

    var score = Math.max(0, Math.min(1, image.colorScore || 0));
    el.lbMeter.style.width = Math.round(score * 100) + "%";
    el.lbScore.textContent = score.toFixed(2) + " mean saturation";

    el.lbAttribution.textContent = attributionFor(image);
    el.lbNote.value = state.notes[image.id] || "";
    el.noteState.textContent = "Saved in this browser as you type.";
    syncLightboxFavorite();
  }

  function syncLightboxFavorite() {
    var image = currentImage();
    if (!image) return;
    var favorite = state.favorites.has(image.id);
    el.lbFav.setAttribute("aria-pressed", String(favorite));
    el.lbFavLabel.textContent = favorite ? "In favorites" : "Add to favorites";
  }

  /* ---------- Notes ---------- */

  var noteTimer = null;

  function flushNote() {
    window.clearTimeout(noteTimer);
    noteTimer = null;
    var image = currentImage();
    if (!image) return;
    var text = el.lbNote.value;
    var previous = state.notes[image.id] || "";
    if (text === previous) return;
    if (text.trim()) state.notes[image.id] = text; else delete state.notes[image.id];
    el.noteState.textContent = saveNotes()
      ? "Saved."
      : "Could not save: browser storage is unavailable.";
    syncCard(image.id);
  }

  /* ---------- Export ---------- */

  function favoriteRecords() {
    return state.images
      .filter(function (image) { return state.favorites.has(image.id); })
      .sort(compareChronological)
      .map(function (image) {
        return {
          id: image.id,
          title: image.title,
          decade: image.decade,
          year: image.year || null,
          artist: image.artist || "Unknown author",
          licenseBucket: image.licenseBucket,
          licenseShortName: image.licenseShortName,
          licenseUrl: image.licenseUrl || "",
          commonsPageUrl: image.commonsPageUrl,
          fullUrl: image.fullUrl,
          width: image.width,
          height: image.height,
          attribution: attributionFor(image),
          notes: (state.notes[image.id] || "").trim(),
        };
      });
  }

  function markdownFor(records, exportedAt) {
    var lines = [
      "# Favorites and credits",
      "",
      "Vintage concert vibe mood board · exported " + exportedAt + " · " + records.length +
        (records.length === 1 ? " image" : " images"),
      "",
    ];
    records.forEach(function (record, index) {
      var license = record.licenseUrl
        ? "[" + record.licenseShortName + "](" + record.licenseUrl + ")"
        : record.licenseShortName;
      lines.push(
        "## " + (index + 1) + ". " + record.title,
        "",
        "- **Decade:** " + record.decade + (record.year ? " (" + record.year + ")" : ""),
        "- **Photographer:** " + record.artist,
        "- **License:** " + license + " · " + record.licenseBucket,
        "- **Source:** <" + record.commonsPageUrl + ">",
        "- **Full size:** <" + record.fullUrl + "> (" + record.width + " × " + record.height + " px)",
        "- **Attribution:** " + record.attribution,
        "",
        "**Notes**",
        "",
        record.notes ? record.notes.split("\n").map(function (l) { return "> " + l; }).join("\n") : "_None._",
        ""
      );
    });
    return lines.join("\n");
  }

  function download(filename, text, type) {
    var blob = new Blob([text], { type: type });
    var url = URL.createObjectURL(blob);
    var link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }

  function exportFavorites(format) {
    if (state.lightbox.open) flushNote();
    var records = favoriteRecords();
    if (!records.length) {
      toast("No favorites yet. Tap a heart to shortlist a photo.");
      return;
    }
    var exportedAt = new Date().toISOString();
    if (format === "json") {
      var payload = {
        exportedAt: exportedAt,
        source: "Wikimedia Commons",
        count: records.length,
        favorites: records,
      };
      download("favorites_credits.json", JSON.stringify(payload, null, 2) + "\n", "application/json");
    } else {
      download("favorites_credits.md", markdownFor(records, exportedAt.slice(0, 10)), "text/markdown");
    }
    toast("Exported " + records.length + (records.length === 1 ? " favorite" : " favorites"));
  }

  function setExportMenu(open) {
    el.exportMenu.hidden = !open;
    el.exportToggle.setAttribute("aria-expanded", String(open));
  }

  /* ---------- Events ---------- */

  function bindEvents() {
    el.eraPills.addEventListener("click", function (event) {
      var button = event.target.closest("button[data-era]");
      if (!button) return;
      state.era = button.dataset.era;
      render();
    });

    el.licensePills.addEventListener("click", function (event) {
      var button = event.target.closest("button[data-license]");
      if (!button) return;
      state.license = button.dataset.license;
      render();
    });

    el.sortToggle.addEventListener("click", function (event) {
      var button = event.target.closest("button[data-sort]");
      if (!button) return;
      state.sort = button.dataset.sort;
      render();
    });

    el.search.addEventListener("input", function () {
      state.query = el.search.value;
      render();
    });

    el.favoritesOnly.addEventListener("click", function () {
      state.favoritesOnly = !state.favoritesOnly;
      render();
    });

    el.resetFilters.addEventListener("click", resetFilters);

    // Phones only: the filter bar is one row until this opens it.
    el.filtersToggle.addEventListener("click", function () {
      var open = !el.filters.classList.contains("is-open");
      el.filters.classList.toggle("is-open", open);
      el.filtersToggle.setAttribute("aria-expanded", String(open));
    });

    el.ideasList.addEventListener("click", function (event) {
      var button = event.target.closest("button[data-tag]");
      if (!button) return;
      state.idea = state.idea === button.dataset.tag ? null : button.dataset.tag;
      render();
    });

    el.cover.addEventListener("click", function () {
      if (el.cover.dataset.id) openLightbox(el.cover.dataset.id, el.cover);
    });

    el.exportToggle.addEventListener("click", function () {
      setExportMenu(el.exportMenu.hidden);
    });
    el.exportMenu.addEventListener("click", function (event) {
      var button = event.target.closest("button[data-export]");
      if (!button) return;
      setExportMenu(false);
      exportFavorites(button.dataset.export);
    });
    document.addEventListener("click", function (event) {
      if (!el.exportBox.contains(event.target)) setExportMenu(false);
    });

    el.lbPrev.addEventListener("click", function () { stepLightbox(-1); });
    el.lbNext.addEventListener("click", function () { stepLightbox(1); });
    el.lbClose.addEventListener("click", closeLightbox);
    el.lightbox.addEventListener("click", function (event) {
      // A click on the dark stage, outside the photo, closes.
      if (event.target.classList.contains("lb-stage") || event.target.classList.contains("lb-figure")) {
        closeLightbox();
      }
    });

    el.lbFav.addEventListener("click", function () {
      var image = currentImage();
      if (image) toggleFavorite(image.id);
    });

    el.lbCopy.addEventListener("click", function () {
      var image = currentImage();
      if (!image) return;
      copyText(attributionFor(image)).then(
        function () { toast("Attribution copied"); },
        function () { toast("Could not copy. Select the credit line below instead."); }
      );
    });

    el.lbNote.addEventListener("input", function () {
      el.noteState.textContent = "Saving…";
      window.clearTimeout(noteTimer);
      noteTimer = window.setTimeout(flushNote, 350);
    });
    el.lbNote.addEventListener("blur", flushNote);
    window.addEventListener("pagehide", function () {
      if (state.lightbox.open) flushNote();
    });

    document.addEventListener("keydown", function (event) {
      if (event.key === "Escape") {
        if (!el.exportMenu.hidden) { setExportMenu(false); el.exportToggle.focus(); return; }
        if (state.lightbox.open) { event.preventDefault(); closeLightbox(); }
        return;
      }
      if (!state.lightbox.open) return;

      var typing = event.target === el.lbNote ||
        (event.target && /^(INPUT|TEXTAREA|SELECT)$/.test(event.target.tagName));
      if (event.key === "ArrowLeft" && !typing) { event.preventDefault(); stepLightbox(-1); }
      else if (event.key === "ArrowRight" && !typing) { event.preventDefault(); stepLightbox(1); }
      else if (event.key === "Tab") { trapFocus(event); }
    });

    var resizeTimer = null;
    window.addEventListener("resize", function () {
      window.clearTimeout(resizeTimer);
      resizeTimer = window.setTimeout(function () {
        // Always re-flow: the ideas tile changes height as the columns resize.
        layoutGrid();
      }, 120);
    });
  }

  function trapFocus(event) {
    var focusable = Array.prototype.filter.call(
      el.lightbox.querySelectorAll("button, a[href], textarea"),
      function (node) { return !node.disabled && node.offsetParent !== null; }
    );
    if (!focusable.length) return;
    var first = focusable[0];
    var last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    else if (!el.lightbox.contains(document.activeElement)) { event.preventDefault(); first.focus(); }
  }

  /* ---------- Boot ---------- */

  function loadData() {
    if (window.MOODBOARD_DATA) return Promise.resolve(window.MOODBOARD_DATA);
    return fetch("data/moodboard.json").then(function (response) {
      if (!response.ok) throw new Error("HTTP " + response.status);
      return response.json();
    });
  }

  function normalise(data) {
    var list = Array.isArray(data) ? data : (data && data.images) || [];
    return list.filter(function (image) {
      return image && image.id && image.width > 0 && image.height > 0;
    }).map(function (image) {
      return Object.assign({}, image, {
        title: String(image.title || "Untitled"),
        artist: String(image.artist || ""),
        description: String(image.description || ""),
        tags: Array.isArray(image.tags) ? image.tags : [],
      });
    });
  }

  function buildIdeas() {
    el.ideasList.replaceChildren();
    IDEAS.forEach(function (idea) {
      var count = gridImages().filter(function (image) {
        return image.tags.indexOf(idea.tag) !== -1;
      }).length;
      if (!count) return; // an idea with no photos behind it is a dead end
      var button = make("button", "idea");
      button.type = "button";
      button.dataset.tag = idea.tag;
      button.style.setProperty("--idea", idea.color);
      button.setAttribute("aria-pressed", "false");
      button.append(idea.label, make("small", null, String(count)));
      el.ideasList.appendChild(button);
    });
    el.ideas.hidden = !el.ideasList.children.length;
  }

  function setCover(coverId) {
    var image = state.byId[coverId] || state.images.slice().sort(compareVibrancy)[0];
    if (!image) return;
    state.coverId = image.id;
    el.cover.dataset.id = image.id;
    el.cover.hidden = false;
    el.coverImg.alt = image.title;
    el.coverImg.onerror = function () {
      el.coverImg.onerror = null;
      var remote = safeUrl(image.thumbUrl);
      if (remote) el.coverImg.src = remote;
    };
    el.coverImg.src = image.localThumb || image.thumbUrl;
    el.coverCredit.textContent = "Cover: " + (image.artist || "Unknown author") + " · " +
      (image.licenseShortName || image.licenseBucket);
  }

  function showLoadFailure() {
    el.counter.textContent = "No images loaded";
    el.pinCount.textContent = "0 Pins";
    el.grid.hidden = true;
    el.empty.hidden = false;
    el.resetFilters.hidden = true;
    el.emptyTitle.textContent = "The board is empty";
    el.emptyText.textContent = "";
    el.emptyText.append("Run ", make("code", null, "python3 fetch_moodboard.py"),
      " to collect the photographs, then reload this page.");
  }

  function start(data) {
    state.images = normalise(data);
    state.images.forEach(function (image) { state.byId[image.id] = image; });
    if (!state.images.length) { showLoadFailure(); return; }

    var known = function (id) { return Object.prototype.hasOwnProperty.call(state.byId, id); };
    var storedFavorites = readStorage(STORAGE_FAVORITES, []);
    if (!Array.isArray(storedFavorites)) storedFavorites = [];
    state.favorites = new Set(storedFavorites.filter(known));
    orphanFavorites = storedFavorites.filter(function (id) { return !known(id); });
    var storedNotes = readStorage(STORAGE_NOTES, {});
    state.notes = storedNotes && typeof storedNotes === "object" && !Array.isArray(storedNotes)
      ? storedNotes : {};

    setCover(data && data.coverId);
    buildIdeas();
    var pins = gridImages().length;
    el.pinCount.textContent = pins + (pins === 1 ? " Pin" : " Pins");

    if (data && data.generatedAt) {
      el.generated.textContent = "Collected " + String(data.generatedAt).slice(0, 10) + ".";
    }
    render();
  }

  bindEvents();
  loadData().then(start, showLoadFailure);
})();
