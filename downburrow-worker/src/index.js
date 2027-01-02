const JSON_HEADERS = { "Content-Type": "application/json; charset=utf-8" };

function corsHeaders(origin, env) {
  const allowed = new Set([
    env.PUBLIC_SITE_ORIGIN,
    "https://xrhrabbithole.com",
    "https://www.xrhrabbithole.com",
    "http://localhost:8765",
    "http://127.0.0.1:8765"
  ]);
  const allow = allowed.has(origin) ? origin : env.PUBLIC_SITE_ORIGIN;
  return {
    "Access-Control-Allow-Origin": allow,
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
    "Access-Control-Allow-Methods": "GET, POST, PUT, OPTIONS",
    Vary: "Origin"
  };
}

function json(data, status, origin, env) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...JSON_HEADERS, ...corsHeaders(origin, env) }
  });
}

function now() {
  return Date.now();
}

function randomToken() {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function configured(env, keys) {
  return keys.every((key) => typeof env[key] === "string" && env[key].trim() !== "" && !String(env[key]).includes("REPLACE"));
}

function prices(env) {
  const pickaxe = env.PRICE_PICKAXE_DROPS || "1000000";
  const drill = env.PRICE_DRILL_DROPS || "1500000";
  const dynamite = env.PRICE_DYNAMITE_DROPS || "2000000";
  const life = env.PRICE_LIFE_DROPS || "500000";
  const rate = Number(env.XRP_USD_RATE || "2.5");
  const discountUsd = Number(env.BUNDLE_DISCOUNT_USD || "1");
  const sum = Number(pickaxe) + Number(drill) + Number(dynamite) + 2 * Number(life);
  const discount = rate > 0 ? Math.round((discountUsd / rate) * 1000000) : 0;
  const bundle = Math.round(Math.max(0, sum - discount) / 10000) * 10000;
  return {
    pickaxe,
    drill,
    dynamite,
    life,
    bundle: env.PRICE_BUNDLE_DROPS || String(bundle)
  };
}

async function readBody(request) {
  try {
    return await request.json();
  } catch {
    return {};
  }
}

async function getSession(request, env) {
  const header = request.headers.get("Authorization") || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";
  if (!token) return null;
  const row = await env.DB.prepare(
    "SELECT sessions.token, sessions.user_id, sessions.expires_at, users.provider, users.guest_id FROM sessions JOIN users ON users.id = sessions.user_id WHERE sessions.token = ?"
  ).bind(token).first();
  if (!row || row.expires_at < now()) return null;
  return row;
}

async function upsertGuestUser(env, guestId) {
  const existing = await env.DB.prepare("SELECT id FROM users WHERE guest_id = ? AND provider = 'guest'").bind(guestId).first();
  if (existing) return existing.id;
  const id = "usr_" + randomToken().slice(0, 16);
  const t = now();
  await env.DB.prepare(
    "INSERT INTO users (id, provider, provider_sub, guest_id, created_at, updated_at) VALUES (?, 'guest', NULL, ?, ?, ?)"
  ).bind(id, guestId, t, t).run();
  return id;
}

async function createSession(env, userId) {
  const token = randomToken();
  const t = now();
  await env.DB.prepare(
    "INSERT INTO sessions (token, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)"
  ).bind(token, userId, t, t + 30 * 24 * 60 * 60 * 1000).run();
  return token;
}

async function mergeGuestSave(env, userId, guestId) {
  if (!guestId) return;
  const guest = await env.DB.prepare("SELECT id FROM users WHERE guest_id = ? AND provider = 'guest'").bind(guestId).first();
  if (!guest) return;
  const guestSave = await env.DB.prepare("SELECT payload FROM saves WHERE user_id = ?").bind(guest.id).first();
  const userSave = await env.DB.prepare("SELECT payload FROM saves WHERE user_id = ?").bind(userId).first();
  if (guestSave && !userSave) {
    await env.DB.prepare("INSERT INTO saves (user_id, payload, updated_at) VALUES (?, ?, ?)").bind(userId, guestSave.payload, now()).run();
  }
}

function redirectWithSession(redirect, token, provider, userId) {
  const url = new URL(redirect);
  url.hash = "session=" + encodeURIComponent(token) + "&provider=" + encodeURIComponent(provider) + "&user=" + encodeURIComponent(userId);
  return Response.redirect(url.toString(), 302);
}

async function handleAuthStatus(env, origin) {
  return json({
    apple: configured(env, ["APPLE_CLIENT_ID", "APPLE_TEAM_ID", "APPLE_KEY_ID", "APPLE_PRIVATE_KEY", "SESSION_SECRET"]),
    google: configured(env, ["GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET", "SESSION_SECRET"]),
    xumm: configured(env, ["XUMM_API_KEY", "XUMM_API_SECRET"]) && env.XRPL_NETWORK === "testnet"
  }, 200, origin, env);
}

async function handleAppleStart(request, env, origin) {
  if (!configured(env, ["APPLE_CLIENT_ID", "APPLE_TEAM_ID", "APPLE_KEY_ID", "APPLE_PRIVATE_KEY", "SESSION_SECRET"])) {
    return json({ error: "Sign in with Apple is not configured." }, 503, origin, env);
  }
  const url = new URL(request.url);
  const redirect = url.searchParams.get("redirect") || env.PUBLIC_SITE_ORIGIN + "/downburrow/";
  const guestId = url.searchParams.get("guestId") || "";
  const state = btoa(JSON.stringify({ redirect, guestId, n: randomToken().slice(0, 8) }));
  const apple = new URL("https://appleid.apple.com/auth/authorize");
  apple.searchParams.set("client_id", env.APPLE_CLIENT_ID);
  apple.searchParams.set("redirect_uri", new URL(request.url).origin + "/api/auth/apple/callback");
  apple.searchParams.set("response_type", "code id_token");
  apple.searchParams.set("response_mode", "form_post");
  apple.searchParams.set("scope", "name email");
  apple.searchParams.set("state", state);
  return Response.redirect(apple.toString(), 302);
}

async function handleGoogleStart(request, env, origin) {
  if (!configured(env, ["GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET", "SESSION_SECRET"])) {
    return json({ error: "Sign in with Google is not configured." }, 503, origin, env);
  }
  const url = new URL(request.url);
  const redirect = url.searchParams.get("redirect") || env.PUBLIC_SITE_ORIGIN + "/downburrow/";
  const guestId = url.searchParams.get("guestId") || "";
  const state = btoa(JSON.stringify({ redirect, guestId, n: randomToken().slice(0, 8) }));
  const google = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  google.searchParams.set("client_id", env.GOOGLE_CLIENT_ID);
  google.searchParams.set("redirect_uri", new URL(request.url).origin + "/api/auth/google/callback");
  google.searchParams.set("response_type", "code");
  google.searchParams.set("scope", "openid email profile");
  google.searchParams.set("state", state);
  return Response.redirect(google.toString(), 302);
}

function decodeJwtPayload(token) {
  const part = token.split(".")[1];
  const padded = part.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((part.length + 3) % 4);
  return JSON.parse(atob(padded));
}

async function finishProviderLogin(env, provider, sub, guestId, redirect) {
  let user = await env.DB.prepare("SELECT id FROM users WHERE provider = ? AND provider_sub = ?").bind(provider, sub).first();
  if (!user) {
    const id = "usr_" + randomToken().slice(0, 16);
    const t = now();
    await env.DB.prepare(
      "INSERT INTO users (id, provider, provider_sub, guest_id, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)"
    ).bind(id, provider, sub, guestId || null, t, t).run();
    user = { id };
  }
  await mergeGuestSave(env, user.id, guestId);
  const token = await createSession(env, user.id);
  return redirectWithSession(redirect, token, provider, user.id);
}

async function handleAppleCallback(request, env) {
  const form = await request.formData();
  const state = JSON.parse(atob(String(form.get("state") || "")));
  const idToken = String(form.get("id_token") || "");
  if (!idToken) return new Response("Apple sign-in failed.", { status: 400 });
  const payload = decodeJwtPayload(idToken);
  if (payload.aud !== env.APPLE_CLIENT_ID) return new Response("Apple token audience mismatch.", { status: 401 });
  return finishProviderLogin(env, "apple", payload.sub, state.guestId, state.redirect);
}

async function handleGoogleCallback(request, env) {
  const url = new URL(request.url);
  const state = JSON.parse(atob(url.searchParams.get("state") || ""));
  const code = url.searchParams.get("code");
  if (!code) return new Response("Google sign-in failed.", { status: 400 });
  const body = new URLSearchParams({
    code,
    client_id: env.GOOGLE_CLIENT_ID,
    client_secret: env.GOOGLE_CLIENT_SECRET,
    redirect_uri: url.origin + "/api/auth/google/callback",
    grant_type: "authorization_code"
  });
  const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body
  });
  if (!tokenRes.ok) return new Response("Google token exchange failed.", { status: 401 });
  const tokens = await tokenRes.json();
  const payload = decodeJwtPayload(tokens.id_token);
  if (payload.aud !== env.GOOGLE_CLIENT_ID) return new Response("Google token audience mismatch.", { status: 401 });
  return finishProviderLogin(env, "google", payload.sub, state.guestId, state.redirect);
}

