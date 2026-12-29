/**
 * XRH Media live tapes
 *
 * WORLD NEWS  — NYT World RSS + Open Current world feed (CORS *), refresh ~10 min
 * MARKETS     — same-origin data/stocks.json written by the scheduled GitHub Action
 * XRPL CRYPTO — CoinGecko XRP/USD + xrpl.to top tokens by market cap (CORS *)
 *
 * Crypto ranking config lives in CRYPTO_FEED so the tape is easy to retune.
 * XRH and RPR are not filtered out; they appear only if they rank in the top 250.
 */
const NEWS_REFRESH_MS = 10 * 60 * 1000;
const CRYPTO_REFRESH_MS = 60 * 1000;
const STOCKS_REFRESH_MS = 5 * 60 * 1000;
const TAPE_PX_PER_SEC = 42;

const CRYPTO_FEED = {
  topN: 250,
  pageSize: 100,
  rankBy: "marketcap",
  xrplToBase: "https://api.xrpl.to/v1/tokens",
  metaFallback: "https://s1.xrplmeta.org/v2/tokens"
};

const NEWS_SOURCES = {
  nytWorld: "https://rss.nytimes.com/services/xml/rss/nyt/World.xml",
  openCurrent: "https://open-current-feed.netlify.app/api/feed/world",
  gdelt: "https://api.gdeltproject.org/api/v2/doc/doc?query=sourcelang:eng&mode=artlist&maxrecords=20&format=json&timespan=1d&sort=datedesc"
};

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function safeUrl(value) {
  try {
    const url = new URL(String(value), window.location.href);
    if (url.protocol === "http:" || url.protocol === "https:") return url.href;
  } catch (error) {
    return "";
  }
  return "";
}

function formatPrice(value, digits) {
  const number = Number(value);
  if (!Number.isFinite(number)) return "—";
  if (Math.abs(number) >= 1000) return number.toLocaleString("en-US", { maximumFractionDigits: 2 });
  if (Math.abs(number) >= 1) return number.toFixed(digits ?? 2);
  if (Math.abs(number) >= 0.01) return number.toFixed(4);
  return number.toPrecision(3);
}

function formatChange(value) {
  const number = Number(value);
  if (!Number.isFinite(number)) return { text: "—", cls: "flat" };
  const sign = number > 0 ? "+" : "";
  return {
    text: `${sign}${number.toFixed(2)}%`,
    cls: number > 0 ? "up" : number < 0 ? "down" : "flat"
  };
}

function formatCt(dateLike) {
  const date = dateLike instanceof Date ? dateLike : new Date(dateLike);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Chicago",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZoneName: "short"
  }).format(date);
}

async function fetchJson(url, options) {
  const response = await fetch(url, options);
  if (!response.ok) throw new Error(`${url} ${response.status}`);
  return response.json();
}

