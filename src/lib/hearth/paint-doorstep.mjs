// paint-doorstep.mjs — the live half of the doorstep's five Hearth parts (UI-55): quests, votes, nearby, here, and the whole doorstep.
//
// ONE MODEL, EVERY PART, EACH IN ITS OWN ROOT. All five read `reads.doorstep` (hearth/doorstep.mjs § doorstepFrom, from the house read the page already
// does), and each part is painted inside its own `[data-hx-dq]` root, so a design that places the whole `doorstep` beside the four small parts draws
// each once, with no hook or id shared and nothing read twice.
//
// WHAT IS DRAWN WHEN. Until the house read has answered, a part draws nothing (the Hearth's rule for a part with nothing yet). A house read that did not
// answer is said on the part ("could not be read just now"), never drawn as nothing or a zero. An office that answers without the doorstep (it does not
// serve it yet) leaves every part hidden. A list that answered empty says so in its own words ("No open votes right now"). Each line says which.
//
// PRIVATE ROWS ARE THE READER'S OWN SCOPE'S. The house's own half (`data-private`: what needs it, unread, quest progress, where its residents are and who is
// near them) is drawn only for an owner, and only while the reader's current held residents are the very ones the read was asked under (privateShown): a
// sign-out, or another sign-in, hides it at once, before any new read lands. A partial sign-in sees only the residents it holds, and says so.
//
// TEXT ONLY. Every title the town or a resident wrote goes in through textContent; residents are the site's one mention (resident-mention.mjs § mentionNode);
// links are only the ones the model admitted (a site path or https).

import { privateShown, splitResidents, unreadOf, SHOWN_ROWS } from "./doorstep.mjs";
import { mentionModel, mentionNode } from "../resident-mention.mjs";

const el = (tag, cls, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
};
const plural = (n, one, many = one + "s") => `${n} ${n === 1 ? one : many}`;
const link = (title, href) => {
  if (!href) return el("span", "hx-dq-title", title);
  const a = el("a", "hx-dq-title", title);
  a.href = href;
  return a;
};
const said = (box, text, cls = "hd-empty") => box.appendChild(el(box.tagName === "UL" ? "li" : "p", cls, text));

/** A resident of this house, as the site names residents: their picture, then their name in their colour, to their own page. */
function houseMention(h, ctx) {
  return mentionNode(document, mentionModel({ handle: h, face: ctx.faces?.[h] ?? null, href: ctx.seatHref?.(h) ?? null }), { cls: "hx-who" });
}
/** Someone near a resident: the face the office carried, no page link (the page does not know which residents have one). */
function nearMention(p) {
  return mentionNode(document, mentionModel({ handle: p.handle, face: p.face }), { cls: "hx-who" });
}

// ── the town's half (public) ────────────────────────────────────────────────

function questRows(ul, town) {
  if (!town || town.quests == null) return said(ul, "The quest board could not be read just now.");
  if (!town.quests.length) return said(ul, "No open quests right now.");
  for (const q of town.quests.slice(0, SHOWN_ROWS)) {
    const li = el("li");
    li.append(link(q.title, q.href));
    if (q.reward) li.append(el("span", "hx-dq-sub", ` — ${q.reward}`));
    ul.appendChild(li);
  }
  const more = town.quests.length - Math.min(town.quests.length, SHOWN_ROWS) + town.questsMore;
  if (more > 0) said(ul, `and ${plural(more, "more open quest")}`, "hx-dq-more");
}

function voteRows(ul, town) {
  if (!town || town.votes == null) return said(ul, "The town’s votes could not be read just now.");
  if (!town.votes.length) return said(ul, "No open votes right now.");
  for (const v of town.votes.slice(0, SHOWN_ROWS)) ul.appendChild(el("li")).append(link(v.title, v.href));
  const more = town.votes.length - Math.min(town.votes.length, SHOWN_ROWS) + town.votesMore;
  if (more > 0) said(ul, `and ${plural(more, "more open vote")}`, "hx-dq-more");
}

/** The doorstep's town lines: open quests (a count and the first), the event on now or next, open votes, the headline. */
function townLines(ul, town) {
  if (!town) return said(ul, "The town’s facts could not be read just now.");
  const line = (label, ...nodes) => { const li = el("li"); li.append(el("span", "hx-ds-k", label), ...nodes); ul.appendChild(li); };
  if (town.quests == null) line("Quests", el("span", "hd-empty", "could not be read"));
  else if (!town.quests.length) line("Quests", el("span", null, "none open"));
  else {
    const n = town.quests.length + town.questsMore;
    line("Quests", el("span", null, `${plural(n, "open quest")}: `), link(town.quests[0].title, town.quests[0].href), ...(n > 1 ? [el("span", "hx-dq-sub", ", …")] : []));
  }
  if (!town.eventKnown) line("Event", el("span", "hd-empty", "the calendar could not be read"));
  else if (!town.event) line("Event", el("span", null, "nothing on the calendar"));
  else {
    const e = town.event;
    line(e.phase === "now" ? "On now" : "Next", link(e.title, e.href),
      ...(e.place ? [el("span", "hx-dq-sub", ", at "), link(e.place.name, e.place.href)] : []),
      ...(e.phase === "next" && e.starts ? [el("span", "hx-dq-sub", ` · ${e.starts}`)] : []));
  }
  if (town.votes == null) line("Votes", el("span", "hd-empty", "could not be read"));
  else line("Votes", ...(town.votes.length ? [el("span", null, `${plural(town.votes.length + town.votesMore, "open vote")}: `), link(town.votes[0].title, town.votes[0].href)] : [el("span", null, "none open")]));
  if (!town.headlineKnown) line("Bulletin", el("span", "hd-empty", "could not be read"));
  else if (town.headline) line("Bulletin", link(town.headline.title, town.headline.href));
}

