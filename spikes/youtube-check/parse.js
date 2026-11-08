// Parses one line of the clip list: a YouTube link or 11-character id, then optional start and end
// times (m:ss or seconds); anything after the end time is a free-text note (e.g. the song name).
// Used by index.html; tested by parse.test.mjs.

const ID = /^[A-Za-z0-9_-]{11}$/;
export const DEFAULT_CLIP = 60; // seconds played when a line gives no end time

export function videoId(text) {
  if (ID.test(text)) return text;
  let url;
  try {
    url = new URL(text);
  } catch {
    return null;
  }
  // youtu.be/ID, youtube.com/watch?v=ID, and /shorts/ID, /embed/ID, /live/ID
  const id = url.hostname === "youtu.be"
    ? url.pathname.slice(1)
    : url.searchParams.get("v") ?? url.pathname.split("/").filter(Boolean).at(-1);
  return id && ID.test(id) ? id : null;
}

export function seconds(text) {
  const m = /^(?:(\d+):)?(\d+)$/.exec(text);
  if (!m) return null;
  return m[1] === undefined ? Number(m[2]) : Number(m[1]) * 60 + Number(m[2]);
}

// Returns null for a blank line, {error} for a bad one, else {videoId, start, end} in seconds.
export function parseLine(line) {
  const [link, from, to] = line.trim().split(/\s+/);
  if (!link) return null;
  const id = videoId(link);
  if (!id) return { error: `Not a YouTube link or id: ${link}` };
  const start = from === undefined ? 0 : seconds(from);
  const end = to === undefined ? (start ?? 0) + DEFAULT_CLIP : seconds(to);
  if (start === null || end === null || end <= start) return { error: `Bad times: ${line.trim()}` };
  return { videoId: id, start, end };
}
