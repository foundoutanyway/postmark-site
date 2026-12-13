// landing-hero.mjs — the signed-out landing's top background: the five newest pictured public Sparks, dimmed, in turn (UI-88).
//
// Darko, 13 December: "can we hotfix the landing page to for the top background to cycle through the 5 most recent spark images, dimmed, instead
// of just the postmark default". Wright's answers, as built here:
//
//   WHICH      the Sparks the signed-out /sparks/ gallery shows (sparks.mjs § galleryEntries: the public register's own rows, never an event read's)
//              that have a picture the gallery would draw (calendar.mjs § pictureOf), newest ACCEPTANCE first: the producer's `accepted_window`
//              (the mark's locked window), highest first; within one window the register's own order. A Spark whose window is not served has no
//              known recency and is not counted among the newest. Never slug order, never the authored experience time.
//   NONE       an unread register is UNAVAILABLE, not empty: null, and the hero keeps the Postmark default. Fewer than five: those there are.
//   SIZE       the gallery's own picture URL, as the gallery draws it (Facet's choice C, 13 December). The media door mints no copy larger
//              than 256×286 (Office src/media.mjs THUMB_VARIANTS), and the pictures the five newest hang are uploads already 1024 to 1600 px
//              wide; what the hero spends instead is WHEN it fetches (below): never before the page has loaded, never two at once.
//   WHEN       the default is the hero's own CSS background and stays until a Spark picture has LOADED; a picture that fails is skipped, never
//              faded to. Nothing is asked for before the page has loaded, and then one picture at a time: the first, then each next one while the
//              one before is showing. One usable picture: no timer at all.
//   MOTION     a slow crossfade (the CSS, HERO_FADE_MS) every HERO_HOLD_MS. Reduced motion: one loaded picture, no fade, no timer, followed live
//              when the reader changes the setting with the page open.
//   CREDIT     each picture's credit (its Spark's title, linking to the Spark's page, and its maker as the site's ResidentMention, as the Spark's
//              own page names its maker: no raw household id) is drawn by
//              the build; this module only says which one is on. The default has none.
//
// Pure: no JSON imports. `heroSparks` runs at build (town/pages/index.astro); `heroRotation` is the timing, with its clock, loader and media
// query handed in, so the suite (test/landing-hero.test.mjs) drives it with fakes; `mountHeroSparks` wires it to the page's own elements.

/** How many pictures the hero turns through (Darko: "the 5 most recent"). */
export const HERO_SPARKS = 5;
/** How long each picture stays, fade included (ms): several seconds, a reading pace. */
export const HERO_HOLD_MS = 9000;
/** The crossfade's length (ms); visitor-landing.css § the hero's Sparks carries the same 2.4s. */
export const HERO_FADE_MS = 2400;

const isObj = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
const text = (v) => (typeof v === "string" && v.trim() ? v.trim() : null);

/**
 * The hero's pictures, newest acceptance first, or null when the public register was not read (keep the default).
 *   gallery    sparks.mjs galleryEntries(...) — `{ registerOk, entries }`, the /sparks/ grid's own rows
 *   pictureOf  calendar.mjs pictureOf — the picture the gallery draws, or null; the hero shows that very URL
 *   hrefOf     sparks.mjs sparkHref — the Spark's own page
 * Each: `{ id, title, by, src, href }`. The five newest SPARKS: two Sparks that hang the same picture are two Sparks, each with its own credit
 * (the gallery's one de-duplication is by id, in galleryEntries; there is no second one by picture).
 */
export function heroSparks(gallery, { pictureOf, hrefOf, n = HERO_SPARKS } = {}) {
  if (!gallery?.registerOk || !Array.isArray(gallery.entries)) return null;
  const rows = [];
  gallery.entries.forEach((e, order) => {
    const s = e?.spark;
    const src = isObj(s) ? pictureOf(s)?.src ?? null : null;
    const win = s?.accepted_window;
    if (!src || typeof win !== "number" || !Number.isFinite(win)) return;
    rows.push({ s, src, win, order });
  });
  rows.sort((a, b) => b.win - a.win || a.order - b.order);
  return rows.slice(0, n).map(({ s, src }) => ({ id: s.id, title: text(s.body), by: text(s.credit?.by), src, href: hrefOf(s.id) }));
}

