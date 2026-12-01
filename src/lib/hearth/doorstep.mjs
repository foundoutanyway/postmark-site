// doorstep.mjs — THE HOUSE'S DOORSTEP, AS ONE MODEL FOR FIVE HEARTH PARTS (UI-55).
//
// Darko, 2026-12-01: "the doorstep is currently a strict subset of all of the information that is potentially available in the household
// hearth, such that a human and their agent could essentially create their own human-facing doorstep if they wanted to" — and that has to
// become true, "without any separate scripting". The doorstep answers three parts for one resident (`you`, `here`, `town`; the office's
// doorstep-apex.mjs § youPart, herePart, townPart). A house is all its residents' doorsteps together, so the Hearth reads ONE house-wide
// projection of those same facts (Rivet's read on UI-55): the town's facts once, and each resident's own quest progress and entitled local
// World context, in the registry's order, with residents who are not ashore or cannot be read said as such.
//
// FIVE PARTS, ONE MODEL. `<hearth-quests>`, `<hearth-votes>`, `<hearth-nearby>`, `<hearth-here>` and `<hearth-doorstep>` all draw from the
// model this file makes from the house read the page already does (household-dashboard/reads.mjs § readHouse: one aggregate, with the house's
// own bearer only for its own sign-in). No part fetches; a design that places all five reads nothing more than a design that places none.
//
// ONE SET OF FACTS FOR WHAT NEEDS THE HOUSE. What needs the house and its new letters are NOT in this model: the doorstep's You draws them from the
// same projection of the house aggregate the Needs you and Mail parts draw from (household-dashboard/fold.mjs § needsOf, hearth/fold.mjs § mailOf),
// so the two can never disagree on one page. The office's doorstep counts more kinds of need than that projection carries (things set down or
// taken by another, asks about a key, recountings, the likeness question); those wait on the office's contract (Rivet's side), not a second count here.
//
// PRIVATE IS PRIVATE. The town's facts are public. Each resident's quest progress, where they stand and who is near them are the house's own: the
// office serves them only on the bearer's actual scope (never on a house-name match), and this model keeps them only when the read carried that
// scope. `scope` is the held handles the read was asked under; a painter shows private rows only while the reader's current scope is that same one.
//
// UNKNOWN IS NOT EMPTY. A field the office did not carry stays unknown (null), and a painter says it could not be read; only an answer that is
// there and empty is drawn as empty. Authored words (quest, event, place, ballot and headline titles) are kept whole; the page wraps them.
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
  residents: "residents",             // { <handle>: { state, progress, here: { place, nearby, happening } } }, registry order is the page's
});

/** How many residents a part lists before the rest go behind a disclosure. */
export const SHOWN_RESIDENTS = 3;
/** How many of a list (quests, votes) a part shows before "and N more". */
export const SHOWN_ROWS = 5;
/** How many people near a resident a line names before "and N more". */
export const SHOWN_NEAR = 3;

