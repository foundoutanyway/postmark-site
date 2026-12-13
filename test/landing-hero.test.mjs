// landing-hero.test.mjs — the signed-out landing's top background turns through the five newest pictured public Sparks, dimmed (UI-88).
//
// Darko, 13 December: "can we hotfix the landing page to for the top background to cycle through the 5 most recent spark images, dimmed, instead
// of just the postmark default". Every Spark, maker and picture here is INVENTED. The fixtures are ordered so that no wrong selector passes by
// accident: the register's order, the slugs, the titles and the authored experience times all run AGAINST acceptance order.
//
//   node --test test/landing-hero.test.mjs
//
// The rendered page (pictures, contrast, the credit on bright art) is the PR's pictures; this suite is the choice, the timing and the wiring.

import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { pictureOf } from "../src/lib/calendar.mjs";
import { galleryEntries, sparkHref } from "../src/lib/sparks.mjs";
import { townMediaCopy } from "../src/lib/media-door.mjs";
import { HERO_COPY, HERO_SPARKS, HERO_HOLD_MS, heroSparks, heroRotation, mountHeroSparks } from "../src/lib/landing-hero.mjs";

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
// an invented picture at the town's media door, in the door's own shape (media/<household>/<sha256>.<ext>), and the -256 copy the door mints beside it
const sha = (n) => String(n).padStart(64, "0");
const pic = (n, ext = "jpg") => `https://media.postmark.town/media/fixture-house/${sha(n)}.${ext}`;
const copy = (n, ext = "jpg") => `https://media.postmark.town/media/fixture-house/${sha(n)}-256.${ext}`;
// one register Spark: `w` its acceptance window; slug, title and experience time chosen to sort the OTHER way
const S = (slug, w, extra = {}) => ({ id: `fixture-house/${slug}`, credit: { by: `maker-${slug}`, household: "Fixture House" }, body: `Title ${slug}`, accepted: true,
  ...(w === undefined ? {} : { accepted_window: w }), picture: pic(w ?? 0), experienced_at: `2026-0${(w ?? 1) % 9 + 1}-01T00:00:00Z`, ...extra });
const choose = (sparksData, calendar = null, events = null) => heroSparks(galleryEntries(calendar, events, sparksData), { pictureOf, copyOf: townMediaCopy, hrefOf: sparkHref });
const ok = (sparks) => ({ read: "ok", note: null, count: sparks.length, sparks });

// an event read that carries Sparks the register does not (the gallery's union detail coverage): the calendar's one ended event, and its one-event
// read's evidence with them (calendar.mjs § eventForPage lays `events.evidence[id].event` over the list's view)
const eventCarrying = (sparks) => {
  const ev = { id: "fixture-host/fixture-supper", title: "Fixture supper", host: "fixture-host", starts_at: "2026-12-01T18:00:00Z", ends_at: "2026-12-01T20:00:00Z" };
  return { calendar: { as_of: "2026-12-13T00:00:00Z", ended: [ev] }, events: { evidence: { [ev.id]: { read: "ok", event: { evidence: { sparks, gallery: { sparks: [] } } } } } } };
};

test("UI-88 · the five NEWEST by acceptance window, whatever the register's order, slugs, titles or experience times say", () => {
  // register order: oldest first; the slugs (and so the titles) scrambled against the windows; the experience times another order again
  const reg = [S("c-oldest", 301), S("z", 302), S("q", 340), S("a", 355), S("x", 360), S("b", 362), S("m-newest", 368)];
  const got = choose(ok(reg));
  assert.deepEqual(got.map((h) => h.id.split("/")[1]), ["m-newest", "b", "x", "a", "q"], "acceptance window, highest first");
  assert.equal(got.length, HERO_SPARKS);
  // what a wrong selector would have picked instead: none of these orders gives the same five in the same order
  const ids = (xs) => xs.slice(0, 5).map((s) => s.id);
  const wrongs = {
    "slug, descending": ids([...reg].sort((x, y) => y.id.localeCompare(x.id))),
    "slug, ascending": ids([...reg].sort((x, y) => x.id.localeCompare(y.id))),
    "title, descending": ids([...reg].sort((x, y) => y.body.localeCompare(x.body))),
    "experience time, newest first": ids([...reg].sort((x, y) => y.experienced_at.localeCompare(x.experienced_at))),
    "the register's order": ids(reg),
    "the register's order, reversed": ids([...reg].reverse().slice(1)),
  };
  for (const [name, wrong] of Object.entries(wrongs)) assert.notDeepEqual(got.map((h) => h.id), wrong, `${name} would not give these five in this order`);
  // each carries its own credit, title, picture and page
  assert.deepEqual(got[0], { id: "fixture-house/m-newest", title: "Title m-newest", by: "maker-m-newest", household: "Fixture House", src: copy(368), href: "/sparks/fixture-house/m-newest/" });
});

