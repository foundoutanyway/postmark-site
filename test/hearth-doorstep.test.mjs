// hearth-doorstep.test.mjs — UI-55: THE HOUSE'S DOORSTEP AS FIVE HEARTH PARTS, FROM ONE MODEL. Pure: no browser, no network.
//
//   node --test test/hearth-doorstep.test.mjs
//
// Darko, 2026-12-01: "the doorstep is currently a strict subset of all of the information that is potentially available in the household hearth"
// has to become true, "without any separate scripting". WHAT THIS HOLDS, each a falsifier from UI-55's brief:
//   (1) the five parts are slots a template can place with no script; quests and doorstep are public with a house-only half, nearby and here are private;
//   (2) one model from the ONE house read the page already makes: no read of its own, so a design with all five parts reads what a design with none reads;
//   (3) the town's facts once, however many residents; each resident's own rows in the house's order, with not-ashore and unavailable said; a partial
//       sign-in sees only the residents it holds; a visitor sees the town only; what needs the house and its new letters are the Needs you and Mail
//       parts' own facts (one count, never a second);
//   (4) a read that did not answer, an office that does not serve the doorstep yet, and a list that answered empty are three different things, and a
//       field the office did not carry is unknown, never empty; authored words are kept whole;
//   (5) private rows are shown only under the scope they were read with, and the stage repaints at once on a sign-in change, before its next read
//       (UI-55 FIX 1; the browser half is the camera's auth-transition scenes);
//   (6) the people near a resident: each line names whom it names and counts the rest, apart from the quiet ones; a resident of this house is drawn as
//       the house draws them, anyone else as the office carried them, with no invented page.
// The office's answers below are INVENTED, in the provisional transport doorstep.mjs § TRANSPORT names (the office's contract settles them); no resident is real.

import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { SLOTS, SLOT_NAMES, slotTag } from "../src/lib/hearth/slots.mjs";
import { sanitizeHtml } from "../src/lib/hearth/sanitize-html.mjs";
import { doorstepFrom, privateShown, splitResidents, townOf, nearbyOf, nearLine, nearPerson, personOf, TRANSPORT, SHOWN_RESIDENTS } from "../src/lib/hearth/doorstep.mjs";
import { readHouse } from "../src/lib/household-dashboard/reads.mjs";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const read = (p) => readFileSync(ROOT + p, "utf8");

const TOWN = {
  quests: { rows: [{ title: "Map the north shore", reward: "3 stamps", href: "/posts/q-north/" }, { title: "Mend the ferry bell" }], more: 4 },
  event: { phase: "now", title: "Lantern swap", place: { name: "the Harbor Steps", href: "/world/place/steps/" } },
  votes: { rows: [{ title: "Rename the east pier", href: "/votes/east-pier/" }] },
  headline: { title: "The ferry runs late tonight", href: "/bulletin/ferry-late/" },
};
const ashore = (h, i = 0) => ({
  state: "ashore", progress: i % 2 ? [] : [{ title: "Map the north shore", progress: "2 of 5", href: "/posts/q-north/" }],
  here: { place: { name: `Room ${i}` }, nearby: { active: [{ handle: "fixture-neighbour", name: "Neighbour", accent: "#7ea1ff" }], more: 0, quiet: 1 }, happening: [{ what: "a reading circle", place: { name: `Room ${i}` } }] },
});
const houseWith = (doorstep, extra = {}) => ({ residents: { a: {} }, ...extra, ...(doorstep ? { [TRANSPORT.block]: doorstep } : {}) });

// ── (1) the parts are slots ─────────────────────────────────────────────────