/**
 * The timing. Nothing happens until `start()` (the page calls it once the page has loaded). Then candidates are loaded IN ORDER, one at a time,
 * until one loads: that one is shown (the default stays until then, and for good if none loads). With motion allowed, the next loadable one is
 * fetched while it shows and takes over `holdMs` after it came on; a held hero (a reader's focus or pointer on the credit) waits to be let go.
 *   count      how many candidates
 *   load(i)    Promise<boolean>: candidate i loaded (true) or failed (false)
 *   show(i)    put candidate i on (its frame and its credit), every other off
 *   reduced    a MediaQueryList for (prefers-reduced-motion: reduce): `.matches`, and "change" events
 *   schedule/cancel/now   setTimeout, clearTimeout, Date.now (the suite hands in a fake clock)
 * Returns `{ start, hold, dispose, state }`.
 */
export function heroRotation({ count, load, show, reduced, schedule = setTimeout, cancel = clearTimeout, now = Date.now, holdMs = HERO_HOLD_MS }) {
  const status = Array.from({ length: count }, () => "idle"); // idle | loading | ok | failed
  const loading = new Map();
  let current = -1, shownAt = 0, timer = null, alive = true, started = false, held = false, waiting = -1, epoch = 0;
  const still = () => reduced?.matches === true;

  function ensure(i) {
    if (status[i] === "ok") return Promise.resolve(true);
    if (status[i] === "failed") return Promise.resolve(false);
    if (loading.has(i)) return loading.get(i);
    status[i] = "loading";
    const p = Promise.resolve().then(() => load(i)).then((ok) => ok === true, () => false).then((ok) => {
      loading.delete(i);
      if (status[i] === "loading") status[i] = ok ? "ok" : "failed";
      return ok;
    });
    loading.set(i, p);
    return p;
  }

  function put(i) {
    current = i; shownAt = now(); waiting = -1;
    show(i);
    advance();
  }

  // the next loadable candidate after the one on, fetched one at a time; none but the one on: no timer
  async function advance() {
    const mine = ++epoch;
    if (timer !== null) { cancel(timer); timer = null; }
    if (!alive || still() || current < 0 || count < 2) return;
    for (let k = 1; k < count; k++) {
      const j = (current + k) % count;
      const ok = await ensure(j);
      if (!alive || mine !== epoch || still()) return;
      if (!ok) continue;
      timer = schedule(() => { timer = null; if (!alive || mine !== epoch || still()) return; if (held) waiting = j; else put(j); }, Math.max(0, holdMs - (now() - shownAt)));
      return;
    }
  }

  async function start() {
    if (started || !alive) return;
    started = true;
    for (let i = 0; i < count; i++) {
      const ok = await ensure(i);
      if (!alive) return;
      if (ok) { put(i); return; }
    }
  }

  // the reader changed the setting with the page open: reduced stops on the picture that is on; allowed again resumes from it
  const onChange = () => { if (!alive) return; if (still()) { epoch++; if (timer !== null) { cancel(timer); timer = null; } waiting = -1; } else if (current >= 0) advance(); };
  reduced?.addEventListener?.("change", onChange);

  return {
    start,
    hold(on) {
      held = !!on;
      if (!held && waiting >= 0 && alive && !still()) put(waiting);
    },
    dispose() {
      alive = false; epoch++;
      if (timer !== null) { cancel(timer); timer = null; }
      reduced?.removeEventListener?.("change", onChange);
    },
    state: () => ({ current, status: [...status], timer: timer !== null, held, alive }),
  };
}