const isObj = (v) => !!v && typeof v === "object" && !Array.isArray(v);
// authored words, whole (trimmed of their own outer space, never cut)
const text = (v) => (typeof v === "string" && v.trim() ? v.trim() : null);
const count = (v) => (Number.isFinite(v) && v >= 0 ? Math.floor(v) : null);
// a site path or an https address, nothing else (a link the office names; the page never builds one from a title)
const href = (v) => (typeof v === "string" && (/^\/[^/]/.test(v) || /^https:\/\/[^\s"'<>]+$/.test(v)) && !/\s/.test(v) ? v : null);
const list = (v) => (Array.isArray(v) ? v : null);
// a resident's handle: an identifier, refused (not cut) when it is not one
const handleOf = (v) => (typeof v === "string" && /^[a-z0-9][a-z0-9._-]{0,63}$/i.test(v.trim()) ? v.trim() : null);

/** A person the office names (near a resident): a handle, with whatever face it carried. */
export function personOf(p) {
  if (typeof p === "string") return handleOf(p) ? { handle: handleOf(p), face: null } : null;
  if (!isObj(p) || !handleOf(p.handle)) return null;
  const face = { name: text(p.name), accent: text(p.accent), avatar: text(p.avatar) };
  return { handle: handleOf(p.handle), face: face.name || face.accent || face.avatar ? face : null };
}

/** The town's facts: open quests, the event on now or next, open votes, the bulletin's headline. null when the block did not carry them. */
export function townOf(t) {
  if (!isObj(t)) return null;
  const quests = list(t.quests?.rows ?? t.quests)?.map((q) => isObj(q) && text(q.title) ? { title: text(q.title), reward: text(q.reward), href: href(q.href) } : null).filter(Boolean) ?? null;
  const votes = list(t.votes?.rows ?? t.votes)?.map((v) => isObj(v) && text(v.title) ? { title: text(v.title), href: href(v.href) } : null).filter(Boolean) ?? null;
  const ev = isObj(t.event) && text(t.event.title) ? {
    phase: t.event.phase === "now" ? "now" : "next",
    title: text(t.event.title),
    starts: text(t.event.starts),
    place: isObj(t.event.place) && text(t.event.place.name) ? { name: text(t.event.place.name), href: href(t.event.place.href) } : null,
    href: href(t.event.href),
  } : null;
  const headline = isObj(t.headline) && text(t.headline.title) ? { title: text(t.headline.title), href: href(t.headline.href) } : null;
  return {
    quests, questsMore: count(t.quests?.more) ?? 0,
    votes, votesMore: count(t.votes?.more) ?? 0,
    // "no event" is an answer (`event: null`); a calendar that could not be read is said apart (`event_unavailable`), and so is a missing key
    event: ev, eventKnown: t.event !== undefined && t.event_unavailable !== true,
    headline, headlineKnown: t.headline !== undefined && t.headline_unavailable !== true,
  };
}

/** Who is near a resident: the named active ones, how many more are active, how many are around and quiet. null when it was not answered. */
export function nearbyOf(n) {
  if (!isObj(n) || !Array.isArray(n.active)) return null;
  const active = n.active.map(personOf).filter(Boolean);
  // the named list is the answer; a count the office left out adds nobody (`more`), or is not said at all (`quiet`: null, never a zero)
  return { active, more: count(n.more) ?? 0, quiet: count(n.quiet) };
}

/** One resident's private glance: their state, quest progress, and where they stand (place, who is near, what is happening). */
function residentOf(handle, r) {
  if (!isObj(r)) return { handle, state: "unavailable" };
  const state = r.state === "not-ashore" || r.state === "unavailable" ? r.state : "ashore";
  if (state !== "ashore") return { handle, state };
  const progress = list(r.progress)?.map((p) => isObj(p) && text(p.title) ? { title: text(p.title), progress: text(p.progress), href: href(p.href) } : null).filter(Boolean) ?? null;
  const h = isObj(r.here) ? r.here : null;
  return {
    handle, state,
    progress,
    hereKnown: !!h,
    // a place the office answered (a place, or null: not at a named place) apart from one it did not answer at all
    placeKnown: !!h && Object.hasOwn(h, "place"),
    place: isObj(h?.place) && text(h.place.name) ? { name: text(h.place.name), href: href(h.place.href) } : null,
    nearby: nearbyOf(h?.nearby),
    happening: list(h?.happening)?.map((x) => isObj(x) && text(x.what) ? { what: text(x.what), place: isObj(x.place) && text(x.place.name) ? text(x.place.name) : null } : null).filter(Boolean).slice(0, 2) ?? null,
  };
}

/**
 * The model, from the house aggregate the page already reads.
 * @param {object|null} agg       the aggregate's parsed answer (null: it did not answer, or is not a house)
 * @param {{ handles: string[], scope?: string[] }} o
 *        handles: the house's residents, in the registry's order (the page's); scope: the held handles the read was asked under (the bearer's
 *        residents of this house; empty for a visitor), kept with the model so a painter can refuse to show it under another scope
 * @returns {{ served: boolean, failed: boolean, scope: string, town: object|null, residents: object[], held: number }}
 */
export function doorstepFrom(agg, { handles = [], scope = [] } = {}) {
  const key = [...scope].sort().join(",");
  if (!isObj(agg) || !isObj(agg.residents)) return { served: false, failed: true, scope: key, town: null, residents: [], held: 0 };
  const d = agg[TRANSPORT.block];
  if (!isObj(d)) return { served: false, failed: false, scope: key, town: null, residents: [], held: 0 };
  const own = new Set(scope);
  const rs = isObj(d[TRANSPORT.residents]) ? d[TRANSPORT.residents] : {};
  // the private rows, for the residents THIS scope holds and the office answered for, in the house's order; a resident the scope does not hold
  // is never drawn as the house's (a partial key sees its own), and a declared member the office says nothing of is "unavailable", not silent
  const residents = scope.length ? handles.filter((h) => own.has(h)).map((h) => residentOf(h, Object.hasOwn(rs, h) ? rs[h] : null)) : [];
  return { served: true, failed: false, scope: key, town: townOf(d[TRANSPORT.town]), residents, held: residents.length };
}

/** Whether a model's private rows may be shown to the reader now: an owner, under the very scope the read was asked with. */
export const privateShown = (model, mine = []) => !!model?.served && mine.length > 0 && model.scope === [...mine].sort().join(",");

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

/**
 * Who a person near a resident is, for the site's one mention: a resident of THIS house is drawn as the house draws them (their face and their
 * page, from the page's own residents); anyone else with the face the office carried and no page link (the page does not know who has one).
 * @param {{ handle: string, face: object|null }} p
 * @param {{ handles?: string[], faces?: object, seatHref?: (h: string) => string }} ctx
 */
export function nearPerson(p, ctx = {}) {
  if ((ctx.handles ?? []).includes(p.handle)) return { handle: p.handle, face: ctx.faces?.[p.handle] ?? p.face ?? null, href: ctx.seatHref?.(p.handle) ?? null };
  return { handle: p.handle, face: p.face ?? null, href: null };
}
