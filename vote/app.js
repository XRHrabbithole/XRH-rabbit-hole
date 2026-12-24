// Vote wallet and close date live in the CONFIG block at the top of index.html.
import {
  ABSTAIN_TAG,
  CHARITY_TAGS,
  CHOICES,
  KEEP_TAG,
  allowSamplePreview,
  countCollectionNfts,
  describeVoteWindow,
  paymentFromLedgerEntry,
  shortenAddress,
  tallyVotes,
} from "./tally.js";

const SERVERS = ["wss://xrplcluster.com", "wss://s1.ripple.com"];
const SPLIT_COLORS = {
  101: "#00ff41",
  102: "#7dffc3",
  103: "#ffe08a",
  104: "#8ecbff",
};
const CHOICE_BY_TAG = new Map(CHOICES.map((choice) => [choice.tag, choice]));

const voteWalletSetting = typeof window.VOTE_WALLET_ADDRESS === "string"
  ? window.VOTE_WALLET_ADDRESS
  : "VOTE_WALLET_ADDRESS";
const closeDateSetting = typeof window.CLOSE_DATE === "string"
  ? window.CLOSE_DATE
  : "CLOSE_DATE";

const windowState = describeVoteWindow({
  voteWallet: voteWalletSetting,
  closeDate: closeDateSetting,
  nowMs: Date.now(),
});
const showSample = allowSamplePreview(new URLSearchParams(window.location.search).get("preview"), windowState.phase);
const displayWallet = (typeof voteWalletSetting === "string" && voteWalletSetting.trim()) || "VOTE_WALLET_ADDRESS";

const phaseEl = document.getElementById("phase");
const phaseNoteEl = document.getElementById("phase-note");
const closeEl = document.getElementById("close-value");
const refreshBtn = document.getElementById("refresh");
const tallyRoot = document.getElementById("tally");
const ballotsRoot = document.getElementById("ballots");
const serverNote = document.getElementById("server-note");

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
}

function formatClose(state) {
  if (!state.closeRecognized) return "Unreadable date";
  if (state.closeMs == null) return "To be set";
  const formatted = new Intl.DateTimeFormat("en-GB", {
    timeZone: "UTC",
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(new Date(state.closeMs));
  return formatted + " UTC";
}

function phaseCopy(state) {
  if (state.phase === "soon") {
    return "The vote wallet is not published yet. Rules and choices are below. Vote buttons stay off, and this page does not read the ledger.";
  }
  if (state.phase === "invalid") {
    return "The vote wallet in the config is not a classic XRPL address yet. Vote buttons stay off, and this page does not read the ledger.";
  }
  if (state.phase === "project") {
    return "That address is on the project-wallet list, so it cannot be the vote wallet. Vote buttons stay off, and this page does not read the ledger.";
  }
  if (state.phase === "closed") {
    return "Voting is closed. Buttons stay off. Payments after the close are not counted. Results still come from the ledger.";
  }
  if (!state.closeRecognized) {
    return "Voting is open. The close date in the config could not be read, so no close is enforced yet.";
  }
  if (state.closeMs == null) {
    return "Voting is open. A close date has not been set, so every valid payment is counted.";
  }
  return "Voting is open. A payment after the close is not counted.";
}

function applyPhase(state, label, note, kind) {
  phaseEl.textContent = label;
  phaseEl.className = "status " + (kind || (state.phase === "open" ? "open" : state.phase === "closed" ? "closed" : "wait"));
  phaseNoteEl.textContent = note;
}

function xamanUrl(address, tag) {
  return "https://xaman.app/detect/request:" + address + "?amount=0.000001&dt=" + tag;
}

function txUrl(hash) {
  if (typeof hash !== "string" || !/^[A-Fa-f0-9]{64}$/.test(hash)) return "";
  return "https://xrpscan.com/tx/" + hash.toUpperCase();
}

async function copyText(text, button, label) {
  let copied = false;
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
      copied = true;
    }
  } catch (err) {
    copied = false;
  }
  if (!copied) {
    const area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.top = "0";
    area.style.left = "0";
    area.style.fontSize = "16px";
    area.style.opacity = "0";
    document.body.appendChild(area);
    area.focus();
    area.select();
    area.setSelectionRange(0, area.value.length);
    try {
      copied = document.execCommand("copy");
    } catch (err) {
      copied = false;
    }
    area.remove();
  }
  button.textContent = copied ? "Copied" : "Copy failed";
  window.setTimeout(() => {
    button.textContent = label;
  }, 1600);
}

