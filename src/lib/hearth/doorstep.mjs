// doorstep.mjs — THE HOUSE'S DOORSTEP, AS ONE MODEL FOR FIVE HEARTH PARTS (UI-55).
//
// Darko, 2026-12-01: "the doorstep is currently a strict subset of all of the information that is potentially available in the household
// hearth, such that a human and their agent could essentially create their own human-facing doorstep if they wanted to" — and that has to
// become true, "without any separate scripting". The doorstep answers three parts for one resident (`you`, `here`, `town`; the office's
// doorstep-apex.mjs § youPart, herePart, townPart). A house is all its residents' doorsteps together, so the Hearth reads ONE house-wide
// projection of those same facts (Rivet's read on UI-55): the town's facts once, Needs-you once, and each resident's own unread, quest
// progress and entitled local World context, in the registry's order, with residents who are not ashore or cannot be read said as such.
//
// FIVE PARTS, ONE MODEL. `<hearth-quests>`, `<hearth-votes>`, `<hearth-nearby>`, `<hearth-here>` and `<hearth-doorstep>` all draw from the
// model this file makes from the house read the page already does (household-dashboard/reads.mjs § readHouse: one aggregate, with the house's
// own bearer only for its own sign-in). No part fetches; a design that places all five reads nothing more than a design that places none.
//
// PRIVATE IS PRIVATE. The town's facts are public. What needs the house, its residents' unread mail and quest progress, and where they stand and
// who is near them are the house's own: the office serves them only on the bearer's actual scope (never on a house-name match), and this model
// keeps them only when the read carried that scope. `scope` is the held handles the read was asked under; a painter shows private rows only while
// the reader's current scope is that same one, so a sign-out or a change of sign-in never shows the last reader's rows while a new read is out.
//
// TRANSPORT: PROVISIONAL, THE OFFICE'S TO NAME. The office serves this projection as part of the house aggregate (Rivet's side of UI-55). Its
// field names are the office's contract and are not settled; every name the site reads is in `TRANSPORT` below and read only by `doorstepFrom`,
// so integrating the office's names is a change to this one adapter. Until the office serves it, the aggregate carries no block, the model says
// `served: false`, and every part draws nothing (the Hearth's rule: a part with nothing to draw yet takes no room and says nothing). Nothing here
// stands in for a live answer.
//
// Pure: no DOM, no fetch.

/** The office's names for the projection, in one place (PROVISIONAL until the office's contract settles them). */
export const TRANSPORT = Object.freeze({
  block: "doorstep",                  // the house aggregate's key for the projection
  town: "town",                       // { quests, event, votes, headline }: public, once for the town
  needsYou: "needs_you",              // [{ what }]: the house's, once (owner scope only)
  residents: "residents",             // { <handle>: { state, unread, progress, here } }, registry order is the page's
});

/** How many residents a part lists before the rest go behind a disclosure. */
export const SHOWN_RESIDENTS = 3;
/** How many of a list (quests, votes) a part shows before "and N more". */
export const SHOWN_ROWS = 5;

