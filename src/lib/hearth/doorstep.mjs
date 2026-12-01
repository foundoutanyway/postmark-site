// doorstep.mjs — THE HOUSE'S DOORSTEP, AS ONE MODEL FOR FIVE HEARTH PARTS (UI-55; the site's half is UI-59).
//
// Darko, 2026-12-01: "the doorstep is currently a strict subset of all of the information that is potentially available in the household
// hearth, such that a human and their agent could essentially create their own human-facing doorstep if they wanted to" — and that has to
// become true, "without any separate scripting". The doorstep answers three parts for one resident (`you`, `here`, `town`; the office's
// doorstep-apex.mjs § youPart, herePart, townPart). A house is all its residents' doorsteps together, so the Hearth reads ONE house-wide
// projection of those facts: the office's POS-1311 contract (Rivet), the `doorstep` field of the house read.
//
// THE CARRIER (POS-1311). `GET /household?read=house&household=<key>&full=true&doorstep=true` (reads.mjs § houseUrl, `doorstep: true`): the house
// answer gains one top-level `doorstep`; without the flag the answer is unchanged. The page asks for it only when the drawn design places a doorstep
// part (stage.mjs § wantsDoorstep), so a design without one costs the office nothing new. The public Hearth bundle and a design's script never ask.
//   doorstep = { serves: "household.house.doorstep", household, as_of, viewer: "town" | "house", town, scope?, you?, here? }
//   town     = { quests: { open, rows: [{ id, title, reward }], more? }, event: { now, next }, votes: { open, rows: [{ topic, post, title }], more? },
//                headline: null | { slug, title } }; each source-dependent part may be `{ unavailable: "<why>" }` instead
//   scope    = { held: [handles, registry order], of: the house's ashore members }            (house viewer only)
//   you      = { needs: { count, lines: [{ what, from }] } | { unavailable }, residents: [{ handle, state, unread, progress, unavailable? }] }
//   here     = { residents: [{ handle, state, unavailable?, place: null | { what, within?, near? }, nearby: null | { what, active: [{ handle, … }],
//                more_active, quiet, unavailable? }, happening: [{ what, place?: { id, name } }] }] }
//   state    = "ready" | "not_ashore" | "unavailable"
// Every name the site reads is read here, in doorstepFrom, and nowhere else.
//
// FIVE PARTS, ONE MODEL. `<hearth-quests>`, `<hearth-votes>`, `<hearth-nearby>`, `<hearth-here>` and `<hearth-doorstep>` all draw from the model this
// file makes from the house read the page already does. No part fetches: a design that places all five reads what a design with one reads.
//
// TWO SCOPES, KEPT APART. The REQUEST scope (`scope` here: the held handles the read was asked with) is the page's freshness: a painter shows private
// rows only while the reader's scope is still that one (privateShown), so a sign-out or another sign-in never shows the last reader's rows. The
// ENTITLED scope (`entitled.held`) is the office's answer: the residents it actually served private rows for, which may be fewer. Only those are drawn.
//
// UNKNOWN IS NOT EMPTY. A source the office could not read (`{ unavailable }`) and a field it did not carry stay unknown, and a painter says it could not
// be read; only an answer that is there and empty is drawn as empty. Authored words (quest, event, place, ballot and headline titles) are kept whole.
// Destinations come from canonical ids, never from a title: an event's id is its page (calendar.mjs § eventHref), a headline's slug its bulletin page;
// quests and ballots lead to their boards (the site has no page per quest or per ballot); a place has no page here and stays words.
//
// Pure: no DOM, no fetch.

import { eventHref } from "../calendar.mjs";

/** How many residents a part lists before the rest go behind a disclosure. */
export const SHOWN_RESIDENTS = 3;
/** How many of a list (quests, votes) a part shows before "and N more". */
export const SHOWN_ROWS = 5;
/** How many people near a resident a line names before "and N more". */
export const SHOWN_NEAR = 3;
/** The contract this model reads (POS-1311). */
export const SERVES = "household.house.doorstep";