function wireChoices(address, buttonsEnabled) {
  document.querySelectorAll("[data-address]").forEach((node) => {
    node.textContent = address;
  });
  document.querySelectorAll(".choice").forEach((card) => {
    const tag = card.getAttribute("data-tag");
    const copyAddress = card.querySelector(".copy-addr");
    const copyTag = card.querySelector(".copy-tag");
    copyAddress.addEventListener("click", () => copyText(address, copyAddress, "Copy address"));
    copyTag.addEventListener("click", () => copyText(String(tag), copyTag, "Copy tag"));
    const hint = card.querySelector(".hint");
    const recorded = tag === "199" ? " Recorded only." : "";
    if (hint) {
      hint.textContent = buttonsEnabled
        ? "Opens Xaman with 1 drop and tag " + tag + " filled in." + recorded
        : (windowState.phase === "closed"
          ? "Voting is closed, so this button stays off."
          : "This button stays off until the vote wallet is published.") + recorded;
    }
    if (!buttonsEnabled) return;
    const link = document.createElement("a");
    link.className = "btn btn-primary";
    link.href = xamanUrl(address, tag);
    link.textContent = "Vote in Xaman";
    card.querySelector(".vote-slot").replaceChildren(link);
  });
}

function renderTally(result, meta) {
  tallyRoot.replaceChildren();
  ballotsRoot.replaceChildren();

  const stats = el("div", "info-grid");
  stats.append(
    statBox("Votes cast", String(result.votesCast)),
    statBox("Abstain", String(result.abstainWeight)),
    statBox("Wallets", String(result.ballots.length)),
  );
  tallyRoot.append(stats);

  tallyRoot.append(el("p", "reason", result.reason));

  const bar = el("div", "split");
  bar.setAttribute("aria-hidden", "true");
  for (const tag of CHARITY_TAGS) {
    const width = result.split[tag];
    if (width <= 0) continue;
    const segment = el("span", "split-seg");
    segment.style.width = width + "%";
    segment.style.background = SPLIT_COLORS[tag];
    bar.append(segment);
  }
  tallyRoot.append(bar);

  const legend = el("ul", "legend");
  for (const tag of CHARITY_TAGS) {
    const choice = CHOICE_BY_TAG.get(tag);
    const row = el("li", "legend-row");
    const swatch = el("span", "swatch");
    swatch.style.background = SPLIT_COLORS[tag];
    const name = el("span", "legend-name", choice.name);
    const stat = el("span", "legend-stat", result.splitRounded[tag] + "% · " + result.choiceWeights[tag] + " votes");
    row.append(swatch, name, stat);
    legend.append(row);
  }
  tallyRoot.append(legend);

  const roundedSum = CHARITY_TAGS.reduce((sum, tag) => sum + result.splitRounded[tag], 0);
  if (result.mode === "proportional" && roundedSum !== 100) {
    tallyRoot.append(el("p", "note", "Percents are rounded to the nearest whole number, so they may not add to 100."));
  }

  tallyRoot.append(el(
    "p",
    "extra-counts",
    "Keep it even: " + result.choiceWeights[KEEP_TAG] + " votes. Abstain, recorded only: " + result.choiceWeights[ABSTAIN_TAG] + " votes.",
  ));
  tallyRoot.append(el(
    "p",
    "note",
    "Votes cast are charity votes plus Keep it even. Abstain is recorded and left out of that total. Weight is the taxon 7777 NFTs the wallet holds now.",
  ));

  if (meta && meta.emptyAccount) {
    tallyRoot.append(el("p", "note", "This vote wallet is not on the ledger yet, so there are no payments to count."));
  }
  if (meta && meta.truncated) {
    tallyRoot.append(el("p", "note", "Older payments may be missing. The history request hit its page limit."));
  }
  if (meta && meta.server) {
    serverNote.textContent = "Read from " + meta.server + ". Fallback is " + SERVERS.filter((url) => url !== meta.server).join(", ") + ".";
  }

  if (result.ballots.length === 0) return;

  ballotsRoot.append(el("h3", "ballots-title", "Every counted vote"));
  ballotsRoot.append(el("p", "note", "One row per wallet, latest valid vote only. Addresses are shortened. Each link opens that payment on XRPScan."));
  const list = el("div", "ballots");
  for (const ballot of result.ballots) {
    const row = el("div", "ballot");
    const who = el("span", "who");
    who.textContent = shortenAddress(ballot.sender);
    who.translate = false;
    const choice = el("span", "ballot-choice", CHOICE_BY_TAG.get(ballot.tag).name);
    const weight = el("span", "ballot-weight", ballot.weight + (ballot.weight === 1 ? " NFT" : " NFTs"));
    const href = txUrl(ballot.hash);
    let link;
    if (href) {
      link = document.createElement("a");
      link.href = href;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.textContent = "XRPScan";
    } else {
      link = el("span", "ballot-missing", "No hash");
    }
    row.append(who, choice, weight, link);
    list.append(row);
  }
  ballotsRoot.append(list);
}