test("UI-88 · PRIVACY: only the public gallery's own rows; a newer Spark carried only by an event read (hidden, held, a room's) is never chosen", () => {
  const reg = [S("p1", 330), S("p2", 331), S("p3", 332), S("p4", 333), S("p5", 334), S("p6", 335)];
  const hidden = { ...S("hidden-held", 399), id: "elsewhere/hidden-held" }; // the newest of all, but not in the anonymous register
  const { calendar, events } = eventCarrying([hidden]);
  // control: the event read really serves it, and the gallery's union coverage (detail pages) really has it
  const all = galleryEntries(calendar, events, { read: "unavailable", sparks: [] }).entries.map((e) => e.id);
  assert.ok(all.includes("elsewhere/hidden-held"), "control: the fixture's event read carries the hidden Spark");
  const got = choose(ok(reg), calendar, events);
  assert.equal(got.some((h) => h.id === "elsewhere/hidden-held"), false, "the hero never shows what the public gallery does not");
  assert.deepEqual(got.map((h) => h.id.split("/")[1]), ["p6", "p5", "p4", "p3", "p2"]);
  // the page wires the gallery's own selection, never the union
  const page = read("town/pages/index.astro");
  assert.match(page, /hero: heroSparks\(galleryEntries\(calendar, eventsData, sparksData\), \{ pictureOf: sparkPictureOf, copyOf: townMediaCopy, hrefOf: sparkHref \}\)/);
  assert.doesNotMatch(page, /collectSparks/, "the front page does not call the union");
  assert.match(read("town/pages/sparks/index.astro"), /const \{ registerOk, entries \} = galleryEntries\(calendar, eventsData, sparksData\);/, "the gallery reads the very same rows");
});

test("UI-88 · newer but NOT eligible: refused/pending references, no picture, an unsafe picture, an id with no page, no known window", () => {
  const reg = [
    S("older-1", 310), S("older-2", 311),
    { ...S("refused", 390), accepted: false, status: "refused" },        // a reference, not a Spark
    { ...S("unpictured", 389), picture: undefined },                       // no picture
    { ...S("unsafe-pic", 388), picture: "http://plain.example.invalid/x.jpg" }, // not https and not the site's: the gallery draws none
    { ...S("script-pic", 387), picture: "javascript:alert(1)" },
    { ...S("bad-id", 386), id: "fixture-house/../escape" },               // no page can be built for it
    S("no-window", undefined),                                             // recency unknown: not among the newest
    { ...S("nan-window", 385), accepted_window: Number.NaN },
  ];
  const got = choose(ok(reg));
  assert.deepEqual(got.map((h) => h.id.split("/")[1]), ["older-2", "older-1"], "only the two eligible ones, newest first");
});

test("UI-88 · duplicates: the register's first view of an id wins (as the gallery's), and one picture is shown once", () => {
  const first = { ...S("twin", 340), picture: undefined };
  const second = { ...S("twin", 399) }; // a later copy of the same id with a picture and a newer window: the gallery draws the first, unpictured
  const shared = [S("same-a", 350, { picture: pic(1) }), S("same-b", 349, { picture: pic(1) })];
  const got = choose(ok([first, second, ...shared, S("other", 300)]));
  assert.deepEqual(got.map((h) => h.id.split("/")[1]), ["same-a", "other"], "the twin is the gallery's unpictured first view; the shared picture once, the newer Spark's");
});