const isObj = (v) => !!v && typeof v === "object" && !Array.isArray(v);
// authored words, whole (trimmed of their own outer space, never cut)
const text = (v) => (typeof v === "string" && v.trim() ? v.trim() : null);
const count = (v) => (Number.isFinite(v) && v >= 0 ? Math.floor(v) : null);
const list = (v) => (Array.isArray(v) ? v : null);
// a resident's handle: an identifier, refused (not cut) when it is not one
const handleOf = (v) => (typeof v === "string" && /^[a-z0-9][a-z0-9._-]{0,63}$/i.test(v.trim()) ? v.trim() : null);
// a source the office could not read: `{ unavailable: "<why>" }`
const unavailable = (v) => isObj(v) && typeof v.unavailable === "string";
const STATES = new Set(["ready", "not_ashore", "unavailable"]);
const stateOf = (s) => (STATES.has(s) ? s : "unavailable");

/** A person near a resident, as the office names them: a structured handle (never one parsed out of a sentence), and what they are doing. */
export function personOf(p) {
  if (typeof p === "string") return handleOf(p) ? { handle: handleOf(p), doing: null } : null;
  if (!isObj(p) || !handleOf(p.handle)) return null;
  return { handle: handleOf(p.handle), doing: text(p.doing) };
}

/** An open list the office counted: its rows, and how many are open in all. null when the source could not be read. */
function openList(v, row) {
  if (!isObj(v) || unavailable(v) || !Array.isArray(v.rows)) return null;
  const rows = v.rows.map(row).filter(Boolean);
  return { rows, total: count(v.open) ?? rows.length + (count(v.more) ?? 0) };
}

/** The town's facts: open quests, the event on now or next, open votes, the bulletin's headline. null when the block did not carry them. */
export function townOf(t) {
  if (!isObj(t)) return null;
  const quests = openList(t.quests, (q) => (isObj(q) && text(q.title) ? { title: text(q.title), reward: text(q.reward), href: "/town/quests/" } : null));
  const votes = openList(t.votes, (v) => (isObj(v) && text(v.title) && text(v.topic) ? { title: text(v.title), topic: text(v.topic), href: "/votes/" } : null));
  const ev = isObj(t.event) && !unavailable(t.event) ? t.event : null;
  const one = (e, phase) => (isObj(e) && text(e.title) ? {
    phase, title: text(e.title), starts: text(e.starts), href: eventHref(e.id),
    place: isObj(e.place) && text(e.place.name) ? { name: text(e.place.name), href: null } : null,
  } : null);
  const headline = isObj(t.headline) && !unavailable(t.headline) && text(t.headline.title)
    ? { title: text(t.headline.title), href: text(t.headline.slug) ? `/bulletin/${encodeURIComponent(t.headline.slug.trim())}/` : null } : null;
  return {
    quests: quests?.rows ?? null, questsTotal: quests?.total ?? 0,
    votes: votes?.rows ?? null, votesTotal: votes?.total ?? 0,
    // "nothing on now or next" is an answer; a calendar the office could not read, or a missing block, is said apart
    event: ev ? one(ev.now, "now") ?? one(ev.next, "next") : null, eventKnown: !!ev,
    headline, headlineKnown: t.headline === null || (isObj(t.headline) && !unavailable(t.headline)),
  };
}

/** Who is near a resident: the named active ones, how many more are active, how many are around and quiet. null when it was not answered. */
export function nearbyOf(n) {
  if (!isObj(n) || unavailable(n) || !Array.isArray(n.active)) return null;
  const active = n.active.map(personOf).filter(Boolean);
  // the named list is the answer; a count the office left out adds nobody (`more_active`), or is not said at all (`quiet`: null, never a zero)
  return { active, more: count(n.more_active) ?? 0, quiet: count(n.quiet) };
}