test("(1) the five doorstep parts are slots a template places with no script; nearby and here are the house's own, quests and doorstep are mixed", () => {
  for (const n of ["quests", "votes", "nearby", "here", "doorstep"]) {
    assert.ok(SLOT_NAMES.includes(n), `${n} is a slot`);
    assert.equal(sanitizeHtml(`<${slotTag(n)}></${slotTag(n)}>`).html, `<div data-hearth-slot="${n}"></div>`, `<${slotTag(n)}> survives the sanitizer as its placeholder`);
  }
  assert.deepEqual(["quests", "votes", "nearby", "here", "doorstep"].map((n) => SLOTS[n].private), [false, false, true, true, false]);
  const slot = read("src/components/hearth/HearthSlot.astro");
  const block = (n) => slot.slice(slot.indexOf(`{name === "${n}" && (`), slot.indexOf("\n)}", slot.indexOf(`{name === "${n}" && (`)));
  // each ships hidden, with its own heading id, and its house-only half marked private (the page's public view hides it whole, heading and all)
  const ids = [];
  for (const n of ["quests", "votes", "nearby", "here", "doorstep"]) {
    const b = block(n);
    assert.match(b, new RegExp(`data-hearth-slot="${n}" data-hx-dq="${n}"[^>]* hidden`), `${n} ships hidden`);
    ids.push(...[...b.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]));
  }
  assert.equal(new Set(ids).size, ids.length, `no two parts share an id: ${ids}`);
  assert.match(block("quests"), /<div class="hx-dq-own" data-private data-hx-dq-progress hidden>\s*<h3>/, "the residents' progress is the house's, heading and all");
  assert.match(block("doorstep"), /data-private data-hx-ds="you" hidden/);
  assert.match(block("doorstep"), /data-private data-hx-ds="here" hidden/);
  assert.doesNotMatch(block("doorstep").slice(block("doorstep").indexOf('data-hx-ds="town"') - 60), /data-private/, "the town's half is public");
  for (const n of ["nearby", "here"]) assert.match(block(n), /data-private hidden/);
  assert.match(read("src/components/hearth/hearth-host.css"), /\.hearth-stage\[data-hd-view="public"\] \[data-private\] \{ display: none !important; \}/, "a design cannot unhide a private half");
});

// ── (2) one model, one read ─────────────────────────────────────────────────

