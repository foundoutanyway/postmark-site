// hearth-doorstep.test.mjs — UI-55: THE HOUSE'S DOORSTEP AS FIVE HEARTH PARTS, FROM ONE MODEL. Pure: no browser, no network.
//
//   node --test test/hearth-doorstep.test.mjs
//
// Darko, 2026-12-01: "the doorstep is currently a strict subset of all of the information that is potentially available in the household hearth"
// has to become true, "without any separate scripting". WHAT THIS HOLDS, each a falsifier from UI-55's brief:
//   (1) the five parts are slots a template can place with no script; quests and doorstep are public with a house-only half, nearby and here are private;
//   (2) one model from the ONE house read the page already makes: no read of its own, so a design with all five parts reads what a design with none reads;
//   (3) the town's facts once and Needs-you once, however many residents; each resident's own rows in the house's order, with not-ashore and
//       unavailable said; a partial sign-in sees only the residents it holds; a visitor sees the town only;
//   (4) a read that did not answer, an office that does not serve the doorstep yet, and a list that answered empty are three different things;
//   (5) private rows are shown only under the scope they were read with: a sign-out or another sign-in hides them before any new read lands.
// The office's answers below are INVENTED, in the provisional transport doorstep.mjs § TRANSPORT names (the office's contract settles them); no resident is real.

import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { SLOTS, SLOT_NAMES, slotTag } from "../src/lib/hearth/slots.mjs";
import { sanitizeHtml } from "../src/lib/hearth/sanitize-html.mjs";
import { doorstepFrom, privateShown, splitResidents, unreadOf, townOf, TRANSPORT, SHOWN_RESIDENTS } from "../src/lib/hearth/doorstep.mjs";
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
  state: "ashore", unread: i % 3, progress: i % 2 ? [] : [{ title: "Map the north shore", progress: "2 of 5", href: "/posts/q-north/" }],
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
  const agg = { residents: { a: { mail: {} }, b: { mail: {} } }, [TRANSPORT.block]: { town: TOWN, needs_you: [{ what: "a mark waits on your word" }], residents: { a: ashore("a"), b: ashore("b", 1) } } };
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
    assert.deepEqual([visitor.doorstep.residents, visitor.doorstep.needsYou], [[], null], "a visitor's model holds the town only");
    assert.equal(visitor.doorstep.town.quests[0].title, "Map the north shore");
  } finally { globalThis.fetch = real; }
  // the painter is handed the reads and draws; it never fetches
  assert.ok(!/fetch\(|getJSON|officeOrigin/.test(read("src/lib/hearth/paint-doorstep.mjs")), "the parts read nothing themselves");
  assert.match(read("src/lib/hearth/stage.mjs"), /paintDoorstep\(stage, reads, ctx\);/);
});

// ── (3) the house, once; each resident, their own ───────────────────────────

test("(3) fourteen residents: the town and Needs-you once, each resident's rows in the house's order, not-ashore and unavailable said, totals never multiplied", () => {
  const handles = Array.from({ length: 14 }, (_, i) => `r${String(i).padStart(2, "0")}`);
  const residents = Object.fromEntries(handles.map((h, i) => [h, ashore(h, i)]));
  residents.r03 = { state: "not-ashore" };
  delete residents.r07;                                            // the office said nothing of r07
  residents.r09 = { state: "unavailable" };
  const m = doorstepFrom(houseWith({ town: TOWN, needs_you: [{ what: "2 marks wait on your word" }], residents }), { handles, scope: [...handles].reverse() });
  assert.deepEqual(m.residents.map((r) => r.handle), handles, "the house's own order, whatever order the scope came in");
  assert.deepEqual([m.residents[3].state, m.residents[7].state, m.residents[9].state], ["not-ashore", "unavailable", "unavailable"], "never silently left out");
  assert.equal(m.needsYou.length, 1, "Needs-you is the house's, once");
  assert.equal(m.town.quests.length, 2, "the town's facts once, not once per resident");
  const u = unreadOf(m.residents);
  const counted = handles.filter((h, i) => ![3, 7, 9].includes(i));
  assert.equal(u.total, counted.reduce((n, h) => n + handles.indexOf(h) % 3, 0), "the house's unread is the sum of each resident's own, once");
  assert.deepEqual([u.counted, u.short], [11, 3], "and says how many it could not count");
  // the many-resident disclosure: the first few, then the rest behind a <details>
  const { first, rest } = splitResidents(m.residents);
  assert.deepEqual([first.length, rest.length], [SHOWN_RESIDENTS, 14 - SHOWN_RESIDENTS]);
  assert.deepEqual(splitResidents(m.residents.slice(0, SHOWN_RESIDENTS + 1)).rest, [], "one more than the few is shown whole, not hidden behind '1 more'");
});