/** One held resident's rows, from the office's You and Here rows for them. */
function residentOf(handle, you, here) {
  const state = stateOf(you?.state ?? here?.state);
  if (state !== "ready") return { handle, state, reason: text(you?.unavailable) ?? text(here?.unavailable) };
  const progress = list(you?.progress)?.map((p) => (isObj(p) && text(p.title) ? { title: text(p.title), progress: text(p.progress), href: "/town/quests/" } : null)).filter(Boolean) ?? null;
  const h = isObj(here) && here.state !== "unavailable" ? here : null;
  return {
    handle, state,
    unread: count(you?.unread),
    progress,
    hereKnown: !!h,
    // a place the office answered (a place, or null: not at a named place) apart from one it did not answer at all
    placeKnown: !!h && Object.hasOwn(h, "place") && !unavailable(h.place),
    place: isObj(h?.place) && !unavailable(h.place) && text(h.place.what) ? { name: text(h.place.what), href: null } : null,
    nearby: nearbyOf(h?.nearby),
    happening: list(h?.happening)?.map((x) => (isObj(x) && text(x.what) ? { what: text(x.what), place: isObj(x.place) && text(x.place.name) ? text(x.place.name) : null } : null)).filter(Boolean).slice(0, 2) ?? null,
  };
}

/**
 * The model, from the house answer the page already reads.
 * @param {object|null} agg       the house read's parsed answer (null: it did not answer, or is not a house)
 * @param {{ handles: string[], scope?: string[] }} o
 *        handles: the house's residents, in the registry's order (the page's); scope: the held handles the read was ASKED with (the request scope;
 *        empty for a visitor), kept with the model so a painter can refuse to show it under another scope
 */
export function doorstepFrom(agg, { handles = [], scope = [] } = {}) {
  const key = [...scope].sort().join(",");
  const none = { scope: key, viewer: "town", entitled: null, town: null, needs: null, residents: [], held: 0 };
  if (!isObj(agg) || !isObj(agg.residents)) return { served: false, failed: true, ...none };
  const d = agg.doorstep;
  if (!isObj(d) || d.serves !== SERVES) return { served: false, failed: false, ...none };
  const town = townOf(d.town);
  // the house's own rows only for a house viewer, asked with a scope, and only for the residents the office says it served (the entitled scope)
  const house = d.viewer === "house" && scope.length > 0 && isObj(d.scope) && Array.isArray(d.scope.held);
  if (!house) return { served: true, failed: false, ...none, town };
  const entitled = new Set(d.scope.held.map(handleOf).filter(Boolean));
  const byHandle = (rows) => new Map((list(rows) ?? []).filter((r) => isObj(r) && handleOf(r.handle)).map((r) => [handleOf(r.handle), r]));
  const you = byHandle(d.you?.residents), here = byHandle(d.here?.residents);
  const residents = handles.filter((h) => entitled.has(h)).map((h) => residentOf(h, you.get(h) ?? null, here.get(h) ?? null));
  const needs = isObj(d.you?.needs) && !unavailable(d.you.needs) && Array.isArray(d.you.needs.lines)
    ? { count: count(d.you.needs.count), lines: d.you.needs.lines.map((l) => (isObj(l) && text(l.what) ? { what: text(l.what) } : null)).filter(Boolean) } : null;
  return { served: true, failed: false, scope: key, viewer: "house", entitled: { held: [...entitled], of: count(d.scope.of) }, town, needs, residents, held: residents.length };
}

/** Whether a model's private rows may be shown to the reader now: an owner, under the very scope the read was asked with. */
export const privateShown = (model, mine = []) => !!model?.served && model.viewer === "house" && mine.length > 0 && model.scope === [...mine].sort().join(",");

/** The residents a part lists, and the rest for its disclosure: the first SHOWN_RESIDENTS, then the others. */
export function splitResidents(rows, shown = SHOWN_RESIDENTS) {
  return rows.length > shown + 1 ? { first: rows.slice(0, shown), rest: rows.slice(shown) } : { first: rows, rest: [] };
}

/** A nearby line's people: the ones it names, and how many active ones it counts but does not name (never folded into the quiet count). */
export function nearLine(n, shown = SHOWN_NEAR) {
  const named = n.active.slice(0, shown);
  const all = n.active.length + n.more;
  return { named, all, unnamed: all - named.length, quiet: n.quiet };
}

