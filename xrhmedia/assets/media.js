/**
 * XRH Media wire feed
 *
 * SAMPLE / PLACEHOLDER headlines are used until ACE's live endpoint is ready.
 * Live hook:
 *   1. Set WIRE_FEED_URL to ACE's JSON or RSS endpoint.
 *   2. Map the payload into { desk, headline } objects in normalizeWireItems().
 *   3. SAMPLE_WIRE remains the fallback if the request fails or returns empty.
 */
const WIRE_FEED_URL = null; // e.g. "https://acecapitalgroup.io/api/xrh-wire.json"

const SAMPLE_WIRE = [
  { desk: "XRPL", headline: "SAMPLE — AMM pools rebalance XRP/RLUSD as ledger close times hold steady" },
  { desk: "MACRO", headline: "SAMPLE — US 10Y yield watch: Treasury auction calendar in focus" },
  { desk: "FED", headline: "SAMPLE — FOMC minutes due; policy-path pricing updates on the wire" },
  { desk: "SEC", headline: "SAMPLE — EDGAR flags new 8-K filings from digital-asset issuers" },
  { desk: "XRPL WEEKLY", headline: "SAMPLE — Desk update: Issue #11 rundown in production" },
  { desk: "XRPL", headline: "SAMPLE — DEX offer flow rises on major pairs during the US session" },
  { desk: "MARKETS", headline: "SAMPLE — Dollar index and risk assets mixed into the close" },
  { desk: "DISCLOSURES", headline: "SAMPLE — Holdings and sponsor notes refreshed on the standards desk" },
  { desk: "XRPL", headline: "SAMPLE — Validator amendment watch continues ahead of the next flag window" },
  { desk: "MACRO", headline: "SAMPLE — Fed speakers on deck; rates desk monitoring front-end yields" }
];

function normalizeWireItems(payload) {
  if (!payload) return [];
  const rows = Array.isArray(payload) ? payload : payload.items || payload.headlines || [];
  return rows
    .map((row) => ({
      desk: String(row.desk || row.category || "WIRE").toUpperCase(),
      headline: String(row.headline || row.title || "").trim()
    }))
    .filter((row) => row.headline);
}

async function loadWireItems() {
  if (!WIRE_FEED_URL) return SAMPLE_WIRE;

  try {
    const response = await fetch(WIRE_FEED_URL, { headers: { Accept: "application/json, application/rss+xml, text/xml" } });
    if (!response.ok) throw new Error("Wire feed request failed");
    const contentType = response.headers.get("content-type") || "";

    if (contentType.includes("json")) {
      const items = normalizeWireItems(await response.json());
      return items.length ? items : SAMPLE_WIRE;
    }

    // RSS/XML hook: parse item titles when ACE publishes a live feed.
    const xml = await response.text();
    const doc = new DOMParser().parseFromString(xml, "text/xml");
    const items = [...doc.querySelectorAll("item")].map((item) => ({
      desk: (item.querySelector("category")?.textContent || "WIRE").toUpperCase(),
      headline: (item.querySelector("title")?.textContent || "").trim()
    })).filter((row) => row.headline);
    return items.length ? items : SAMPLE_WIRE;
  } catch (error) {
    console.warn("XRH Media wire fell back to sample headlines.", error);
    return SAMPLE_WIRE;
  }
}

function renderWire(items) {
  const track = document.getElementById("wire-track");
  if (!track) return;

  const makeGroup = (hidden) => {
    const group = document.createElement("div");
    group.className = "wire-group";
    if (hidden) group.setAttribute("aria-hidden", "true");
    items.forEach((item) => {
      const node = document.createElement("span");
      node.className = "wire-item";
      node.innerHTML = `<span class="desk">${escapeHtml(item.desk)}</span><span class="sep">/</span><span>${escapeHtml(item.headline)}</span>`;
      group.appendChild(node);
    });
    return group;
  };

  track.replaceChildren(makeGroup(false), makeGroup(true));
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function setupStack() {
  const steps = [...document.querySelectorAll(".pipe-step")];
  const cards = [...document.querySelectorAll(".stack-card")];
  if (!steps.length) return;

  const activate = (id) => {
    steps.forEach((step) => step.setAttribute("aria-selected", String(step.dataset.stage === id)));
    cards.forEach((card) => card.classList.toggle("is-active", card.dataset.stage === id));
    const card = cards.find((entry) => entry.dataset.stage === id);
    if (card && window.matchMedia("(max-width: 760px)").matches) {
      card.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  };

  steps.forEach((step) => {
    step.addEventListener("click", () => activate(step.dataset.stage));
  });
}

document.addEventListener("DOMContentLoaded", async () => {
  renderWire(await loadWireItems());
  setupStack();
});
