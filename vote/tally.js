// Pure tally for the XRH holder vote. No network, clock, or DOM.
// A vote counts only when it is a wallet's latest valid payment:
// exactly 1 drop, destination tag in the published set, not from a project wallet.

export const ISSUER = "rwepkDSZ6abW3jr8GYPav3Q5sniDwKaSo8";
export const TAXON = 7777;

export const PROJECT_WALLETS = [
  "rwepkDSZ6abW3jr8GYPav3Q5sniDwKaSo8",
  "rnLXbyhTpGF75hLpRawu8TW1hgxrbyiCzh",
  "rBCqHEWu9415j45ghN1wJFpgXNgsHYG9mK",
  "rfY4CncaZpiEUQEYoyCU5utQGzcB9AGxiZ",
  "rGezjtSrCBzVT6NJsuZea1tu7uGw7kT1Yd",
];

export const CHOICES = [
  { tag: 101, name: "BattleDawgs", group: "charity" },
  { tag: 102, name: "Innocence Project", group: "charity" },
  { tag: 103, name: "Raising Men and Women Lawn Care Service", group: "charity" },
  { tag: 104, name: "Mobile Loaves and Fishes", group: "charity" },
  { tag: 105, name: "Keep it even (25% each)", group: "keep" },
  { tag: 199, name: "Abstain", group: "abstain" },
];

export const CHARITY_TAGS = [101, 102, 103, 104];
export const KEEP_TAG = 105;
export const ABSTAIN_TAG = 199;
export const VALID_TAGS = new Set(CHOICES.map((choice) => choice.tag));

const RIPPLE_EPOCH_UNIX = 946684800;

const MODE_REASON = {
  "no-votes": "Nobody has a counted vote, so the split stays 25% each.",
  "keep-even": "Keep it even has the most votes, so the split stays 25% each.",
  tie: "Keep it even ties the leading charity, so the split stays 25% each.",
  proportional: "Each charity's share is its percentage of the charity votes. Keep it even votes are left out of that math.",
};

export function isClassicAddress(address) {
  return typeof address === "string" && /^r[1-9A-HJ-NP-Za-km-z]{24,34}$/.test(address);
}

export function parseCloseDate(value) {
  if (value == null) return { closeMs: null, recognized: true };
  const text = String(value).trim();
  if (text === "" || text === "CLOSE_DATE") return { closeMs: null, recognized: true };
  const closeMs = Date.parse(text);
  if (Number.isNaN(closeMs)) return { closeMs: null, recognized: false };
  return { closeMs, recognized: true };
}

// Opens-soon is the placeholder wallet: buttons off, and the ledger is not read.
export function describeVoteWindow({
  voteWallet,
  closeDate,
  nowMs = 0,
  projectWallets = PROJECT_WALLETS,
} = {}) {
  const { closeMs, recognized } = parseCloseDate(closeDate);
  const wallet = typeof voteWallet === "string" ? voteWallet.trim() : "";
  const base = { closeMs, closeRecognized: recognized };
  if (wallet === "" || wallet === "VOTE_WALLET_ADDRESS") {
    return { ...base, phase: "soon", queryLedger: false, buttonsEnabled: false };
  }
  if (!isClassicAddress(wallet)) {
    return { ...base, phase: "invalid", queryLedger: false, buttonsEnabled: false };
  }
  if (projectWallets.includes(wallet)) {
    return { ...base, phase: "project", queryLedger: false, buttonsEnabled: false };
  }
  if (closeMs != null && nowMs > closeMs) {
    return { ...base, phase: "closed", queryLedger: true, buttonsEnabled: false };
  }
  return { ...base, phase: "open", queryLedger: true, buttonsEnabled: true };
}

// Sample results stay available only while the published wallet is still the placeholder.
export function allowSamplePreview(previewParam, phase) {
  return previewParam === "sample" && phase === "soon";
}

export function shortenAddress(address) {
  const text = String(address || "");
  if (text.length <= 14) return text;
  return text.slice(0, 8) + "…" + text.slice(-6);
}

function normalizeTag(tag) {
  if (typeof tag === "number" && Number.isInteger(tag)) return tag;
  if (typeof tag === "string" && /^[0-9]+$/.test(tag)) return Number(tag);
  return null;
}

function isOneDrop(amount) {
  if (typeof amount === "number" && Number.isInteger(amount)) return String(amount) === "1";
  if (typeof amount === "string" && /^[0-9]+$/.test(amount)) return amount === "1";
  return false;
}

function weightOf(weights, sender) {
  const raw = weights instanceof Map ? weights.get(sender) : weights[sender];
  const value = Number(raw);
  if (!Number.isFinite(value) || value <= 0) return 0;
  return Math.floor(value);
}

function isLater(next, prev) {
  const nextLedger = Number(next.ledgerIndex) || 0;
  const prevLedger = Number(prev.ledgerIndex) || 0;
  if (nextLedger !== prevLedger) return nextLedger > prevLedger;
  return (Number(next.txIndex) || 0) > (Number(prev.txIndex) || 0);
}

function evenSplit() {
  return { 101: 25, 102: 25, 103: 25, 104: 25 };
}

function roundSplit(split) {
  const rounded = {};
  for (const tag of CHARITY_TAGS) rounded[tag] = Math.round(split[tag]);
  return rounded;
}

function emptyChoiceWeights() {
  return { 101: 0, 102: 0, 103: 0, 104: 0, 105: 0, 199: 0 };
}