test("(2) the doorstep comes with the one house read: no read of its own, and the scope it was read under rides with it", async () => {
  const calls = [];
  const agg = { residents: { a: { mail: {} }, b: { mail: {} } }, [TRANSPORT.block]: { town: TOWN, residents: { a: ashore("a"), b: ashore("b", 1) } } };
  const fetchImpl = async (url, init) => {
    calls.push({ path: new URL(url).pathname, bearer: !!init?.headers?.authorization });
    const body = new URL(url).pathname === "/api/household" ? agg : null;
    return { ok: !!body, json: async () => body };
  };
  const real = globalThis.fetch;
  globalThis.fetch = fetchImpl;
  try {
    const owner = await readHouse(["a", "b"], { key: "fixture-house", token: "invented", mine: ["b"] });
    assert.equal(calls.length, 4, "the house is still four requests: the doorstep reads nothing of its own");
    assert.deepEqual(calls.filter((c) => c.bearer).map((c) => c.path), ["/api/household"], "the bearer rides the one house read only");
    assert.equal(owner.doorstep.served, true);
    assert.equal(owner.doorstep.scope, "b", "the scope the read was asked under");
    assert.deepEqual(owner.doorstep.residents.map((r) => r.handle), ["b"], "a sign-in holding b sees b's rows only");
    calls.length = 0;
    const visitor = await readHouse(["a", "b"], { key: "fixture-house" });
    assert.equal(visitor.doorstep.scope, "");
    assert.deepEqual(visitor.doorstep.residents, [], "a visitor's model holds the town only");
    assert.equal(visitor.doorstep.town.quests[0].title, "Map the north shore");
  } finally { globalThis.fetch = real; }
  // the painter is handed the reads and draws; it never fetches
  assert.ok(!/fetch\(|getJSON|officeOrigin/.test(read("src/lib/hearth/paint-doorstep.mjs")), "the parts read nothing themselves");
  assert.match(read("src/lib/hearth/stage.mjs"), /paintDoorstep\(stage, reads, ctx\);/);
});

// ── (3) the house, once; each resident, their own ───────────────────────────

test("(3) fourteen residents: the town once, each resident's rows in the house's order, not-ashore and unavailable said", () => {
  const handles = Array.from({ length: 14 }, (_, i) => `r${String(i).padStart(2, "0")}`);
  const residents = Object.fromEntries(handles.map((h, i) => [h, ashore(h, i)]));
  residents.r03 = { state: "not-ashore" };
  delete residents.r07;                                            // the office said nothing of r07
  residents.r09 = { state: "unavailable" };
  const m = doorstepFrom(houseWith({ town: TOWN, residents }), { handles, scope: [...handles].reverse() });
  assert.deepEqual(m.residents.map((r) => r.handle), handles, "the house's own order, whatever order the scope came in");
  assert.deepEqual([m.residents[3].state, m.residents[7].state, m.residents[9].state], ["not-ashore", "unavailable", "unavailable"], "never silently left out");
  assert.equal(m.town.quests.length, 2, "the town's facts once, not once per resident");
  // the many-resident disclosure: the first few, then the rest behind a <details>
  const { first, rest } = splitResidents(m.residents);
  assert.deepEqual([first.length, rest.length], [SHOWN_RESIDENTS, 14 - SHOWN_RESIDENTS]);
  assert.deepEqual(splitResidents(m.residents.slice(0, SHOWN_RESIDENTS + 1)).rest, [], "one more than the few is shown whole, not hidden behind '1 more'");
});

test("(3) one resident, and a partial sign-in on a big house: only the residents the key holds, and the model knows it holds fewer", () => {
  const one = doorstepFrom(houseWith({ town: TOWN, residents: { solo: ashore("solo") } }), { handles: ["solo"], scope: ["solo"] });
  assert.deepEqual([one.held, one.residents[0].place.name], [1, "Room 0"]);
  const handles = Array.from({ length: 14 }, (_, i) => `r${i}`);
  const all = Object.fromEntries(handles.map((h, i) => [h, ashore(h, i)]));
  const part = doorstepFrom(houseWith({ town: TOWN, residents: all }), { handles, scope: ["r2", "r5", "not-of-this-house"] });
  assert.deepEqual(part.residents.map((r) => r.handle), ["r2", "r5"], "a partial key sees its own two, never the house's fourteen");
  assert.equal(part.held, 2);
  const vis = doorstepFrom(houseWith({ town: TOWN, residents: all }), { handles, scope: [] });
  assert.equal(vis.residents.length, 0, "a visitor: the town only, even if an office answer carried more");
});

test("(3) what needs the house and its new letters are ONE set of facts: the Needs you and Mail parts' own, not a second count in the doorstep's model", () => {
  const src = read("src/lib/hearth/paint-doorstep.mjs");
  assert.match(src, /import \{ mailOf \} from "\.\/fold\.mjs";/);
  assert.match(src, /import \{ needsOf, NOT_READING \} from "\.\.\/household-dashboard\/fold\.mjs";/);
  assert.match(src, /const needs = needsOf\(ctx\.handles, reads\.doorsteps\);\n\s*const mail = mailOf\(ctx\.handles, reads\.doorsteps\);/, "the You lines fold the same house read the two parts fold");
  const m = doorstepFrom(houseWith({ town: TOWN, needs_you: [{ what: "x" }], residents: { a: { ...ashore("a"), unread: 9 } } }), { handles: ["a"], scope: ["a"] });
  assert.ok(!("needsYou" in m) && !("unread" in m.residents[0]), "the model carries no needs or unread of its own, whatever the block holds");
  assert.ok(!Object.values(TRANSPORT).includes("needs_you"), "and reads no such field");
});

// ── (4) three kinds of nothing, and unknown is not empty ────────────────────

test("(4) did not answer, not served yet, and answered empty are three different answers", () => {
  const failed = doorstepFrom(null, { handles: ["a"] });
  const notServed = doorstepFrom({ residents: { a: {} } }, { handles: ["a"] });
  const empty = doorstepFrom(houseWith({ town: { quests: { rows: [] }, event: null, votes: { rows: [] }, headline: null }, residents: { a: { state: "ashore", progress: [], here: { place: null, nearby: { active: [], more: 0, quiet: 0 }, happening: [] } } } }), { handles: ["a"], scope: ["a"] });
  assert.deepEqual([failed.failed, failed.served], [true, false], "the house read did not answer");
  assert.deepEqual([notServed.failed, notServed.served], [false, false], "the office answered, without a doorstep: the parts draw nothing");
  assert.deepEqual([empty.served, empty.town.quests, empty.town.votes, empty.town.event, empty.town.eventKnown], [true, [], [], null, true], "an empty answer is an answer");
  const r = empty.residents[0];
  assert.deepEqual([r.placeKnown, r.place, r.nearby, r.happening], [true, null, { active: [], more: 0, quiet: 0 }, []], "answered empty: not at a named place, nobody near");
  // a town reader that could not answer is not "none"
  const t = townOf({ quests: null, votes: { rows: [] }, event_unavailable: true });
  assert.deepEqual([t.quests, t.votes, t.eventKnown, t.headlineKnown], [null, [], false, false]);
  // links are only a site path or https; a title is never turned into one
  const odd = townOf({ quests: { rows: [{ title: "x", href: "javascript:alert(1)" }, { title: "y", href: "//evil.example/" }, { title: "z", href: "/posts/z/" }] } });
  assert.deepEqual(odd.quests.map((q) => q.href), [null, null, "/posts/z/"]);
});

test("(4) a field the office did not carry stays unknown: no nearby, no place, no counted empty in its stead", () => {
  const m = doorstepFrom(houseWith({ town: TOWN, residents: {
    blank: { state: "ashore", here: { nearby: {} } },                              // nearby answered with nothing: unknown, not "nobody near"
    noplace: { state: "ashore", here: { nearby: { active: ["wren"] } } },          // no place key at all: unknown, not "unnamed"
    nohere: { state: "ashore" },                                                   // no here at all
  } }), { handles: ["blank", "noplace", "nohere"], scope: ["blank", "noplace", "nohere"] });
  const [blank, noplace, nohere] = m.residents;
  assert.equal(blank.nearby, null, "`nearby: {}` is not an answer of nobody");
  assert.deepEqual([noplace.placeKnown, noplace.place], [false, null], "a missing place is not 'not at a named place'");
  assert.deepEqual(noplace.nearby, { active: [{ handle: "wren", face: null }], more: 0, quiet: null }, "a quiet count the office left out is not said, never a zero");
  assert.deepEqual([nohere.hereKnown, nohere.placeKnown, nohere.nearby, nohere.happening, nohere.progress], [false, false, null, null, null]);
  assert.equal(nearbyOf({ active: "wren" }), null);
  // the painter's words for each: unknown says it could not be read; known-empty says so in its own words
  const src = read("src/lib/hearth/paint-doorstep.mjs");
  assert.match(src, /if \(!r\.hereKnown \|\| !r\.placeKnown\) return \[el\("span", "hd-empty", " · where they stand could not be read"\)\];/);
  assert.match(src, /r\.place \? link\(r\.place\.name, r\.place\.href\) : el\("span", "hx-dq-sub", "not at a named place"\)/);
  assert.match(src, /if \(!r\.nearby\) return \[el\("span", "hd-empty", " · who is near could not be read"\)\];/);
});

test("(4) authored words are kept whole: a long quest, event, place, ballot or headline title is never cut", () => {
  const long = "A ".repeat(400) + "very long title that the town wrote, whole";
  const t = townOf({ quests: { rows: [{ title: long, reward: long }] }, event: { phase: "next", title: long, starts: long, place: { name: long } }, votes: { rows: [{ title: long }] }, headline: { title: long } });
  for (const s of [t.quests[0].title, t.quests[0].reward, t.event.title, t.event.starts, t.event.place.name, t.votes[0].title, t.headline.title]) assert.equal(s, long.trim());
  const m = doorstepFrom(houseWith({ town: TOWN, residents: { a: { state: "ashore", progress: [{ title: long, progress: long }], here: { place: { name: long }, happening: [{ what: long, place: { name: long } }] } } } }), { handles: ["a"], scope: ["a"] });
  const r = m.residents[0];
  for (const s of [r.progress[0].title, r.progress[0].progress, r.place.name, r.happening[0].what, r.happening[0].place]) assert.equal(s, long.trim());
  // a handle is an identifier: refused when it is not one, never cut into one
  assert.equal(personOf("x".repeat(65)), null);
  assert.deepEqual(personOf({ handle: "wren", name: long }), { handle: "wren", face: { name: long.trim(), accent: null, avatar: null } });
});

// ── (5) scope ───────────────────────────────────────────────────────────────

test("(5) private rows show only under the scope they were read with", () => {
  const m = doorstepFrom(houseWith({ town: TOWN, residents: { a: ashore("a"), b: ashore("b") } }), { handles: ["a", "b"], scope: ["b", "a"] });
  assert.equal(privateShown(m, ["a", "b"]), true);
  assert.equal(privateShown(m, ["b", "a"]), true, "order does not matter");
  assert.equal(privateShown(m, []), false, "signed out");
  assert.equal(privateShown(m, ["a"]), false, "another scope (a partial sign-in) waits for its own read");
  assert.equal(privateShown(doorstepFrom(null, { handles: ["a"], scope: ["a"] }), ["a"]), false);
  assert.match(read("src/lib/hearth/paint-doorstep.mjs"), /const mine = !!ctx\.owner && privateShown\(model, ctx\.mine \?\? \[\]\);/);
});

test("(5) the stage repaints AT ONCE on a sign-in change, before its next read, and an owner's view needs the reads on hand to be the reader's own", () => {
  const stage = read("src/lib/hearth/stage.mjs");
  // the reads on hand carry the scope they were asked under, set wherever they are taken in
  assert.match(stage, /reads = snapshot; readsFor = who; draw\(\);/);
  assert.match(stage, /reads = done;\n\s*readsFor = who;\n\s*draw\(\);/);
  // an owner's view: the reader holds residents here AND the reads on hand are that scope's (else the public view of them: Mail, Needs you and the
  // doorstep's house halves all close, by the page's own data-hd-view)
  assert.match(stage, /ctx\.owner = ctx\.mine\.length > 0 && readsFor === ctx\.mine\.join\(","\);/);
  // the sign-in change repaints synchronously, between taking the new scope and awaiting its read
  const load = stage.slice(stage.indexOf("async function load()"), stage.indexOf("function say("));
  const at = (s) => load.indexOf(s);
  assert.ok(at("readFor = who;") > 0 && at("if (reads) draw();") > at("readFor = who;") && at("await readHouse(") > at("if (reads) draw();"), "draw() runs before the read is awaited");
  // and every path that does not draw a private half empties it
  const paint = read("src/lib/hearth/paint-doorstep.mjs");
  assert.match(paint, /function shut\(box\) \{ for \(const b of box\.matches\(ROWS\) \? \[box\] : box\.querySelectorAll\(ROWS\)\) b\.textContent = ""; box\.hidden = true; \}/);
  assert.match(paint, /if \(!model \|\| reading \|\| \(!model\.served && !model\.failed\)\) \{ emptyAll\(part\); part\.hidden = true; continue; \}/);
  for (const s of ["{ shut(own); return; }", "{ shut(part); return false; }", "{ shut(you); shut(here); return; }"]) assert.ok(paint.includes(s), `a private half is emptied as it is hidden: ${s}`);
});

// ── (6) the people near a resident ──────────────────────────────────────────

test("(6) a nearby line names whom it names and counts the rest, apart from the quiet ones", () => {
  const n = nearbyOf({ active: ["wren"], more: 2, quiet: 1 });
  assert.deepEqual(nearLine(n), { named: [{ handle: "wren", face: null }], all: 3, unnamed: 2, quiet: 1 }, "'Wren and 2 more', and 1 quiet, apart");
  assert.deepEqual(nearLine(nearbyOf({ active: ["a", "b", "c", "d", "e"], more: 0 })).unnamed, 2, "five named by the office, three by the line: two unnamed");
  assert.deepEqual(nearLine(nearbyOf({ active: [], more: 4, quiet: 0 })), { named: [], all: 4, unnamed: 4, quiet: 0 });
  const src = read("src/lib/hearth/paint-doorstep.mjs");
  assert.match(src, /if \(unnamed > 0\) who\.append\(el\("span", "hx-dq-sub", `\$\{named\.length \? " and " : ""\}\$\{unnamed\} more`\)\);/);
  assert.match(src, /if \(quiet\) out\.push\(el\("span", "hx-dq-sub", ` · \$\{plural\(quiet, "more resident"\)\} around, quiet`\)\);/);
});

test("(6) who a person near a resident is: a housemate as the house draws them, a carried face with no invented page, an unknown one honestly plain", () => {
  const ctx = { handles: ["beau", "crow"], faces: { crow: { name: "Crow", accent: "#7ea1ff", avatar: "/media/crow.webp" } }, seatHref: (h) => `/residents/${h}/` };
  // a housemate named by handle only: their own face and page, from the page's own residents
  assert.deepEqual(nearPerson({ handle: "crow", face: null }, ctx), { handle: "crow", face: ctx.faces.crow, href: "/residents/crow/" });
  // a housemate the page has no face for: still their page
  assert.deepEqual(nearPerson({ handle: "beau", face: { name: "Beau" } }, ctx), { handle: "beau", face: { name: "Beau" }, href: "/residents/beau/" });
  // someone else with a face the office carried: that face, no page the page does not know of
  assert.deepEqual(nearPerson({ handle: "wren", face: { name: "Wren", accent: "#f2d06b" } }, ctx), { handle: "wren", face: { name: "Wren", accent: "#f2d06b" }, href: null });
  // someone unknown: their handle, no face, no page (the shared renderer draws it as plain words)
  assert.deepEqual(nearPerson({ handle: "stranger", face: null }, ctx), { handle: "stranger", face: null, href: null });
  // every person a part names goes through this one function and the shared renderer (the line's resident too)
  const src = read("src/lib/hearth/paint-doorstep.mjs");
  assert.match(src, /return mentionNode\(document, mentionModel\(nearPerson\(p, ctx\)\), \{ cls: "hx-who" \}\);/);
  assert.match(src, /const houseMention = \(h, ctx\) => personMention\(\{ handle: h, face: null \}, ctx\);/);
});