async function fetchText(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url} ${response.status}`);
  return response.text();
}

function setTapeStatus(trackId, message) {
  const track = document.getElementById(trackId);
  if (!track) return;
  track.classList.remove("is-animated");
  track.style.removeProperty("--tape-duration");
  track.replaceChildren();
  const status = document.createElement("div");
  status.className = "tape-status";
  status.textContent = message;
  track.appendChild(status);
}

function applyTapeSpeed(track) {
  const group = track.querySelector(".tape-group");
  if (!group) return;
  const width = group.getBoundingClientRect().width;
  const duration = Math.max(18, width / TAPE_PX_PER_SEC);
  track.style.setProperty("--tape-duration", `${duration}s`);
  if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    track.classList.add("is-animated");
  }
}

function renderTape(trackId, nodes) {
  const track = document.getElementById(trackId);
  if (!track) return;
  track.classList.remove("is-animated");
  track.replaceChildren();

  const makeGroup = (hidden) => {
    const group = document.createElement("div");
    group.className = "tape-group";
    if (hidden) group.setAttribute("aria-hidden", "true");
    nodes.forEach((node) => group.appendChild(node.cloneNode(true)));
    return group;
  };

  track.appendChild(makeGroup(false));
  if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    track.appendChild(makeGroup(true));
  }
  requestAnimationFrame(() => applyTapeSpeed(track));
}

function newsNode(item) {
  const href = safeUrl(item.url);
  const node = document.createElement(href ? "a" : "span");
  node.className = "tape-item";
  if (href) {
    node.href = href;
    node.target = "_blank";
    node.rel = "noopener noreferrer";
  }
  node.innerHTML = `<span class="src">${escapeHtml(item.source)}</span><span class="sep">/</span><span>${escapeHtml(item.title)}</span>`;
  return node;
}

function quoteNode(item) {
  const change = formatChange(item.changePercent);
  const node = document.createElement("span");
  node.className = "tape-item";
  node.innerHTML = `<span class="sym">${escapeHtml(item.label)}</span><span>${escapeHtml(formatPrice(item.price))}</span><span class="${change.cls}">${escapeHtml(change.text)}</span>`;
  return node;
}

function cryptoNode(item) {
  const change = formatChange(item.changePercent);
  const node = document.createElement("span");
  node.className = "tape-item";
  const xrpBit = item.priceXrp != null ? `<span>${escapeHtml(formatPrice(item.priceXrp))} XRP</span>` : "";
  node.innerHTML = `<span class="sym">${escapeHtml(item.symbol)}</span><span>$${escapeHtml(formatPrice(item.priceUsd))}</span>${xrpBit}<span class="${change.cls}">${escapeHtml(change.text)}</span>`;
  return node;
}

function parseRss(xml, sourceName) {
  const doc = new DOMParser().parseFromString(xml, "text/xml");
  return [...doc.querySelectorAll("item")].map((item) => ({
    source: sourceName,
    title: (item.querySelector("title")?.textContent || "").trim(),
    url: (item.querySelector("link")?.textContent || "").trim()
  })).filter((item) => item.title && safeUrl(item.url));
}

async function loadNewsItems() {
  const collected = [];
  const errors = [];

  try {
    collected.push(...parseRss(await fetchText(NEWS_SOURCES.nytWorld), "NYT"));
  } catch (error) {
    errors.push(error);
  }

  try {
    const payload = await fetchJson(NEWS_SOURCES.openCurrent);
    (payload.items || []).forEach((item) => {
      collected.push({
        source: item.s || "Open Current",
        title: item.t || "",
        url: item.u || ""
      });
    });
  } catch (error) {
    errors.push(error);
  }

  if (collected.length < 8) {
    try {
      const payload = await fetchJson(NEWS_SOURCES.gdelt);
      (payload.articles || []).forEach((article) => {
        collected.push({
          source: article.domain || "GDELT",
          title: article.title || "",
          url: article.url || ""
        });
      });
    } catch (error) {
      errors.push(error);
    }
  }

  const seen = new Set();
  const items = collected.filter((item) => {
    const url = safeUrl(item.url);
    if (!item.title || !url || seen.has(url)) return false;
    seen.add(url);
    return true;
  }).slice(0, 36);

  if (!items.length) throw new Error(errors[0] || "News feeds unavailable");
  return items;
}

async function loadStocks() {
  const payload = await fetchJson("data/stocks.json", { cache: "no-store" });
  const quotes = Array.isArray(payload.quotes) ? payload.quotes : [];
  if (!quotes.length) throw new Error("stocks.json empty");
  return payload;
}

async function loadXrpUsd() {
  try {
    const data = await fetchJson("https://api.coingecko.com/api/v3/simple/price?ids=ripple&vs_currencies=usd&include_24hr_change=true&include_last_updated_at=true");
    if (data?.ripple?.usd) {
      return {
        priceUsd: Number(data.ripple.usd),
        changePercent: Number(data.ripple.usd_24h_change),
        asOf: data.ripple.last_updated_at ? data.ripple.last_updated_at * 1000 : Date.now(),
        source: "CoinGecko"
      };
    }
  } catch (error) {
    console.warn("CoinGecko XRP/USD unavailable", error);
  }

  try {
    const data = await fetchJson("https://api.coinpaprika.com/v1/tickers/xrp-xrp");
    const quote = data?.quotes?.USD;
    if (quote?.price) {
      return {
        priceUsd: Number(quote.price),
        changePercent: Number(quote.percent_change_24h),
        asOf: data.last_updated || Date.now(),
        source: "CoinPaprika"
      };
    }
  } catch (error) {
    console.warn("CoinPaprika XRP/USD unavailable", error);
  }

  const data = await fetchJson("https://api.coinbase.com/v2/prices/XRP-USD/spot");
  const price = Number(data?.data?.amount);
  if (!Number.isFinite(price)) throw new Error("XRP/USD unavailable");
  return { priceUsd: price, changePercent: null, asOf: Date.now(), source: "Coinbase" };
}

async function loadXrplToTokens() {
  const cacheKey = "xrhmedia.xrplto.top250";
  try {
    const tokens = [];
    for (let start = 0; start < CRYPTO_FEED.topN; start += CRYPTO_FEED.pageSize) {
      const url = `${CRYPTO_FEED.xrplToBase}?limit=${CRYPTO_FEED.pageSize}&start=${start}&sort=${encodeURIComponent(CRYPTO_FEED.rankBy)}&type=desc`;
      let payload;
      try {
        payload = await fetchJson(url);
      } catch (error) {
        await new Promise((resolve) => setTimeout(resolve, 800));
        payload = await fetchJson(url);
      }
      (payload.tokens || []).forEach((token) => tokens.push(token));
    }
    const mapped = tokens.slice(0, CRYPTO_FEED.topN).map((token) => ({
      symbol: token.name || token.currency,
      priceUsd: Number(token.usd),
      priceXrp: null,
      changePercent: token.pro24h == null ? null : Number(token.pro24h),
      issuer: token.issuer
    })).filter((token) => token.symbol && Number.isFinite(token.priceUsd));
    if (mapped.length) {
      sessionStorage.setItem(cacheKey, JSON.stringify({ at: Date.now(), tokens: mapped }));
    }
    return mapped;
  } catch (error) {
    const cached = JSON.parse(sessionStorage.getItem(cacheKey) || "null");
    if (cached?.tokens?.length && Date.now() - cached.at < 10 * 60 * 1000) return cached.tokens;
    throw error;
  }
}

async function loadMetaTokens(xrpUsd) {
  const params = new URLSearchParams({
    sort_by: "volume_24h",
    limit: String(CRYPTO_FEED.topN),
    include_changes: "true",
    decode_currency: "true"
  });
  params.append("trust_level", "1");
  params.append("trust_level", "2");
  params.append("trust_level", "3");
  const payload = await fetchJson(`${CRYPTO_FEED.metaFallback}?${params.toString()}`);
  return (payload.tokens || []).slice(0, CRYPTO_FEED.topN).map((token) => {
    const priceXrp = Number(token.metrics?.price);
    const change = token.metrics?.changes?.["24h"]?.price?.percent;
    return {
      symbol: (token.currency && token.currency.length <= 12 ? token.currency : null) || token.meta?.token?.name || token.currency,
      priceUsd: Number.isFinite(priceXrp) ? priceXrp * xrpUsd : null,
      priceXrp: Number.isFinite(priceXrp) ? priceXrp : null,
      changePercent: change == null ? null : Number(change),
      issuer: token.issuer
    };
  }).filter((token) => token.symbol && Number.isFinite(token.priceUsd));
}

async function refreshNews() {
  try {
    const items = await loadNewsItems();
    renderTape("news-track", items.map(newsNode));
    const attr = document.getElementById("news-attr");
    if (attr) attr.textContent = `NYT · Open Current · ${formatCt(new Date()).replace(/^[A-Za-z]{3} \d+, /, "")}`;
  } catch (error) {
    console.warn(error);
    setTapeStatus("news-track", "Feed unavailable — retrying");
  }
}

async function refreshStocks() {
  try {
    const payload = await loadStocks();
    renderTape("stocks-track", payload.quotes.map(quoteNode));
    const attr = document.getElementById("stocks-attr");
    if (attr) attr.textContent = `Delayed · ${(payload.asOf || "").replace(/^\d{4}-\d{2}-\d{2} /, "") || formatCt((payload.asOfUnix || 0) * 1000)}`;
  } catch (error) {
    console.warn(error);
    setTapeStatus("stocks-track", "Feed unavailable — retrying");
  }
}

async function refreshCrypto() {
  try {
    const xrp = await loadXrpUsd();
    let tokens = [];
    let source = "xrpl.to";
    try {
      tokens = await loadXrplToTokens();
      tokens = tokens.map((token) => ({
        ...token,
        priceXrp: xrp.priceUsd ? token.priceUsd / xrp.priceUsd : null
      }));
    } catch (error) {
      console.warn("xrpl.to unavailable, falling back to XRPL Meta", error);
      tokens = await loadMetaTokens(xrp.priceUsd);
      source = "XRPL Meta";
    }
    if (!tokens.length) throw new Error("No XRPL tokens returned");

    const items = [
      {
        symbol: "XRP",
        priceUsd: xrp.priceUsd,
        priceXrp: null,
        changePercent: xrp.changePercent
      },
      ...tokens
    ];
    renderTape("crypto-track", items.map(cryptoNode));
    const attr = document.getElementById("crypto-attr");
    if (attr) {
      const credit = source === "xrpl.to"
        ? ` · <a href="https://xrpl.to" target="_blank" rel="noopener noreferrer">Data by xrpl.to</a>`
        : ` · <a href="https://xrplmeta.org" target="_blank" rel="noopener noreferrer">XRPL Meta</a>`;
      attr.innerHTML = `${escapeHtml(source)} · ${escapeHtml(formatCt(xrp.asOf).replace(/^[A-Za-z]{3} \d+, /, ""))}${credit}`;
    }
  } catch (error) {
    console.warn(error);
    setTapeStatus("crypto-track", "Feed unavailable — retrying");
  }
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

function startTape(refresh, interval, trackId) {
  refresh();
  window.setInterval(refresh, interval);
  window.setInterval(() => {
    const track = document.getElementById(trackId);
    if (track && /unavailable/i.test(track.textContent || "")) refresh();
  }, 20000);
}

document.addEventListener("DOMContentLoaded", () => {
  setupStack();
  startTape(refreshNews, NEWS_REFRESH_MS, "news-track");
  startTape(refreshStocks, STOCKS_REFRESH_MS, "stocks-track");
  startTape(refreshCrypto, CRYPTO_REFRESH_MS, "crypto-track");
  window.addEventListener("resize", () => {
    document.querySelectorAll(".tape-track").forEach((track) => {
      if (track.querySelector(".tape-group")) applyTapeSpeed(track);
    });
  });
});