function statBox(label, value) {
  const box = el("div", "info-box");
  box.append(el("div", "label", label), el("div", "value", value));
  return box;
}

function sampleTally() {
  const wallet = "DEMO_VOTE_WALLET";
  const rows = [
    ["rSampleBattleDawgsHolderAAAAAAA1", 101, 30],
    ["rSampleInnocenceHolderBBBBBBBB2", 102, 20],
    ["rSampleRaisingMenHolderCCCCCCC3", 103, 8],
    ["rSampleMobileLoavesHolderDDDDD4", 104, 4],
  ];
  const weights = {};
  const payments = rows.map(([sender, tag, weight], index) => {
    weights[sender] = weight;
    return {
      sender,
      destination: wallet,
      amountDrops: "1",
      destinationTag: tag,
      hash: (index + 1).toString(16).padStart(64, "a"),
      ledgerIndex: 100 + index,
      txIndex: 1,
      validated: true,
      result: "tesSUCCESS",
    };
  });
  payments.push({
    sender: rows[0][0],
    destination: wallet,
    amountDrops: "1",
    destinationTag: 102,
    hash: "b".repeat(64),
    ledgerIndex: 50,
    txIndex: 0,
    validated: true,
    result: "tesSUCCESS",
  });
  payments.push({
    sender: rows[0][0],
    destination: wallet,
    amountDrops: "5",
    destinationTag: 104,
    hash: "c".repeat(64),
    ledgerIndex: 400,
    txIndex: 0,
    validated: true,
    result: "tesSUCCESS",
  });
  return tallyVotes({ payments, weights, voteWallet: wallet });
}