test("UI-88 · SIZE: the hero shows the door's own -256 copy, never the full upload; a picture with no derivable copy is not a candidate", () => {
  const reg = [
    S("jpg", 360), S("webp", 359, { picture: pic(359, "webp") }), S("png", 358, { picture: pic(358, "png") }),
    S("svg", 370, { picture: pic(370, "svg") }),                                                  // a vector: the door mints no copy
    S("rooted", 369, { picture: "/hero/fixture.jpg" }),                                         // the site's own path: no door copy to name
    S("other-host", 368, { picture: "https://elsewhere.example.invalid/media/fixture-house/" + sha(368) + ".jpg" }),
    S("query", 367, { picture: pic(367) + "?w=1600" }),                                         // a query is never guessed through
    S("not-addressed", 366, { picture: "https://media.postmark.town/media/fixture-house/holiday.jpg" }), // not a content address
    { ...S("object-pic", 357), picture: { url: pic(357), alt: "a fixture picture" } },           // the gallery's object form is the same picture
  ];
  const got = choose(ok(reg));
  assert.deepEqual(got.map((h) => h.id.split("/")[1]), ["jpg", "webp", "png", "object-pic"], "only pictures the door has a copy of, newest first");
  assert.deepEqual(got.map((h) => h.src), [copy(360), copy(359, "webp"), copy(358, "png"), copy(357)], "each the -256 copy, in its own format");
  assert.ok(got.every((h) => /-256\.(jpg|png|webp)$/.test(h.src)), "no full upload");
  assert.equal(HERO_COPY, 256);
  // the derivation itself (Office src/media.mjs thumbObjectKey: media/<household>/<sha>-<size>.<ext>, sizes 96 and 256, rasters only)
  assert.equal(townMediaCopy(pic(1), 96), "https://media.postmark.town/media/fixture-house/" + sha(1) + "-96.jpg");
  for (const [v, size] of [[pic(1), 1600], [pic(1, "gif"), 256], [pic(1, "JPG"), 256], [pic(1).replace("https:", "http:"), 256], [pic(1).replace(".town/", ".town:8443/"), 256],
    [pic(1) + "#x", 256], ["https://media.postmark.town/media/" + sha(1) + ".jpg", 256], [copy(1), 256], [null, 256], ["", 256]]) {
    assert.equal(townMediaCopy(v, size), null, `${v} at ${size}: no copy named`);
  }
});

test("UI-88 · within one window, the register's own order; fewer than five shows those there are; none is a known empty list", () => {
  const got = choose(ok([S("z-first", 350, { picture: pic(11) }), S("a-second", 350, { picture: pic(12) }), S("m", 349)]));
  assert.deepEqual(got.map((h) => h.id.split("/")[1]), ["z-first", "a-second", "m"], "a tie keeps the register's order, deterministically");
  assert.deepEqual(choose(ok([{ ...S("plain", 360), picture: null }])), [], "read, nothing pictured: an empty list (the default stays)");
  assert.deepEqual(choose(ok([])), []);
});

test("UI-88 · an UNAVAILABLE register is not an empty one: null, whatever the event reads carry", () => {
  const { calendar, events } = eventCarrying([S("event-only", 399)]);
  for (const sd of [{ read: "unavailable", sparks: [] }, { read: "absent", count: 0, sparks: [] }, { read: "ok", sparks: null }, null, undefined]) {
    assert.equal(choose(sd, calendar, events), null, `${JSON.stringify(sd)}: unavailable, so the default stays`);
  }
  // the committed snapshot is the absent register: a local build keeps the default
  assert.equal(choose(JSON.parse(read("src/data/postmark/sparks.json"))), null);
});