async function handleGetSave(request, env, origin) {
  const session = await getSession(request, env);
  if (!session) return json({ error: "Sign in required." }, 401, origin, env);
  const row = await env.DB.prepare("SELECT payload, updated_at FROM saves WHERE user_id = ?").bind(session.user_id).first();
  return json({ save: row ? JSON.parse(row.payload) : null, updatedAt: row ? row.updated_at : null }, 200, origin, env);
}

async function handlePutSave(request, env, origin) {
  const session = await getSession(request, env);
  const body = await readBody(request);
  let userId = session && session.user_id;
  if (!userId && body.guestId) userId = await upsertGuestUser(env, body.guestId);
  if (!userId) return json({ error: "Sign in or guest id required." }, 401, origin, env);
  const payload = JSON.stringify(body);
  const t = now();
  await env.DB.prepare(
    "INSERT INTO saves (user_id, payload, updated_at) VALUES (?, ?, ?) ON CONFLICT(user_id) DO UPDATE SET payload = excluded.payload, updated_at = excluded.updated_at"
  ).bind(userId, payload, t).run();
  return json({ ok: true, updatedAt: t }, 200, origin, env);
}

async function xummFetch(env, path, options) {
  return fetch("https://xumm.app/api/v1/platform" + path, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      "X-API-Key": env.XUMM_API_KEY,
      "X-API-Secret": env.XUMM_API_SECRET,
      ...(options && options.headers)
    }
  });
}

