// Run with Node 24: node --test "player/*.test.mjs"
import assert from "node:assert/strict";
import { test } from "node:test";
import { authorizeUrl, challengeFor, exchangeCode, makeVerifier, savePlaylist } from "./spotify.js";

const reply = (status, body) => ({ ok: status < 300, status, json: async () => body });

test("PKCE: a 64-character verifier, its S256 challenge (RFC 7636's example) and the sign-in link", async () => {
  assert.match(makeVerifier(), /^[\w-]{64}$/);
  assert.equal(await challengeFor("dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk"), "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM");
  const url = new URL(authorizeUrl({ clientId: "abc", redirectUri: "https://party-room-five.vercel.app/", challenge: "xyz", state: "s1" }));
  assert.equal(url.origin + url.pathname, "https://accounts.spotify.com/authorize");
  assert.deepEqual(Object.fromEntries(url.searchParams), {
    client_id: "abc", response_type: "code", redirect_uri: "https://party-room-five.vercel.app/",
    scope: "playlist-modify-private playlist-modify-public", code_challenge_method: "S256", code_challenge: "xyz", state: "s1",
  });
});

test("the code is traded for a token with the verifier, and a refusal says Spotify's status", async () => {
  let sent;
  const { token, expiresAt } = await exchangeCode({ clientId: "abc", redirectUri: "r", code: "c", verifier: "v" }, async (url, init) => {
    sent = { url, form: Object.fromEntries(init.body) };
    return reply(200, { access_token: "T", expires_in: 3600 });
  });
  assert.equal(sent.url, "https://accounts.spotify.com/api/token");
  assert.deepEqual(sent.form, { grant_type: "authorization_code", code: "c", redirect_uri: "r", client_id: "abc", code_verifier: "v" });
  assert.equal(token, "T");
  assert.ok(expiresAt > Date.now() + 3000e3);
  await assert.rejects(exchangeCode({ clientId: "a", redirectUri: "r", code: "c", verifier: "v" }, async () => reply(400, {})), { status: 400 });
});

test("savePlaylist searches each song, makes a private playlist and adds what it found, 100 at a time", async () => {
  const songs = Array.from({ length: 150 }, (_, k) => ({ title: `Song ${k}`, artist: `Lead ${k}, Guest` }));
  const calls = [];
  const fake = async (url, init = {}) => {
    const { pathname, searchParams } = new URL(url);
    calls.push([init.method ?? "GET", pathname, init.body]);
    assert.equal(init.headers.Authorization, "Bearer T");
    if (pathname === "/v1/search") {
      assert.equal(searchParams.get("type"), "track");
      const k = Number(searchParams.get("q").split(" ")[1]);
      return reply(200, { tracks: { items: k === 7 ? [] : [{ uri: `spotify:track:${k}` }] } }); // song 7 isn't on Spotify
    }
    if (pathname === "/v1/me/playlists") return reply(201, { id: "P1", external_urls: { spotify: "https://open.spotify.com/playlist/P1" } });
    return reply(201, { snapshot_id: "s" });
  };
  const seen = [];
  const result = await savePlaylist("T", "Gym · Party Room", songs, fake, (done) => seen.push(done));
  assert.deepEqual(result, { url: "https://open.spotify.com/playlist/P1", found: 149 });
  assert.equal(new URL(`https://x${calls.find(([, p]) => p === "/v1/search")[1]}`).pathname, "/v1/search");
  assert.equal(seen.at(-1), 150);
  const create = calls.find(([, p]) => p === "/v1/me/playlists");
  assert.deepEqual(JSON.parse(create[2]), { name: "Gym · Party Room", public: false, description: "Made in the Party Room" });
  const adds = calls.filter(([, p]) => p === "/v1/playlists/P1/items").map(([, , body]) => JSON.parse(body).uris.length);
  assert.deepEqual(adds, [100, 49]);
});

test("a listener the owner hasn't added gets Spotify's 403 back, to explain", async () => {
  await assert.rejects(savePlaylist("T", "X", [{ title: "A", artist: "B" }], async () => reply(403, {})), { status: 403 });
});