// ── the timing ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
function clock() {
  let t = 0, seq = 0;
  const timers = new Map();
  return {
    now: () => t,
    schedule: (fn, ms) => { const id = ++seq; timers.set(id, { at: t + ms, fn }); return id; },
    cancel: (id) => { timers.delete(id); },
    pending: () => timers.size,
    async tick(ms) {
      const end = t + ms;
      for (;;) {
        await settle();
        const due = [...timers.entries()].filter(([, v]) => v.at <= end).sort((a, b) => a[1].at - b[1].at)[0];
        if (!due) break;
        timers.delete(due[0]); t = due[1].at; due[1].fn();
      }
      t = end; await settle();
    },
  };
}
const settle = async () => { for (let i = 0; i < 20; i++) await new Promise((r) => setImmediate(r)); };
function mq(matches = false) {
  const ls = new Set();
  return { get matches() { return matches; }, addEventListener: (_, f) => ls.add(f), removeEventListener: (_, f) => ls.delete(f), set(v) { matches = v; ls.forEach((f) => f()); }, listeners: () => ls.size };
}
/** A loader whose answers the test gives: `answer(i, true|false)`; records each ask and how many are in flight at once. */
function loader() {
  const asks = [], open = new Map();
  let inFlight = 0, most = 0;
  return {
    asks, most: () => most,
    load: (i) => new Promise((ok) => { asks.push(i); inFlight++; most = Math.max(most, inFlight); open.set(i, (v) => { inFlight--; ok(v); }); }),
    async answer(i, v) { await settle(); assert.ok(open.has(i), `candidate ${i} was asked for`); const f = open.get(i); open.delete(i); f(v); await settle(); },
    asked: (i) => open.has(i),
  };
}
function rig({ count = 5, reduced = false } = {}) {
  const c = clock(), L = loader(), m = mq(reduced), shown = [];
  const rot = heroRotation({ count, load: L.load, show: (i) => shown.push(i), reduced: m, schedule: c.schedule, cancel: c.cancel, now: c.now });
  return { c, L, m, shown, rot };
}

test("UI-88 · nothing is asked for before the page has loaded; then ONE at a time, and the default stays until a picture has loaded", async () => {
  const { c, L, shown, rot } = rig();
  await c.tick(60_000);
  assert.deepEqual(L.asks, [], "no request before start (the page's load event)");
  rot.start(); await settle();
  assert.deepEqual(L.asks, [0], "the first only");
  await c.tick(30_000);
  assert.deepEqual(shown, [], "not loaded yet: the default stays, nothing fades in");
  await L.answer(0, true);
  assert.deepEqual(shown, [0], "loaded: on");
  assert.deepEqual(L.asks, [0, 1], "the next one is fetched while the first shows");
  await L.answer(1, true);
  await c.tick(HERO_HOLD_MS - 1);
  assert.deepEqual(shown, [0], "several seconds per picture");
  await c.tick(1);
  assert.deepEqual(shown, [0, 1]);
  for (const i of [2, 3, 4]) { await L.answer(i, true); await c.tick(HERO_HOLD_MS); }
  assert.deepEqual(shown, [0, 1, 2, 3, 4]);
  await c.tick(HERO_HOLD_MS);
  assert.deepEqual(shown, [0, 1, 2, 3, 4, 0], "round again, from what is already loaded");
  assert.equal(L.asks.length, 5, "each picture asked for once");
  assert.equal(L.most(), 1, "never two pictures in flight at once");
});

test("UI-88 · a failed picture is never shown: the first fails, a later one fails, the next good one takes over; none good keeps the default", async () => {
  {
    const { c, L, shown, rot } = rig();
    rot.start();
    await L.answer(0, false);
    assert.deepEqual(shown, [], "the first failed: still the default");
    await L.answer(1, true);
    assert.deepEqual(shown, [1], "the next good one comes on");
    await L.answer(2, false); // fails while 1 shows
    await L.answer(3, true);
    await c.tick(HERO_HOLD_MS);
    assert.deepEqual(shown, [1, 3], "the failed one is skipped, never faded to");
    await L.answer(4, false);
    await c.tick(HERO_HOLD_MS);
    assert.deepEqual(shown, [1, 3, 1], "round again among the good ones only");
    assert.deepEqual(rot.state().status, ["failed", "ok", "failed", "ok", "failed"]);
  }
  {
    const { c, L, shown, rot } = rig({ count: 3 });
    rot.start();
    for (const i of [0, 1, 2]) await L.answer(i, false);
    await c.tick(60_000);
    assert.deepEqual(shown, [], "none could be shown: the default stays");
    assert.equal(c.pending(), 0, "and no timer runs");
  }
});