function rpcSession(url) {
  return new Promise((resolve, reject) => {
    let socket;
    let opened = false;
    const pending = new Map();
    let nextId = 1;
    const openTimer = window.setTimeout(() => {
      fail(new Error("timeout"));
      try { socket.close(); } catch (err) { /* already closed */ }
    }, 10000);

    function fail(err) {
      if (opened) return;
      opened = true;
      window.clearTimeout(openTimer);
      reject(err);
    }

    try {
      socket = new WebSocket(url);
    } catch (err) {
      fail(err);
      return;
    }

    socket.addEventListener("open", () => {
      if (opened) return;
      opened = true;
      window.clearTimeout(openTimer);
      resolve({
        request(body) {
          const id = nextId;
          nextId += 1;
          return new Promise((res, rej) => {
            const timer = window.setTimeout(() => {
              pending.delete(id);
              rej(Object.assign(new Error("timeout"), { code: "timeout" }));
            }, 20000);
            pending.set(id, { res, rej, timer });
            socket.send(JSON.stringify({ id, ...body }));
          });
        },
        close() {
          try { socket.close(); } catch (err) { /* already closed */ }
        },
      });
    });

    socket.addEventListener("message", (event) => {
      let message;
      try {
        message = JSON.parse(event.data);
      } catch (err) {
        return;
      }
      const waiting = pending.get(message.id);
      if (!waiting) return;
      window.clearTimeout(waiting.timer);
      pending.delete(message.id);
      if (message.error || message.status === "error") {
        const error = new Error(message.error_message || message.error || "rpc");
        error.code = message.error || "rpc";
        waiting.rej(error);
      } else {
        waiting.res(message.result || {});
      }
    });

    socket.addEventListener("error", () => fail(new Error("socket")));
    socket.addEventListener("close", () => {
      fail(new Error("closed"));
      for (const [id, waiting] of pending) {
        window.clearTimeout(waiting.timer);
        pending.delete(id);
        waiting.rej(new Error("closed"));
      }
    });
  });
}

async function mapPool(items, limit, fn) {
  if (!items.length) return;
  let cursor = 0;
  async function worker() {
    while (cursor < items.length) {
      const current = cursor;
      cursor += 1;
      await fn(items[current], current);
    }
  }
  const workers = Math.min(limit, items.length);
  await Promise.all(Array.from({ length: workers }, () => worker()));
}

async function fetchPayments(session) {
  const entries = [];
  let marker;
  let pages = 0;
  try {
    do {
      const result = await session.request({
        command: "account_tx",
        account: displayWallet,
        ledger_index_min: -1,
        ledger_index_max: -1,
        limit: 200,
        marker,
      });
      if (result.transactions) entries.push(...result.transactions);
      marker = result.marker;
      pages += 1;
    } while (marker && pages < 50);
  } catch (err) {
    if (err.code === "actNotFound") return { payments: [], truncated: false, emptyAccount: true };
    throw err;
  }
  const payments = [];
  for (const entry of entries) {
    const payment = paymentFromLedgerEntry(entry);
    if (payment) payments.push(payment);
  }
  return { payments, truncated: Boolean(marker), emptyAccount: false };
}

async function fetchNftCount(session, account) {
  const nfts = [];
  let marker;
  let pages = 0;
  try {
    do {
      const result = await session.request({
        command: "account_nfts",
        account,
        limit: 400,
        marker,
      });
      if (result.account_nfts) nfts.push(...result.account_nfts);
      marker = result.marker;
      pages += 1;
    } while (marker && pages < 20);
  } catch (err) {
    if (err.code === "actNotFound") return 0;
    throw err;
  }
  return countCollectionNfts(nfts);
}

async function readServer(url) {
  const session = await rpcSession(url);
  try {
    const history = await fetchPayments(session);
    const preview = tallyVotes({
      payments: history.payments,
      weights: {},
      voteWallet: displayWallet,
      closeTimeMs: windowState.closeMs,
    });
    const senders = preview.ballots.map((ballot) => ballot.sender);
    const weights = {};
    let done = 0;
    await mapPool(senders, 4, async (sender) => {
      weights[sender] = await fetchNftCount(session, sender);
      done += 1;
      phaseNoteEl.textContent = "Checking NFTs " + done + " of " + senders.length + "…";
    });
    const tally = tallyVotes({
      payments: history.payments,
      weights,
      voteWallet: displayWallet,
      closeTimeMs: windowState.closeMs,
    });
    return { tally, truncated: history.truncated, emptyAccount: history.emptyAccount, server: url };
  } finally {
    session.close();
  }
}