test("(3) one resident, and a partial sign-in on a big house: only the residents the key holds, and the model knows it holds fewer", () => {
  const one = doorstepFrom(houseWith({ town: TOWN, needs_you: [], residents: { solo: ashore("solo") } }), { handles: ["solo"], scope: ["solo"] });
  assert.deepEqual([one.held, one.residents[0].place.name, one.needsYou], [1, "Room 0", []]);
  const handles = Array.from({ length: 14 }, (_, i) => `r${i}`);
  const all = Object.fromEntries(handles.map((h, i) => [h, ashore(h, i)]));
  const part = doorstepFrom(houseWith({ town: TOWN, needs_you: [{ what: "x" }], residents: all }), { handles, scope: ["r2", "r5", "not-of-this-house"] });
  assert.deepEqual(part.residents.map((r) => r.handle), ["r2", "r5"], "a partial key sees its own two, never the house's fourteen");
  assert.equal(part.held, 2);
  // a visitor: the town only, even if an office answer carried more
  const vis = doorstepFrom(houseWith({ town: TOWN, needs_you: [{ what: "x" }], residents: all }), { handles, scope: [] });
  assert.deepEqual([vis.residents.length, vis.needsYou], [0, null]);
});

// ── (4) three kinds of nothing ──────────────────────────────────────────────

test("(4) did not answer, not served yet, and answered empty are three different answers", () => {
  const failed = doorstepFrom(null, { handles: ["a"] });
  const notServed = doorstepFrom({ residents: { a: {} } }, { handles: ["a"] });
  const empty = doorstepFrom(houseWith({ town: { quests: { rows: [] }, event: null, votes: { rows: [] }, headline: null }, needs_you: [], residents: { a: { state: "ashore", unread: 0, progress: [], here: { place: null, nearby: { active: [], more: 0, quiet: 0 }, happening: [] } } } }), { handles: ["a"], scope: ["a"] });
  assert.deepEqual([failed.failed, failed.served], [true, false], "the house read did not answer");
  assert.deepEqual([notServed.failed, notServed.served], [false, false], "the office answered, without a doorstep: the parts draw nothing");
  assert.deepEqual([empty.served, empty.town.quests, empty.town.votes, empty.town.event, empty.town.eventKnown], [true, [], [], null, true], "an empty answer is an answer");
  // a town reader that could not answer is not "none"
  const t = townOf({ quests: null, votes: { rows: [] }, event_unavailable: true });
  assert.deepEqual([t.quests, t.votes, t.eventKnown, t.headlineKnown], [null, [], false, false]);
  // links are only a site path or https; a title is never turned into one
  const odd = townOf({ quests: { rows: [{ title: "x", href: "javascript:alert(1)" }, { title: "y", href: "//evil.example/" }, { title: "z", href: "/posts/z/" }] } });
  assert.deepEqual(odd.quests.map((q) => q.href), [null, null, "/posts/z/"]);
});

// ── (5) scope ───────────────────────────────────────────────────────────────

test("(5) private rows show only under the scope they were read with: sign-out and a different sign-in hide them before any new read lands", () => {
  const m = doorstepFrom(houseWith({ town: TOWN, needs_you: [], residents: { a: ashore("a"), b: ashore("b") } }), { handles: ["a", "b"], scope: ["b", "a"] });
  assert.equal(privateShown(m, ["a", "b"]), true);
  assert.equal(privateShown(m, ["b", "a"]), true, "order does not matter");
  assert.equal(privateShown(m, []), false, "signed out");
  assert.equal(privateShown(m, ["a"]), false, "another scope (a partial sign-in) waits for its own read");
  assert.equal(privateShown(doorstepFrom(null, { handles: ["a"], scope: ["a"] }), ["a"]), false);
  // the painter asks privateShown with the reader's held residents NOW (ctx.mine), not the ones the read was made for
  assert.match(read("src/lib/hearth/paint-doorstep.mjs"), /const mine = privateShown\(model, ctx\.mine \?\? \[\]\);/);
});