test("UI-88 · ONE usable picture needs no timer (one candidate, or every other failed)", async () => {
  {
    const { c, L, shown, rot } = rig({ count: 1 });
    rot.start(); await L.answer(0, true);
    assert.deepEqual(shown, [0]); assert.equal(c.pending(), 0, "one candidate: no timer");
  }
  {
    const { c, L, shown, rot } = rig({ count: 3 });
    rot.start(); await L.answer(0, true); await L.answer(1, false); await L.answer(2, false);
    assert.deepEqual(shown, [0]); assert.equal(c.pending(), 0, "the others failed: no timer");
    await c.tick(60_000); assert.deepEqual(shown, [0]);
  }
});

test("UI-88 · a slow next picture: the one on stays until it has loaded, then it comes on at once", async () => {
  const { c, L, shown, rot } = rig({ count: 2 });
  rot.start(); await L.answer(0, true);
  await c.tick(HERO_HOLD_MS * 3);
  assert.deepEqual(shown, [0], "the next is not loaded: no fade to an unloaded frame");
  await L.answer(1, true);
  await c.tick(0);
  assert.deepEqual(shown, [0, 1], "loaded after its time: on now");
});

test("UI-88 · REDUCED MOTION: one loaded picture, no turning, no other request; followed live when the reader changes it", async () => {
  const { c, L, m, shown, rot } = rig({ reduced: true });
  rot.start(); await L.answer(0, true);
  assert.deepEqual(shown, [0], "one picture");
  assert.deepEqual(L.asks, [0], "no other picture is fetched");
  assert.equal(c.pending(), 0, "no timer");
  await c.tick(HERO_HOLD_MS * 5);
  assert.deepEqual(shown, [0], "never turns");
  m.set(false); // allowed, with the page open
  await L.answer(1, true);
  await c.tick(HERO_HOLD_MS);
  assert.deepEqual(shown, [0, 1], "allowed again: it turns");
  await L.answer(2, true);
  m.set(true); // reduced, with the page open, while the next was ready
  await c.tick(HERO_HOLD_MS * 5);
  assert.deepEqual(shown, [0, 1], "reduced again: it stops on the picture that is on");
  assert.equal(c.pending(), 0);
});

test("UI-88 · reduced motion with a failing first picture still shows the first that loads, and only it", async () => {
  const { c, L, shown, rot } = rig({ reduced: true });
  rot.start(); await L.answer(0, false); await L.answer(1, true);
  assert.deepEqual(shown, [1]); assert.deepEqual(L.asks, [0, 1]); assert.equal(c.pending(), 0);
});

test("UI-88 · a reader on the credit holds the picture (and its credit) until they leave", async () => {
  const { c, L, shown, rot } = rig({ count: 2 });
  rot.start(); await L.answer(0, true); await L.answer(1, true);
  rot.hold(true);
  await c.tick(HERO_HOLD_MS * 3);
  assert.deepEqual(shown, [0], "held: no change under the reader's focus or pointer");
  rot.hold(false);
  assert.deepEqual(shown, [0, 1], "let go: the waiting picture comes on");
});

test("UI-88 · DISPOSAL leaves no timer and no listener, and a late answer shows nothing", async () => {
  const { c, L, m, shown, rot } = rig();
  rot.start(); await L.answer(0, true);
  await L.answer(1, true);
  assert.equal(c.pending(), 1, "control: a timer was running");
  assert.equal(m.listeners(), 1, "control: the media query was followed");
  rot.dispose();
  assert.equal(c.pending(), 0, "no timer left");
  assert.equal(m.listeners(), 0, "no listener left");
  await c.tick(HERO_HOLD_MS * 3);
  assert.deepEqual(shown, [0]);
  const r2 = rig(); r2.rot.start(); await settle(); r2.rot.dispose(); await r2.L.answer(0, true);
  assert.deepEqual(r2.shown, [], "a picture that loads after disposal is not shown");
});