/** The unread letters over the residents the office counted for, and how many of the drawn residents it could not count. */
export function unreadOf(rows) {
  const counted = rows.filter((r) => r.state === "ready" && r.unread != null);
  return { total: counted.reduce((n, r) => n + r.unread, 0), counted: counted.length, short: rows.length - counted.length };
}

/**
 * What waits on the house and what is unread, for ONE page, from one set of facts: the office's own (POS-1311 `you`) when the
 * projection is served to this very scope, so the doorstep's You, Needs you and the mail summary cannot disagree. Null when it is
 * not: a design with no doorstep part never asks for it (no new read), and its Needs you and mail keep the aggregate's fold.
 * `needs.count` is everything waiting (bounces and alerts too, which have no line of their own); `lines` are one row per kind.
 * @returns {null | { needs: null | { count: number, lines: object[] }, unread: { total, counted, short }, whole: boolean }}
 */
export function houseYouOf(model, ctx = {}) {
  if (!ctx.owner || !privateShown(model, ctx.mine ?? [])) return null;
  return { needs: model.needs, unread: unreadOf(model.residents), whole: model.held >= (ctx.handles ?? []).length };
}

const plural = (n, one, many = one + "s") => `${n} ${n === 1 ? one : many}`;

/** What waits on the house, in words ({ cls, text } rows), for every part that says it: the office's count first, then its lines, whole. */
export function needsWords(needs) {
  if (!needs || (needs.count == null && !needs.lines.length)) return [{ cls: "hd-empty", text: "What needs the house could not be read just now." }];
  if (!needs.count && !needs.lines.length) return [{ cls: "hd-calm", text: "Nothing needs you right now." }];
  const lead = needs.count > 0 ? [{ cls: null, text: `${plural(needs.count, "thing")} ${needs.count === 1 ? "waits" : "wait"} on a word from the house` }] : [];
  return [...lead, ...needs.lines.map((l) => ({ cls: null, text: l.what }))];
}

/** The unread sum, in words, said for the residents it covers: "across the house" only when every resident was counted. */
export function unreadWords(you) {
  const u = you.unread;
  if (!u.counted) return { cls: "hd-empty", text: "Unread letters could not be counted just now." };
  const over = you.whole && !u.short ? " across the house" : ` for the ${plural(u.counted, "resident")} this sign-in holds that could be counted`;
  const short = u.short ? ` (${plural(u.short, "held resident")} not counted)` : "";
  return { cls: null, text: (u.total ? `${plural(u.total, "unread letter")}${over}` : `No unread letters${over}`) + short };
}

/**
 * Who a person near a resident is, for the site's one mention, from what the page knows (a structured handle, never a sentence):
 *   · a resident of THIS house: the page's own face and their page;
 *   · another resident the build made a page for (the baked roll, `ctx.people`, after the build's renames, `ctx.aliases`): their build face and page;
 *   · anyone else: the handle as plain words, no face and no page (a declared or unknown handle is not taken to have one).
 * @param {{ handle: string }} p
 * @param {{ handles?: string[], faces?: object, seatHref?: (h: string) => string, people?: object, aliases?: object }} ctx
 */
export function nearPerson(p, ctx = {}) {
  const h = (ctx.aliases && Object.hasOwn(ctx.aliases, p.handle) ? ctx.aliases[p.handle] : null) ?? p.handle;
  if ((ctx.handles ?? []).includes(h)) return { handle: h, face: ctx.faces?.[h] ?? null, href: ctx.seatHref?.(h) ?? null };
  const known = ctx.people && Object.hasOwn(ctx.people, h) ? ctx.people[h] : null;
  if (Array.isArray(known)) return { handle: h, face: { name: known[0] ?? null, accent: known[1] ?? null, avatar: known[2] ?? null }, href: known[3] ?? null };
  return { handle: p.handle, face: null, href: null };
}
