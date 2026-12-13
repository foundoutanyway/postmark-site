// media-door.mjs — ONE OWNER for "is this URL the town's own media door?"
//
// The rule used to live unexported inside tools/lib/town.mjs, where the
// resident-profile reader applies it at BUILD time (postmark#2950: a settled
// avatar_url is admitted onto a resident's page only when it is the town's own
// door, so a PROFILE.md cannot point the site's <img> at a third-party host).
// The world cockpit reads the same field at RUNTIME, in the browser, and had no
// origin check at all — the same question answered in two places, one of them
// not answering it.
//
// So the predicate moved here and both readers call it. This module is
// deliberately PURE — no node builtins, no fs, no yaml, nothing that cannot be
// bundled into a client <script> — because src/lib/world-cockpit.mjs ships to
// the browser. `URL` is the only thing it stands on, and that is a global in
// both runtimes. If this file ever needs a node import, the two readers have
// stopped sharing a question and it should split again rather than grow one.
//
// WHY A WHOLE MODULE FOR FOUR LINES: the alternative is the rule written twice,
// and the failure mode of the second copy is silent — the day the door moves to
// another host the build-time reader refuses and the browser reader keeps
// drawing, or the reverse, and nothing reds.

/** The one host the town serves resident media from. */
export const TOWN_MEDIA_HOST = "media.postmark.town";

/**
 * True when `value` is a URL at the town's own media door.
 *
 * https, that exact host, a path under /media/, and something after it — a bare
 * `https://media.postmark.town/media/` names no object and is refused with
 * everything else. Anything `new URL()` cannot parse (a rooted path, a
 * basename, a protocol-relative form, an empty string) is not a URL at this
 * door and is false; callers that legitimately accept a rooted local path test
 * for that separately, because it is a different claim.
 */
export function atTownMediaDoor(value) {
  let url;
  try { url = new URL(value); } catch { return false; }
  return url.protocol === "https:"
    && url.host === TOWN_MEDIA_HOST
    && url.pathname.startsWith("/media/")
    && url.pathname.length > "/media/".length;
}

/** The door's small copies (Office src/media.mjs § the small copies: THUMB_VARIANTS 96 and 256, for THUMB_FORMATS jpg, png and webp). */
export const TOWN_MEDIA_COPY_SIZES = Object.freeze([96, 256]);
export const TOWN_MEDIA_COPY_FORMATS = Object.freeze(["jpg", "png", "webp"]);

/**
 * The URL of the door's own small copy of a picture, or null. Beside each raster original at `media/<household>/<sha256>.<ext>` the door
 * mints `<sha256>-96.<ext>` (96×96) and `<sha256>-256.<ext>` (256×286), names "the viewer can DERIVE from the original's url without asking
 * anyone" (Office thumbObjectKey). Only that exact shape is derived: any other URL (another host, an SVG, a rooted path, a query, a name
 * that is not a content address) has no copy to name, and a caller that wants a small picture shows none rather than guess one or fall back
 * to the full upload. A copy the door could not mint simply fails to load, as any picture can.
 */
export function townMediaCopy(value, size) {
  if (!TOWN_MEDIA_COPY_SIZES.includes(size) || !atTownMediaDoor(value)) return null;
  const url = new URL(value);
  if (url.search || url.hash || url.port || url.username || url.password) return null;
  const m = /^\/media\/([^/]+)\/([0-9a-f]{64})\.([a-z]+)$/.exec(url.pathname);
  if (!m || !TOWN_MEDIA_COPY_FORMATS.includes(m[3])) return null;
  return `https://${TOWN_MEDIA_HOST}/media/${m[1]}/${m[2]}-${size}.${m[3]}`;
}