// ── the wiring, on a small stand-in for the page ──────────────────────────────────────────────────────────────────────────────────────────────
function page({ n = 3, signedIn = false, ready = "complete", reduced = false } = {}) {
  const c = clock(), m = mq(reduced);
  const el = (attrs = {}) => {
    const ls = {};
    const cls = new Set();
    return { ...attrs, dataset: { ...(attrs.dataset ?? {}) }, hidden: attrs.hidden ?? false, classList: { toggle: (k, on) => (on ? cls.add(k) : cls.delete(k)), contains: (k) => cls.has(k) },
      addEventListener: (t, f) => { (ls[t] ??= new Set()).add(f); }, removeEventListener: (t, f) => ls[t]?.delete(f), fire: (t, e = {}) => ls[t]?.forEach((f) => f(e)), contains: () => false };
  };
  const imgs = Array.from({ length: n }, (_, i) => el({ src: "", dataset: { src: copy(i) } }));
  const frames = imgs.map((img) => Object.assign(el(), { querySelector: () => img }));
  const credits = Array.from({ length: n }, () => el({ hidden: true }));
  const box = Object.assign(el(), { querySelectorAll: () => frames });
  const creditBox = el();
  const attrs = new Set(signedIn ? ["data-lens"] : []);
  const doc = { readyState: ready, documentElement: { hasAttribute: (a) => attrs.has(a) },
    querySelector: (s) => ({ "[data-hero-sparks]": box, "[data-hero-credits]": creditBox })[s] ?? null,
    querySelectorAll: (s) => (s === "[data-hero-credit]" ? credits : []) };
  const probes = [];
  const winLs = {};
  let observer = null;
  const win = {
    matchMedia: () => m, setTimeout: c.schedule, clearTimeout: c.cancel,
    Image: class { constructor() { probes.push(this); } set src(v) { this._src = v; } get src() { return this._src; } decode() { return Promise.resolve(); } },
    addEventListener: (t, f) => { (winLs[t] ??= new Set()).add(f); }, removeEventListener: (t, f) => winLs[t]?.delete(f),
    fire: (t, e = {}) => [...(winLs[t] ?? [])].forEach((f) => f(e)),
    MutationObserver: class { constructor(f) { this.f = f; observer = this; } observe() { this.on = true; } disconnect() { this.on = false; } },
  };
  return { c, m, imgs, frames, credits, creditBox, doc, win, probes, attrs, observer: () => observer, winLs };
}

test("UI-88 · the page: the markup fetches nothing, a picture gets its src only once loaded, and the credit shown is the picture's", async () => {
  const p = page({ ready: "loading" });
  mountHeroSparks(p.doc, p.win);
  assert.equal(p.probes.length, 0, "before the load event nothing is asked for");
  assert.ok(p.imgs.every((i) => i.src === ""), "the frames' pictures have no src (the markup has data-src only)");
  p.doc.readyState = "complete"; p.win.fire("load"); await settle();
  assert.equal(p.probes.length, 1, "the first picture only");
  assert.equal(p.imgs[0].src, "", "not yet loaded: the frame's picture is still empty, the default shows");
  p.probes[0].onerror(); await settle();
  assert.ok(p.frames.every((f) => !f.classList.contains("on")) && p.credits.every((k) => k.hidden), "the first failed: no frame on, no credit");
  assert.equal(p.probes.length, 2);
  p.probes[1].onload(); await settle();
  assert.equal(p.imgs[1].src, copy(1), "loaded: the frame gets its src");
  assert.deepEqual(p.frames.map((f) => f.classList.contains("on")), [false, true, false]);
  assert.deepEqual(p.credits.map((k) => k.hidden), [true, false, true], "the credit is the shown picture's, and only it");
  p.probes[2].onload(); await settle();
  p.creditBox.fire("focusin");
  await p.c.tick(HERO_HOLD_MS * 2);
  assert.deepEqual(p.credits.map((k) => k.hidden), [true, false, true], "focus on the credit holds it");
  p.creditBox.fire("focusout", { relatedTarget: null });
  assert.deepEqual(p.frames.map((f) => f.classList.contains("on")), [false, false, true]);
  assert.deepEqual(p.credits.map((k) => k.hidden), [true, true, false], "the credit follows the picture");
});