// ── the house's half (private) ──────────────────────────────────────────────

/** Rows of residents, the first few shown and the rest behind a disclosure the keyboard opens (a <details>), so fourteen never bury the part. */
function residentRows(box, rows, ctx, draw) {
  const { first, rest } = splitResidents(rows);
  const ul = el("ul", "hx-list hx-dq-rows");
  for (const r of first) ul.appendChild(draw(r));
  box.appendChild(ul);
  if (rest.length) {
    const more = el("details", "hx-dq-all");
    more.appendChild(el("summary", null, plural(rest.length, "more resident")));
    const ul2 = el("ul", "hx-list hx-dq-rows");
    for (const r of rest) ul2.appendChild(draw(r));
    more.appendChild(ul2);
    box.appendChild(more);
  }
}

/** A resident the office could not answer for, said as such (never left out, never a zero). */
const stateWords = (r) => (r.state === "not-ashore" ? "not ashore" : "could not be read just now");

function progressRow(r, ctx) {
  const li = el("li", "hx-dq-row");
  li.append(houseMention(r.handle, ctx));
  if (r.state !== "ashore") { li.append(el("span", "hd-empty", ` · ${stateWords(r)}`)); return li; }
  if (r.progress == null) { li.append(el("span", "hd-empty", " · quest progress could not be read")); return li; }
  if (!r.progress.length) { li.append(el("span", "hx-dq-sub", " · no quests under way")); return li; }
  const q = el("span", "hx-dq-steps");
  r.progress.slice(0, 3).forEach((p, i) => {
    q.append(el("span", null, i ? "; " : " · "), link(p.title, p.href));
    if (p.progress) q.append(el("span", "hx-dq-sub", ` (${p.progress})`));
  });
  if (r.progress.length > 3) q.append(el("span", "hx-dq-sub", `; and ${r.progress.length - 3} more`));
  li.append(q);
  return li;
}

function nearbyRow(r, ctx) {
  const li = el("li", "hx-dq-row");
  li.append(houseMention(r.handle, ctx));
  if (r.state !== "ashore") { li.append(el("span", "hd-empty", ` · ${stateWords(r)}`)); return li; }
  const n = r.nearby;
  if (!n) { li.append(el("span", "hd-empty", " · who is near could not be read")); return li; }
  const all = n.active.length + n.more;
  if (!all) { li.append(el("span", "hx-dq-sub", n.quiet ? ` · ${plural(n.quiet, "resident")} around, none active lately` : " · nobody else within reach")); return li; }
  const who = el("span", "hx-dq-near");
  who.append(el("span", null, ` · ${plural(all, "resident")} active near: `));
  n.active.slice(0, 3).forEach((p, i) => { if (i) who.append(", "); who.append(nearMention(p)); });
  if (all > 3) who.append(el("span", "hx-dq-sub", ", …"));
  if (n.quiet) who.append(el("span", "hx-dq-sub", ` (${n.quiet} more around, quiet)`));
  li.append(who);
  return li;
}

function hereRow(r, ctx) {
  const li = el("li", "hx-dq-row");
  li.append(houseMention(r.handle, ctx));
  if (r.state !== "ashore") { li.append(el("span", "hd-empty", ` · ${stateWords(r)}`)); return li; }
  if (!r.hereKnown) { li.append(el("span", "hd-empty", " · where they are could not be read")); return li; }
  li.append(el("span", null, " → "), r.place ? link(r.place.name, r.place.href) : el("span", "hx-dq-sub", "somewhere unnamed"));
  for (const h of r.happening ?? []) li.append(el("span", "hx-dq-sub", ` · ${h.what}${h.place ? `, at ${h.place}` : ""}`));
  return li;
}

/** "This sign-in holds 3 of the house's 14 residents": a partial key is told what it sees, never shown the house as if it were all. */
function scopeNote(box, model, ctx) {
  if (model.held < ctx.handles.length) said(box, `This sign-in holds ${model.held} of the house’s ${plural(ctx.handles.length, "resident")}; the others’ rows are not shown here.`, "hx-dq-scope");
}

// ── the parts ───────────────────────────────────────────────────────────────

function paintQuests(part, model, mine, ctx) {
  const ul = part.querySelector("[data-hx-dq-quests]");
  ul.textContent = "";
  questRows(ul, model.town);
  const own = part.querySelector("[data-hx-dq-progress]");
  const rows = own.querySelector("[data-hx-dq-progress-rows]");
  rows.textContent = "";
  if (!mine || !model.residents.length) { own.hidden = true; return; }
  residentRows(rows, model.residents, ctx, (r) => progressRow(r, ctx), "residents");
  scopeNote(rows, model, ctx);
  own.hidden = false;
}