async function handleCreatePayload(request, env, origin) {
  if (env.XRPL_NETWORK !== "testnet") {
    return json({ error: "Shop is restricted to XRPL Testnet." }, 400, origin, env);
  }
  if (!configured(env, ["XUMM_API_KEY", "XUMM_API_SECRET"])) {
    return json({ error: "Xaman is not configured." }, 503, origin, env);
  }
  if (!env.XUMM_DESTINATION || env.XUMM_DESTINATION.includes("PLACEHOLDER")) {
    return json({ error: "Set a real XRPL Testnet destination address before selling items." }, 503, origin, env);
  }
  const body = await readBody(request);
  const item = body.item;
  const dropPrices = prices(env);
  if (!dropPrices[item]) return json({ error: "Unknown item." }, 400, origin, env);
  const session = await getSession(request, env);
  const payloadRes = await xummFetch(env, "/payload", {
    method: "POST",
    body: JSON.stringify({
      txjson: {
        TransactionType: "Payment",
        Destination: env.XUMM_DESTINATION,
        Amount: dropPrices[item]
      },
      options: { submit: true, expire: 5 },
      custom_meta: {
        instruction: "Downburrow testnet purchase: " + item,
        identifier: item
      }
    })
  });
  const payload = await payloadRes.json();
  if (!payloadRes.ok || !payload.uuid) {
    return json({ error: "Xaman could not create a payload." }, 502, origin, env);
  }
  const t = now();
  await env.DB.prepare(
    "INSERT INTO shop_orders (uuid, user_id, guest_id, item, drops, destination, status, tx_hash, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, 'pending', NULL, ?, ?)"
  ).bind(payload.uuid, session ? session.user_id : null, body.guestId || null, item, dropPrices[item], env.XUMM_DESTINATION, t, t).run();
  return json({
    uuid: payload.uuid,
    next: payload.next && payload.next.always,
    qr: payload.refs && payload.refs.qr_png,
    network: "testnet"
  }, 200, origin, env);
}

async function verifyTestnetPayment(env, txHash, expectedDrops, destination) {
  const res = await fetch(env.XRPL_RPC || "https://s.altnet.rippletest.net:51234", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      method: "tx",
      params: [{ transaction: txHash, binary: false }]
    })
  });
  const data = await res.json();
  const tx = data && data.result;
  if (!tx || tx.validated !== true) return { ok: false, error: "Transaction is not validated on XRPL Testnet." };
  if (tx.TransactionType !== "Payment") return { ok: false, error: "Transaction is not a Payment." };
  if (tx.Destination !== destination) return { ok: false, error: "Payment destination mismatch." };
  const delivered = (tx.meta && (tx.meta.delivered_amount || tx.meta.DeliveredAmount)) || tx.Amount;
  if (String(delivered) !== String(expectedDrops)) return { ok: false, error: "Payment amount mismatch." };
  if (tx.meta && tx.meta.TransactionResult !== "tesSUCCESS") return { ok: false, error: "Payment did not succeed." };
  return { ok: true };
}