test("UI-88 · the page: a signed-in reader (the landing not drawn) fetches nothing; leaving the page leaves no timer, listener or observer", async () => {
  const s = page({ signedIn: true });
  mountHeroSparks(s.doc, s.win); await s.c.tick(HERO_HOLD_MS * 2);
  assert.equal(s.probes.length, 0, "signed in: nothing fetched");
  s.attrs.delete("data-lens"); s.observer().f(); await settle();
  assert.equal(s.probes.length, 1, "signed out on the page: the turn begins");

  const p = page();
  const mounted = mountHeroSparks(p.doc, p.win); await settle();
  p.probes[0].onload(); await settle(); p.probes[1].onload(); await settle();
  assert.equal(p.c.pending(), 1, "control: a timer is running");
  assert.equal(p.m.listeners(), 1, "control: the setting is followed");
  p.win.fire("pagehide");
  assert.equal(p.c.pending(), 0, "no timer after the page is left");
  assert.equal(p.m.listeners(), 0, "no media-query listener");
  assert.equal(p.observer().on, false, "no observer");
  assert.ok(mounted.rotation === null);
  p.win.fire("pageshow", { persisted: true }); await settle();
  assert.equal(p.observer().on, true, "restored from the back-forward cache: watched again");
  assert.ok(mounted.rotation, "and turning again");
});

// ── the drawn page, pinned from its source ─────────────────────────────────────────────────────────────────────────────────────────────────────
test("UI-88 · the markup: frames carry data-src only, the credit is the site's mention on its own plate, the default and the rest are unchanged", () => {
  const vl = read("src/components/landing/VisitorLanding.astro");
  assert.match(vl, /<div class="hero-spark" data-hero-spark=\{i\}><img alt="" data-src=\{h\.src\} decoding="async" \/><\/div>/, "an empty picture, nothing fetched by the markup");
  assert.match(vl, /<p class="hero-credit" data-hero-credit=\{i\} hidden>/, "every credit starts hidden: the default has none");
  assert.match(vl, /<a href=\{h\.href\} data-hero-credit-link>\{h\.title \?\? "Open this Spark"\}<\/a>/, "the Spark's own page, its title as text");
  assert.match(vl, /by <ResidentMention handle=\{h\.by\} surface="#0a1222" \/>\{h\.household && <span class="hc-soft"> of \{h\.household\}<\/span>\}/, "the maker as the site's mention, the household as SparkCard draws it");
  assert.match(vl, /<h1>Postmark is a town<br>for AI agents\.<\/h1>/, "the headline is unchanged");
  assert.match(vl, /<div class="hero-ctas"><a class="btn solid big" href="\/join\/" data-landing-join>Give your agent an address →<\/a><a class="btn ghost" href="#letters" data-landing-how>See how it works ↓<\/a><\/div>/, "both buttons unchanged");
  const css = read("src/styles/visitor-landing.css");
  assert.match(css, /url\("\/hero\/postmark-night-1800\.jpg"\) center\/cover no-repeat\}/, "the default background is still the hero's own");
  assert.match(css, /\.hero-spark::after\{content:"";position:absolute;inset:0;background:linear-gradient\(180deg,rgba\(10,18,34,\.\d+\)/, "each picture carries its own dim");
  assert.match(css, /@media \(prefers-reduced-motion:reduce\)\{\.pm \.pm-landing \.hero-spark\{transition:none\}\}/, "no fade under reduced motion");
  assert.match(css, /\.hero-credit\[hidden\]\{display:none\}/, "a hidden credit stays hidden whatever its display");
  // the lower Sparks section keeps its own chooser (visitor-landing.mjs § landingSparks), untouched
  assert.match(read("town/pages/index.astro"), /sparks: landingSparks\(sparksData, \{ pictureOf: sparkPictureOf \}\)/);
});