const isObj = (v) => !!v && typeof v === "object" && !Array.isArray(v);
const text = (v, max = 200) => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : null);
const count = (v) => (Number.isFinite(v) && v >= 0 ? Math.floor(v) : null);
// a site path or an https address, nothing else (a link the office names; the page never builds one from a title)
const href = (v) => (typeof v === "string" && (/^\/[^/]/.test(v) || /^https:\/\/[^\s"'<>]+$/.test(v)) && !/\s/.test(v) ? v : null);
const list = (v) => (Array.isArray(v) ? v : null);

/** A person the office names (near a resident): a handle, with whatever face it carried. */
function personOf(p) {
  if (typeof p === "string") return text(p, 64) ? { handle: p.trim(), face: null } : null;
  if (!isObj(p) || !text(p.handle, 64)) return null;
  const face = { name: text(p.name, 80), accent: text(p.accent, 16), avatar: text(p.avatar, 2048) };
  return { handle: p.handle.trim(), face: face.name || face.accent || face.avatar ? face : null };
}

/** The town's facts: open quests, the event on now or next, open votes, the bulletin's headline. null when the block did not carry them. */
export function townOf(t) {
  if (!isObj(t)) return null;
  const quests = list(t.quests?.rows ?? t.quests)?.map((q) => isObj(q) && text(q.title) ? { title: text(q.title), reward: text(q.reward, 120), href: href(q.href) } : null).filter(Boolean) ?? null;
  const votes = list(t.votes?.rows ?? t.votes)?.map((v) => isObj(v) && text(v.title) ? { title: text(v.title), href: href(v.href) } : null).filter(Boolean) ?? null;
  const ev = isObj(t.event) && text(t.event.title) ? {
    phase: t.event.phase === "now" ? "now" : "next",
    title: text(t.event.title),
    starts: text(t.event.starts, 64),
    place: isObj(t.event.place) && text(t.event.place.name) ? { name: text(t.event.place.name, 80), href: href(t.event.place.href) } : null,
    href: href(t.event.href),
  } : null;
  const headline = isObj(t.headline) && text(t.headline.title) ? { title: text(t.headline.title), href: href(t.headline.href) } : null;
  return {
    quests, questsMore: count(t.quests?.more) ?? 0,
    votes, votesMore: count(t.votes?.more) ?? 0,
    // "no event" is an answer (`event: null`); a calendar that could not be read is said apart (`event_unavailable`)
    event: ev, eventKnown: t.event !== undefined && t.event_unavailable !== true,
    headline, headlineKnown: t.headline !== undefined && t.headline_unavailable !== true,
  };
}

/** One resident's private glance: their state, unread, quest progress and where they stand. */
function residentOf(handle, r) {
  if (!isObj(r)) return { handle, state: "unavailable" };
  const state = r.state === "not-ashore" || r.state === "unavailable" ? r.state : "ashore";
  if (state !== "ashore") return { handle, state };
  const progress = list(r.progress)?.map((p) => isObj(p) && text(p.title) ? { title: text(p.title), progress: text(p.progress, 80), href: href(p.href) } : null).filter(Boolean) ?? null;
  const h = isObj(r.here) ? r.here : null;
  const nearby = isObj(h?.nearby) ? {
    active: (list(h.nearby.active) ?? []).map(personOf).filter(Boolean),
    more: count(h.nearby.more) ?? 0,
    quiet: count(h.nearby.quiet) ?? 0,
  } : null;
  return {
    handle, state,
    unread: count(r.unread),
    progress,
    place: isObj(h?.place) && text(h.place.name) ? { name: text(h.place.name, 80), href: href(h.place.href) } : null,
    nearby,
    happening: list(h?.happening)?.map((x) => isObj(x) && text(x.what) ? { what: text(x.what), place: isObj(x.place) && text(x.place.name) ? text(x.place.name, 80) : null } : null).filter(Boolean).slice(0, 2) ?? null,
    hereKnown: !!h,
  };
}

/**
 * The model, from the house aggregate the page already reads.
 * @param {object|null} agg       the aggregate's parsed answer (null: it did not answer, or is not a house)
 * @param {{ handles: string[], scope?: string[] }} o
 *        handles: the house's residents, in the registry's order (the page's); scope: the held handles the read was asked under (the bearer's
 *        residents of this house; empty for a visitor), kept with the model so a painter can refuse to show it under another scope
 * @returns {{ served: boolean, failed: boolean, scope: string, town: object|null, needsYou: object[]|null, residents: object[], held: number }}
 */
export function doorstepFrom(agg, { handles = [], scope = [] } = {}) {
  const key = [...scope].sort().join(",");
  if (!isObj(agg) || !isObj(agg.residents)) return { served: false, failed: true, scope: key, town: null, needsYou: null, residents: [], held: 0 };
  const d = agg[TRANSPORT.block];
  if (!isObj(d)) return { served: false, failed: false, scope: key, town: null, needsYou: null, residents: [], held: 0 };
  const own = new Set(scope);
  const rs = isObj(d[TRANSPORT.residents]) ? d[TRANSPORT.residents] : {};
  // the private rows, for the residents THIS scope holds and the office answered for, in the house's order; a resident the scope does not hold
  // is never drawn as the house's (a partial key sees its own), and a declared member the office says nothing of is "unavailable", not silent
  const residents = scope.length ? handles.filter((h) => own.has(h)).map((h) => residentOf(h, Object.hasOwn(rs, h) ? rs[h] : null)) : [];
  const needs = list(d[TRANSPORT.needsYou]);
  return {
    served: true, failed: false, scope: key,
    town: townOf(d[TRANSPORT.town]),
    needsYou: scope.length && needs ? needs.map((n) => (isObj(n) && text(n.what, 240) ? { what: text(n.what, 240), href: href(n.href) } : null)).filter(Boolean) : null,
    residents,
    held: residents.length,
  };
}

/** Whether a model's private rows may be shown to the reader now: an owner, under the very scope the read was asked with. */
export const privateShown = (model, mine = []) => !!model?.served && mine.length > 0 && model.scope === [...mine].sort().join(",");

/** The residents a part lists, and the rest for its disclosure: the first SHOWN_RESIDENTS, then the others. */
export function splitResidents(rows, shown = SHOWN_RESIDENTS) {
  return rows.length > shown + 1 ? { first: rows.slice(0, shown), rest: rows.slice(shown) } : { first: rows, rest: [] };
}

/** The house's unread letters, once: the sum over the residents the office counted, and whether any it could not count. */
export function unreadOf(rows) {
  const counted = rows.filter((r) => r.state === "ashore" && r.unread != null);
  return { total: counted.reduce((n, r) => n + r.unread, 0), counted: counted.length, short: rows.length - counted.length };
}