async function handleCheckPayload(request, env, origin) {
  const uuid = new URL(request.url).searchParams.get("uuid");
  if (!uuid) return json({ error: "Missing uuid." }, 400, origin, env);
  const order = await env.DB.prepare("SELECT * FROM shop_orders WHERE uuid = ?").bind(uuid).first();
  if (!order) return json({ error: "Unknown order." }, 404, origin, env);
  if (order.status === "paid") return json({ status: "paid", granted: true, item: order.item }, 200, origin, env);
  if (!configured(env, ["XUMM_API_KEY", "XUMM_API_SECRET"])) {
    return json({ error: "Xaman is not configured." }, 503, origin, env);
  }
  const payloadRes = await xummFetch(env, "/payload/" + uuid, { method: "GET" });
  const payload = await payloadRes.json();
  if (!payload.meta || payload.meta.resolved !== true) {
    return json({ status: "pending" }, 200, origin, env);
  }
  if (payload.meta.signed !== true || !payload.response || !payload.response.txid) {
    await env.DB.prepare("UPDATE shop_orders SET status = 'rejected', updated_at = ? WHERE uuid = ?").bind(now(), uuid).run();
    return json({ status: "rejected", granted: false, error: "The sign request was not signed." }, 200, origin, env);
  }
  const verified = await verifyTestnetPayment(env, payload.response.txid, order.drops, order.destination);
  if (!verified.ok) {
    await env.DB.prepare("UPDATE shop_orders SET status = 'rejected', tx_hash = ?, updated_at = ? WHERE uuid = ?")
      .bind(payload.response.txid, now(), uuid).run();
    return json({ status: "rejected", granted: false, error: verified.error }, 200, origin, env);
  }
  await env.DB.prepare("UPDATE shop_orders SET status = 'paid', tx_hash = ?, updated_at = ? WHERE uuid = ?")
    .bind(payload.response.txid, now(), uuid).run();
  return json({ status: "paid", granted: true, item: order.item, txid: payload.response.txid }, 200, origin, env);
}

async function handleXummWebhook(request, env, origin) {
  const body = await readBody(request);
  const uuid = body && body.payloadResponse && body.payloadResponse.payload_uuidv4;
  if (!uuid) return json({ ok: true }, 200, origin, env);
  const fakeUrl = new URL(request.url);
  fakeUrl.pathname = "/api/xumm/check-payload";
  fakeUrl.search = "?uuid=" + encodeURIComponent(uuid);
  return handleCheckPayload(new Request(fakeUrl.toString(), { method: "GET", headers: request.headers }), env, origin);
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin") || "";
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: corsHeaders(origin, env) });
    }
    const url = new URL(request.url);
    try {
      if (url.pathname === "/api/health") return json({ ok: true, network: env.XRPL_NETWORK }, 200, origin, env);
      if (url.pathname === "/api/auth/status") return handleAuthStatus(env, origin);
      if (url.pathname === "/api/auth/apple/start") return handleAppleStart(request, env, origin);
      if (url.pathname === "/api/auth/apple/callback" && request.method === "POST") return handleAppleCallback(request, env);
      if (url.pathname === "/api/auth/google/start") return handleGoogleStart(request, env, origin);
      if (url.pathname === "/api/auth/google/callback") return handleGoogleCallback(request, env);
      if (url.pathname === "/api/save" && request.method === "GET") return handleGetSave(request, env, origin);
      if (url.pathname === "/api/save" && request.method === "PUT") return handlePutSave(request, env, origin);
      if (url.pathname === "/api/xumm/create-payload" && request.method === "POST") return handleCreatePayload(request, env, origin);
      if (url.pathname === "/api/xumm/check-payload" && request.method === "GET") return handleCheckPayload(request, env, origin);
      if (url.pathname === "/api/xumm/webhook" && request.method === "POST") return handleXummWebhook(request, env, origin);
      return json({ error: "Not found." }, 404, origin, env);
    } catch (err) {
      return json({ error: "Server error." }, 500, origin, env);
    }
  }
};