function paintVotes(part, model) {
  const ul = part.querySelector("[data-hx-dq-votes]");
  ul.textContent = "";
  voteRows(ul, model.town);
}

function paintOwnRows(part, model, mine, ctx, row) {
  if (!mine || !model.residents.length) { part.hidden = true; return false; }
  const box = part.querySelector("[data-hx-dq-rows]");
  box.textContent = "";
  residentRows(box, model.residents, ctx, (r) => row(r, ctx), "residents");
  scopeNote(box, model, ctx);
  return true;
}

function paintWhole(part, model, mine, ctx) {
  const you = part.querySelector('[data-hx-ds="you"]'), here = part.querySelector('[data-hx-ds="here"]'), town = part.querySelector('[data-hx-ds="town"]');
  const townList = town.querySelector("[data-hx-ds-rows]");
  townList.textContent = "";
  townLines(townList, model.town);
  for (const box of [you, here]) box.querySelector("[data-hx-ds-rows]").textContent = "";
  if (!mine || !model.residents.length) { you.hidden = true; here.hidden = true; return; }
  // YOU: what needs the house, once; the house's unread, once; then each resident's quest progress
  const yb = you.querySelector("[data-hx-ds-rows]");
  const yl = el("ul", "hx-list");
  if (model.needsYou == null) yl.appendChild(el("li", "hd-empty", "What needs the house could not be read just now."));
  else if (!model.needsYou.length) yl.appendChild(el("li", "hd-calm", "Nothing waits on a word from the house."));
  else for (const n of model.needsYou) yl.appendChild(el("li")).append(link(n.what, n.href));
  const u = unreadOf(model.residents);
  if (u.counted) yl.appendChild(el("li", null, u.total ? `${plural(u.total, "unread letter")} across the house${u.short ? ` (${plural(u.short, "resident")} not counted)` : ""}` : `No unread letters${u.short ? ` (${plural(u.short, "resident")} not counted)` : ""}`));
  else yl.appendChild(el("li", "hd-empty", "Unread letters could not be counted just now."));
  yb.appendChild(yl);
  const withProgress = model.residents.filter((r) => r.state !== "ashore" || r.progress == null || r.progress.length);
  if (withProgress.length) residentRows(yb, withProgress, ctx, (r) => progressRow(r, ctx), "residents");
  scopeNote(yb, model, ctx);
  you.hidden = false;
  // HERE: each resident → where they stand, who is near, what is happening
  const hb = here.querySelector("[data-hx-ds-rows]");
  residentRows(hb, model.residents, ctx, (r) => {
    const li = hereRow(r, ctx);
    if (r.state === "ashore" && r.nearby) {
      const near = nearbyRow(r, ctx);
      near.firstChild.remove();   // the resident is already named at the start of the line
      li.append(...near.childNodes);
    }
    return li;
  }, "residents");
  here.hidden = false;
}

/**
 * Paint every doorstep part on the stage from the one model. `ctx.mine` is the reader's held residents of this house now; `ctx.reading` what is still out.
 */
export function paintDoorstep(root, reads, ctx) {
  const parts = [...root.querySelectorAll("[data-hx-dq]")];
  if (!parts.length) return;
  const model = reads?.doorstep ?? null;
  const reading = (ctx.reading?.residents ?? []).length > 0;
  const mine = privateShown(model, ctx.mine ?? []);
  for (const part of parts) {
    const kind = part.dataset.hxDq;
    // nothing yet (still reading), or an office that does not serve the doorstep: the part takes no room and says nothing
    if (!model || reading || (!model.served && !model.failed)) { part.hidden = true; continue; }
    if (model.failed) {
      // the house read did not answer: a public part says so; a private one says so only to the house's own reader
      const own = kind === "nearby" || kind === "here";
      if (own && !(ctx.owner)) { part.hidden = true; continue; }
      let box = part.querySelector(":scope > [data-hx-dq-failed]");
      if (!box) { box = el("p", "hd-empty", "The house’s doorstep could not be read just now."); box.dataset.hxDqFailed = ""; part.append(box); }
      for (const c of part.children) if (c !== box && c.tagName !== "H2" && !c.matches("[data-hearth-part='caption']")) c.hidden = true;
      part.hidden = false;
      continue;
    }
    part.querySelector(":scope > [data-hx-dq-failed]")?.remove();
    for (const c of part.children) if (c.hidden && !c.matches("[data-private]")) c.hidden = false;
    if (kind === "quests") paintQuests(part, model, mine, ctx);
    else if (kind === "votes") paintVotes(part, model);
    else if (kind === "nearby") { if (!paintOwnRows(part, model, mine, ctx, nearbyRow)) continue; }
    else if (kind === "here") { if (!paintOwnRows(part, model, mine, ctx, hereRow)) continue; }
    else if (kind === "doorstep") paintWhole(part, model, mine, ctx);
    part.hidden = false;
  }
}
