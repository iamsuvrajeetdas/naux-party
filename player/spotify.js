// Save to Spotify: a set becomes a private playlist in the listener's own Spotify, straight from the browser.
// It signs in with Spotify's Authorization Code with PKCE flow, which needs no server and no secret. Spotify
// only lets an app in development mode work for the 5 people its owner adds in the dashboard, and the owner
// needs Premium; everyone else uses Copy for Spotify.

// The owner's app in the Spotify dashboard. A client ID is public (this flow has no secret); empty hides the button.
export const SPOTIFY_CLIENT_ID = "1503d30c3bd44d0b8a3a1f4b0411e655";

const AUTHORIZE = "https://accounts.spotify.com/authorize";
const TOKEN = "https://accounts.spotify.com/api/token";
const API = "https://api.spotify.com/v1";
const SCOPES = "playlist-modify-private playlist-modify-public";

const base64url = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

// A random 64-character code verifier, and its S256 challenge (RFC 7636).
export const makeVerifier = () => base64url(crypto.getRandomValues(new Uint8Array(48)));
export const challengeFor = async (verifier) => base64url(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier)));

export const authorizeUrl = ({ clientId, redirectUri, challenge, state }) => `${AUTHORIZE}?${new URLSearchParams({
  client_id: clientId, response_type: "code", redirect_uri: redirectUri, scope: SCOPES,
  code_challenge_method: "S256", code_challenge: challenge, state,
})}`;

const failed = async (res, what) => Object.assign(new Error(`${what}: Spotify answered ${res.status}`), { status: res.status });

// Trades the code Spotify sent back for an access token, good for an hour.
export async function exchangeCode({ clientId, redirectUri, code, verifier }, fetchImpl = fetch) {
  const res = await fetchImpl(TOKEN, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "authorization_code", code, redirect_uri: redirectUri, client_id: clientId, code_verifier: verifier }),
  });
  if (!res.ok) throw await failed(res, "Signing in");
  const { access_token: token, expires_in: seconds } = await res.json();
  return { token, expiresAt: Date.now() + (seconds - 60) * 1000 };
}

// Makes a private playlist of the songs: each is searched by title and lead artist, and the top match is added.
// `progress(done, total)` hears about each search. Returns the playlist's link and how many songs were found.
export async function savePlaylist(token, name, songs, fetchImpl = fetch, progress = () => {}) {
  const call = async (path, options = {}) => {
    const res = await fetchImpl(`${API}${path}`, { ...options, headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" } });
    if (!res.ok) throw await failed(res, path.split("?")[0]);
    return res.json();
  };
  const uris = [];
  for (const [i, song] of songs.entries()) {
    const found = await call(`/search?${new URLSearchParams({ q: `${song.title} ${song.artist.split(/,|&/)[0].trim()}`, type: "track", limit: "1" })}`);
    const uri = found.tracks?.items?.[0]?.uri;
    if (uri) uris.push(uri);
    progress(i + 1, songs.length);
  }
  const playlist = await call("/me/playlists", { method: "POST", body: JSON.stringify({ name, public: false, description: "Made in the Party Room" }) });
  for (let i = 0; i < uris.length; i += 100) {
    await call(`/playlists/${playlist.id}/items`, { method: "POST", body: JSON.stringify({ uris: uris.slice(i, i + 100) }) });
  }
  return { url: playlist.external_urls?.spotify ?? `https://open.spotify.com/playlist/${playlist.id}`, found: uris.length };
}