async function loadResults() {
  refreshBtn.disabled = true;
  tallyRoot.setAttribute("aria-busy", "true");
  tallyRoot.replaceChildren();
  ballotsRoot.replaceChildren();
  phaseNoteEl.textContent = "Reading the XRP Ledger…";
  let lastError = null;
  for (const url of SERVERS) {
    try {
      const result = await readServer(url);
      applyPhase(windowState, windowState.phase === "closed" ? "Voting closed" : "Voting open", phaseCopy(windowState));
      renderTally(result.tally, result);
      tallyRoot.setAttribute("aria-busy", "false");
      refreshBtn.disabled = false;
      return;
    } catch (err) {
      lastError = err;
    }
  }
  tallyRoot.setAttribute("aria-busy", "false");
  refreshBtn.disabled = false;
  phaseNoteEl.textContent = "Could not reach a public XRPL server (wss://xrplcluster.com, then wss://s1.ripple.com). Nothing was counted.";
  tallyRoot.append(el("p", "note", lastError && lastError.message ? lastError.message : "Try again in a moment."));
}

function startMatrix() {
  const canvas = document.getElementById("matrix-bg");
  if (!canvas) return;
  const reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (reduce) return;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const chars = "アイウエオカキクケコサシスセソタチツテトナニヌネノ0123456789XRH";
  const fontSize = 14;
  let drops = [];

  function resize() {
    canvas.width = document.documentElement.clientWidth;
    canvas.height = window.innerHeight;
    const columns = Math.max(1, Math.floor(canvas.width / fontSize));
    drops = Array.from({ length: columns }, () => Math.random() * 40);
  }
  resize();
  window.addEventListener("resize", resize);

  let timer = 0;
  function draw() {
    ctx.fillStyle = "rgba(5, 5, 5, 0.05)";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = "#00ff41";
    ctx.font = fontSize + "px monospace";
    for (let i = 0; i < drops.length; i += 1) {
      const text = chars[Math.floor(Math.random() * chars.length)];
      ctx.fillText(text, i * fontSize, drops[i] * fontSize);
      if (drops[i] * fontSize > canvas.height && Math.random() > 0.975) drops[i] = 0;
      drops[i] += 1;
    }
  }
  function start() {
    if (!timer) timer = window.setInterval(draw, 45);
  }
  function stop() {
    window.clearInterval(timer);
    timer = 0;
  }
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) stop();
    else start();
  });
  start();
}

function startNav() {
  const toggle = document.getElementById("navToggle");
  const links = document.getElementById("navLinks");
  if (!toggle || !links) return;
  toggle.addEventListener("click", () => {
    const open = links.classList.toggle("open");
    toggle.setAttribute("aria-expanded", open ? "true" : "false");
  });
  links.querySelectorAll("a").forEach((link) => {
    link.addEventListener("click", () => {
      links.classList.remove("open");
      toggle.setAttribute("aria-expanded", "false");
    });
  });
}

applyPhase(
  windowState,
  windowState.phase === "open" ? "Voting open" : windowState.phase === "closed" ? "Voting closed" : "Opens soon",
  phaseCopy(windowState),
);
closeEl.textContent = formatClose(windowState);
wireChoices(displayWallet.trim(), windowState.buttonsEnabled);
startNav();
startMatrix();

if (showSample) {
  const banner = el("p", "sample-banner is-on", "Sample tally of the published example (30 / 20 / 8 / 4). Not a live result. No vote wallet is published, and the ledger was not queried.");
  phaseEl.insertAdjacentElement("afterend", banner);
  applyPhase(windowState, "Sample tally", "These numbers are the worked example from the ballot, rendered with the same tally. Voting has not opened.", "sample");
  renderTally(sampleTally(), { server: "" });
  serverNote.textContent = "Sample preview only. No connection was opened to wss://xrplcluster.com or wss://s1.ripple.com.";
} else if (windowState.queryLedger) {
  refreshBtn.hidden = false;
  refreshBtn.addEventListener("click", () => {
    loadResults();
  });
  loadResults();
}