/**
 * The page's wiring: `[data-hero-sparks]` holds one `[data-hero-spark]` frame per candidate (an empty <img data-src>, so nothing is fetched by
 * the markup) and `[data-hero-credit]` one credit each, hidden. A frame's picture is given its `src` only once the browser has loaded it.
 * Returns the rotation (or null when there are no frames), started at the window's load; disposed on `pagehide`, restarted on a page restored
 * from the back-forward cache.
 */
export function mountHeroSparks(doc, win) {
  const box = doc.querySelector("[data-hero-sparks]");
  if (!box) return null;
  const frames = [...box.querySelectorAll("[data-hero-spark]")];
  if (!frames.length) return null;
  const credits = [...doc.querySelectorAll("[data-hero-credit]")];
  const creditBox = doc.querySelector("[data-hero-credits]");
  const reduced = win.matchMedia("(prefers-reduced-motion: reduce)");
  let probes = [];

  const load = (i) => new Promise((ok) => {
    const img = frames[i].querySelector("img");
    const src = img?.dataset.src;
    if (!src) return ok(false);
    const probe = new win.Image();
    probes.push(probe);
    probe.decoding = "async";
    probe.onload = () => {
      const done = () => { img.src = src; ok(true); };
      probe.decode ? probe.decode().then(done, () => ok(false)) : done();
    };
    probe.onerror = () => ok(false);
    probe.src = src;
  });
  const show = (i) => {
    frames.forEach((f, k) => f.classList.toggle("on", k === i));
    credits.forEach((c, k) => { c.hidden = k !== i; });
    box.dataset.on = String(i);
  };

  // a signed-in reader has this landing in the document but not drawn (town/pages/index.astro: html[data-lens] .pm-landing { display: none }):
  // nothing is fetched for them, and signing in or out on the page stops or begins the turn
  const signedIn = () => doc.documentElement.hasAttribute("data-lens");
  let rot = null;
  // the credit is held while the reader's focus is in it OR their pointer is over it, and let go only when both have gone: two conditions,
  // never one shared switch (a pointer leaving must not turn the picture away from a link that still has focus, nor focus leaving from a pointer)
  let focused = false, pointed = false;
  const apply = () => rot?.hold(focused || pointed);
  const onFocusIn = () => { focused = true; apply(); };
  const onFocusOut = (e) => { if (!creditBox?.contains(e.relatedTarget)) { focused = false; apply(); } }; // focus moving within the credit keeps it
  const onPointerEnter = () => { pointed = true; apply(); };
  const onPointerLeave = () => { pointed = false; apply(); };
  const onLoad = () => rot?.start();
  const begin = () => {
    if (rot || signedIn()) return;
    rot = heroRotation({ count: frames.length, load, show, reduced, schedule: win.setTimeout.bind(win), cancel: win.clearTimeout.bind(win) });
    if (focused || pointed) rot.hold(true);
    if (doc.readyState === "complete") rot.start();
    else win.addEventListener("load", onLoad, { once: true });
  };
  const end = () => {
    win.removeEventListener("load", onLoad);
    rot?.dispose();
    rot = null;
    for (const p of probes) { p.onload = null; p.onerror = null; }
    probes = [];
  };
  const lens = typeof win.MutationObserver === "function" ? new win.MutationObserver(() => (signedIn() ? end() : begin())) : null;
  const watch = () => lens?.observe(doc.documentElement, { attributes: true, attributeFilter: ["data-lens"] });
  if (creditBox) {
    creditBox.addEventListener("focusin", onFocusIn);
    creditBox.addEventListener("focusout", onFocusOut);
    creditBox.addEventListener("pointerenter", onPointerEnter);
    creditBox.addEventListener("pointerleave", onPointerLeave);
  }
  win.addEventListener("pagehide", () => { end(); lens?.disconnect(); });
  win.addEventListener("pageshow", (e) => { if (e.persisted) { end(); watch(); begin(); } });
  watch();
  begin();
  return { get rotation() { return rot; }, dispose: () => { end(); lens?.disconnect(); } };
}