export function tallyVotes({
  payments = [],
  weights = {},
  voteWallet,
  projectWallets = PROJECT_WALLETS,
  closeTimeMs = null,
} = {}) {
  const blocked = new Set(projectWallets);
  const seenHash = new Set();
  const latest = new Map();

  for (const payment of payments) {
    if (!payment || typeof payment.sender !== "string" || payment.sender === "") continue;
    if (payment.hash) {
      if (seenHash.has(payment.hash)) continue;
      seenHash.add(payment.hash);
    }
    if (payment.validated === false) continue;
    if (payment.result && payment.result !== "tesSUCCESS") continue;
    if (payment.destination !== voteWallet) continue;
    if (payment.sender === voteWallet) continue;
    if (blocked.has(payment.sender)) continue;
    if (!isOneDrop(payment.amountDrops)) continue;
    const tag = normalizeTag(payment.destinationTag);
    if (!VALID_TAGS.has(tag)) continue;
    if (closeTimeMs != null && payment.timeMs != null && payment.timeMs > closeTimeMs) continue;

    const candidate = {
      sender: payment.sender,
      tag,
      hash: payment.hash || "",
      ledgerIndex: Number(payment.ledgerIndex) || 0,
      txIndex: Number(payment.txIndex) || 0,
      timeMs: payment.timeMs == null ? null : payment.timeMs,
    };
    const prev = latest.get(payment.sender);
    if (!prev || isLater(candidate, prev)) latest.set(payment.sender, candidate);
  }

  const choiceWeights = emptyChoiceWeights();
  const ballots = [];
  for (const vote of latest.values()) {
    const weight = weightOf(weights, vote.sender);
    choiceWeights[vote.tag] += weight;
    ballots.push({ ...vote, weight });
  }
  ballots.sort((a, b) => b.weight - a.weight || b.ledgerIndex - a.ledgerIndex || b.txIndex - a.txIndex);

  const charityTotal = CHARITY_TAGS.reduce((sum, tag) => sum + choiceWeights[tag], 0);
  const keep = choiceWeights[KEEP_TAG];
  const topCharity = Math.max(...CHARITY_TAGS.map((tag) => choiceWeights[tag]));

  let mode;
  let split;
  if (charityTotal + keep === 0) {
    mode = "no-votes";
    split = evenSplit();
  } else if (keep > 0 && keep >= topCharity) {
    mode = keep === topCharity ? "tie" : "keep-even";
    split = evenSplit();
  } else {
    mode = "proportional";
    split = {};
    for (const tag of CHARITY_TAGS) split[tag] = (choiceWeights[tag] / charityTotal) * 100;
  }

  return {
    choiceWeights,
    split,
    splitRounded: roundSplit(split),
    mode,
    reason: MODE_REASON[mode],
    votesCast: charityTotal + keep,
    abstainWeight: choiceWeights[ABSTAIN_TAG],
    ballots,
  };
}

function collectionId(nft) {
  if (!nft || nft.is_burned === true) return null;
  const id = nft.NFTokenID || nft.nft_id;
  const issuer = nft.Issuer || nft.issuer;
  const taxon = nft.NFTokenTaxon != null ? nft.NFTokenTaxon : nft.nft_taxon;
  if (!id || issuer !== ISSUER || Number(taxon) !== TAXON) return null;
  return id;
}

export function countCollectionNfts(nfts) {
  const ids = new Set();
  for (const nft of nfts || []) {
    const id = collectionId(nft);
    if (id) ids.add(id);
  }
  return ids.size;
}

export function weightsFromHoldings(nfts, projectWallets = PROJECT_WALLETS) {
  const blocked = new Set(projectWallets);
  const seen = new Set();
  const weights = {};
  for (const nft of nfts || []) {
    const id = collectionId(nft);
    if (!id || seen.has(id)) continue;
    seen.add(id);
    const owner = nft.Owner || nft.owner;
    if (!owner || blocked.has(owner)) continue;
    weights[owner] = (weights[owner] || 0) + 1;
  }
  return weights;
}

// Accept both rippled account_tx shapes: legacy `tx` and API v2 `tx_json` (DeliverMax).
export function paymentFromLedgerEntry(entry) {
  if (!entry || typeof entry !== "object") return null;
  const tx = entry.tx_json || entry.tx;
  if (!tx || tx.TransactionType !== "Payment") return null;
  const meta = entry.meta || entry.metaData || {};
  if (entry.validated === false) return null;
  if (meta.TransactionResult && meta.TransactionResult !== "tesSUCCESS") return null;

  const hash = entry.hash || tx.hash;
  if (!hash) return null;

  const amountField = tx.Amount != null ? tx.Amount : tx.DeliverMax;
  const delivered = meta.delivered_amount != null ? meta.delivered_amount : meta.DeliveredAmount;
  if (delivered === "unavailable") return null;
  if (amountField != null && typeof amountField !== "string" && typeof amountField !== "number") return null;
  if (delivered != null && typeof delivered !== "string" && typeof delivered !== "number") return null;
  if (delivered != null && amountField != null && String(delivered) !== String(amountField)) return null;

  let timeMs = null;
  if (typeof tx.date === "number" && Number.isFinite(tx.date)) {
    timeMs = (tx.date + RIPPLE_EPOCH_UNIX) * 1000;
  } else if (typeof entry.close_time_iso === "string") {
    const parsed = Date.parse(entry.close_time_iso);
    if (!Number.isNaN(parsed)) timeMs = parsed;
  }

  return {
    sender: tx.Account,
    destination: tx.Destination,
    amountDrops: amountField != null ? amountField : delivered,
    destinationTag: tx.DestinationTag,
    hash,
    ledgerIndex: entry.ledger_index != null ? entry.ledger_index : tx.ledger_index || 0,
    txIndex: meta.TransactionIndex != null ? meta.TransactionIndex : 0,
    validated: true,
    result: meta.TransactionResult || "tesSUCCESS",
    timeMs,
  };
}
