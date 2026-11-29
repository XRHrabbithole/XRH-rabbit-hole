import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import {
  ABSTAIN_TAG,
  CHARITY_TAGS,
  CHOICES,
  ISSUER,
  KEEP_TAG,
  PROJECT_WALLETS,
  TAXON,
  allowSamplePreview,
  countCollectionNfts,
  describeVoteWindow,
  isClassicAddress,
  paymentFromLedgerEntry,
  tallyVotes,
  weightsFromHoldings,
} from "./tally.js";

const DEV_WALLET = "rGezjtSrCBzVT6NJsuZea1tu7uGw7kT1Yd";
const QFS_WALLET = "rfY4CncaZpiEUQEYoyCU5utQGzcB9AGxiZ";
const VOTE = "rTestVoteWalletNotPublishedxxxx";

function pay(overrides) {
  return {
    sender: "rHolder1111111111111111111111",
    destination: VOTE,
    amountDrops: "1",
    destinationTag: 101,
    hash: "1".padStart(64, "0"),
    ledgerIndex: 1,
    txIndex: 0,
    validated: true,
    result: "tesSUCCESS",
    ...overrides,
  };
}

function tagsRounded(result) {
  return CHARITY_TAGS.map((tag) => result.splitRounded[tag]);
}

test("latest valid vote wins", () => {
  const sender = "rHolder1111111111111111111111";
  const result = tallyVotes({
    voteWallet: VOTE,
    weights: { [sender]: 4 },
    payments: [
      pay({ hash: "1".padStart(64, "a"), ledgerIndex: 5, txIndex: 1, destinationTag: 101 }),
      // Later index in the same ledger replaces the earlier one, even if it arrives first in the array.
      pay({ hash: "2".padStart(64, "b"), ledgerIndex: 5, txIndex: 4, destinationTag: 102 }),
      pay({ hash: "3".padStart(64, "c"), ledgerIndex: 9, txIndex: 0, destinationTag: 103 }),
      pay({ hash: "4".padStart(64, "d"), ledgerIndex: 4, txIndex: 9, destinationTag: 104 }),
    ],
  });
  assert.equal(result.ballots.length, 1);
  assert.equal(result.ballots[0].tag, 103);
  assert.equal(result.choiceWeights[103], 4);
  assert.equal(result.choiceWeights[101], 0);
  assert.equal(result.choiceWeights[102], 0);
  assert.equal(result.votesCast, 4);
});

test("invalid amount is ignored and does not replace a valid vote", () => {
  const sender = "rHolder1111111111111111111111";
  const result = tallyVotes({
    voteWallet: VOTE,
    weights: { [sender]: 2 },
    payments: [
      pay({ hash: "1".padStart(64, "a"), ledgerIndex: 1, destinationTag: 101 }),
      pay({ hash: "2".padStart(64, "b"), ledgerIndex: 8, destinationTag: 104, amountDrops: "2" }),
      pay({ hash: "3".padStart(64, "c"), ledgerIndex: 9, destinationTag: 104, amountDrops: 1000000 }),
      pay({ hash: "4".padStart(64, "d"), ledgerIndex: 10, destinationTag: 104, amountDrops: "0.000001" }),
      pay({
        hash: "5".padStart(64, "e"),
        ledgerIndex: 11,
        destinationTag: 104,
        amountDrops: { currency: "XRH", issuer: ISSUER, value: "1" },
      }),
      pay({ hash: "6".padStart(64, "f"), ledgerIndex: 12, destinationTag: 104, result: "tecPATH_DRY" }),
      pay({ hash: "7".padStart(64, "0"), ledgerIndex: 13, destinationTag: 104, validated: false }),
      pay({ hash: "8".padStart(64, "1"), ledgerIndex: 14, destinationTag: 104, destination: "rSomeoneElse11111111111111111" }),
    ],
  });
  assert.equal(result.ballots.length, 1);
  assert.equal(result.ballots[0].tag, 101);
  assert.equal(result.choiceWeights[101], 2);
  assert.equal(result.choiceWeights[104], 0);
});

test("invalid tag is ignored and does not replace a valid vote", () => {
  const sender = "rHolder1111111111111111111111";
  const result = tallyVotes({
    voteWallet: VOTE,
    weights: { [sender]: 1 },
    payments: [
      pay({ hash: "1".padStart(64, "a"), ledgerIndex: 2, destinationTag: 102 }),
      pay({ hash: "2".padStart(64, "b"), ledgerIndex: 6, destinationTag: 100 }),
      pay({ hash: "3".padStart(64, "c"), ledgerIndex: 7, destinationTag: 106 }),
      pay({ hash: "4".padStart(64, "d"), ledgerIndex: 8, destinationTag: 0 }),
      pay({ hash: "5".padStart(64, "e"), ledgerIndex: 9, destinationTag: null }),
      pay({ hash: "6".padStart(64, "f"), ledgerIndex: 10, destinationTag: 101.5 }),
    ],
  });
  assert.equal(result.ballots[0].tag, 102);
  assert.equal(result.choiceWeights[102], 1);
});

test("project wallets are excluded, including the team dev wallet", () => {
  const holder = "rHolder1111111111111111111111";
  const result = tallyVotes({
    voteWallet: VOTE,
    weights: {
      [holder]: 1,
      [DEV_WALLET]: 5,
      [QFS_WALLET]: 16,
      [ISSUER]: 40,
    },
    payments: [
      pay({ sender: holder, hash: "1".padStart(64, "a"), destinationTag: 101, ledgerIndex: 3 }),
      pay({ sender: DEV_WALLET, hash: "2".padStart(64, "b"), destinationTag: 105, ledgerIndex: 9 }),
      pay({ sender: QFS_WALLET, hash: "3".padStart(64, "c"), destinationTag: 102, ledgerIndex: 9 }),
      pay({ sender: ISSUER, hash: "4".padStart(64, "d"), destinationTag: 104, ledgerIndex: 9 }),
    ],
  });
  assert.deepEqual(result.ballots.map((ballot) => ballot.sender), [holder]);
  assert.equal(result.votesCast, 1);
  assert.equal(result.choiceWeights[105], 0);
  assert.equal(result.choiceWeights[102], 0);
  assert.equal(result.splitRounded[101], 100);
});

test("fixture: project wallets sit out and 62 NFTs remain eligible", () => {
  const fixture = JSON.parse(readFileSync(new URL("./fixtures/ledger-taxon-7777.json", import.meta.url), "utf8"));
  assert.equal(fixture.issuer, ISSUER);
  assert.equal(fixture.taxon, TAXON);
  const weights = weightsFromHoldings(fixture.nfts);
  const eligible = Object.values(weights).reduce((sum, count) => sum + count, 0);
  assert.equal(eligible, 62);
  assert.equal(weights[DEV_WALLET], undefined);
  assert.equal(weights[QFS_WALLET], undefined);
  assert.equal(countCollectionNfts(fixture.nfts), 83);

  const payments = Object.keys(fixture.owners).map((sender, index) => pay({
    sender,
    hash: (index + 1).toString(16).padStart(64, "0"),
    ledgerIndex: 20,
    txIndex: index,
    destinationTag: sender === DEV_WALLET ? KEEP_TAG : sender === QFS_WALLET ? 102 : 101,
  }));
  const result = tallyVotes({ voteWallet: VOTE, weights, payments });
  assert.equal(result.votesCast, 62);
  assert.equal(result.choiceWeights[101], 62);
  assert.equal(result.choiceWeights[102], 0);
  assert.equal(result.choiceWeights[KEEP_TAG], 0);
  assert.equal(result.ballots.length, Object.keys(weights).length);
  assert.equal(result.ballots.some((ballot) => ballot.sender === DEV_WALLET), false);
  assert.equal(result.mode, "proportional");
  assert.deepEqual(tagsRounded(result), [100, 0, 0, 0]);
});

test("votes are weighted by NFTs held", () => {
  const heavy = "rHeavyHolder111111111111111111";
  const light = "rLightHolder111111111111111111";
  const empty = "rEmptyHolder111111111111111111";
  const result = tallyVotes({
    voteWallet: VOTE,
    weights: { [heavy]: 3, [light]: 1, [empty]: 0 },
    payments: [
      pay({ sender: heavy, hash: "1".padStart(64, "a"), destinationTag: 101 }),
      pay({ sender: light, hash: "2".padStart(64, "b"), destinationTag: 102 }),
      pay({ sender: empty, hash: "3".padStart(64, "c"), destinationTag: 103 }),
    ],
  });
  assert.equal(result.choiceWeights[101], 3);
  assert.equal(result.choiceWeights[102], 1);
  assert.equal(result.choiceWeights[103], 0);
  assert.equal(result.votesCast, 4);
  assert.deepEqual(tagsRounded(result), [75, 25, 0, 0]);
  assert.equal(result.ballots.find((ballot) => ballot.sender === empty).weight, 0);
});

test("Keep it even wins: split stays 25% each", () => {
  const result = tallyVotes({
    voteWallet: VOTE,
    weights: { a: 12, b: 4, c: 3 },
    payments: [
      pay({ sender: "a", hash: "1".padStart(64, "a"), destinationTag: KEEP_TAG }),
      pay({ sender: "b", hash: "2".padStart(64, "b"), destinationTag: 101 }),
      pay({ sender: "c", hash: "3".padStart(64, "c"), destinationTag: 102 }),
    ],
  });
  assert.equal(result.mode, "keep-even");
  assert.deepEqual(tagsRounded(result), [25, 25, 25, 25]);
  assert.deepEqual(result.split, even());
  assert.equal(result.choiceWeights[KEEP_TAG], 12);
});

test("Keep it even ties the top charity: split stays 25% each", () => {
  const result = tallyVotes({
    voteWallet: VOTE,
    weights: { a: 10, b: 10, c: 3 },
    payments: [
      pay({ sender: "a", hash: "1".padStart(64, "a"), destinationTag: KEEP_TAG }),
      pay({ sender: "b", hash: "2".padStart(64, "b"), destinationTag: 101 }),
      pay({ sender: "c", hash: "3".padStart(64, "c"), destinationTag: 102 }),
    ],
  });
  assert.equal(result.mode, "tie");
  assert.deepEqual(tagsRounded(result), [25, 25, 25, 25]);
  assert.equal(result.reason.includes("25%"), true);
});

test("no votes: split stays 25% each", () => {
  const empty = tallyVotes({ voteWallet: VOTE, payments: [], weights: {} });
  assert.equal(empty.mode, "no-votes");
  assert.equal(empty.votesCast, 0);
  assert.deepEqual(tagsRounded(empty), [25, 25, 25, 25]);

  const onlyInvalid = tallyVotes({
    voteWallet: VOTE,
    weights: { a: 8 },
    payments: [pay({ sender: "a", amountDrops: "5", destinationTag: 101 })],
  });
  assert.equal(onlyInvalid.mode, "no-votes");
  assert.deepEqual(tagsRounded(onlyInvalid), [25, 25, 25, 25]);

  const onlyAbstain = tallyVotes({
    voteWallet: VOTE,
    weights: { a: 7 },
    payments: [pay({ sender: "a", destinationTag: ABSTAIN_TAG })],
  });
  assert.equal(onlyAbstain.mode, "no-votes");
  assert.equal(onlyAbstain.abstainWeight, 7);
  assert.equal(onlyAbstain.votesCast, 0);
  assert.deepEqual(tagsRounded(onlyAbstain), [25, 25, 25, 25]);
});

test("doc example 30/20/8/4 is about 48/32/13/6", () => {
  const result = tallyVotes({
    voteWallet: VOTE,
    weights: { bd: 30, ip: 20, rm: 8, ml: 4 },
    payments: [
      pay({ sender: "bd", hash: "1".padStart(64, "a"), destinationTag: 101 }),
      pay({ sender: "ip", hash: "2".padStart(64, "b"), destinationTag: 102 }),
      pay({ sender: "rm", hash: "3".padStart(64, "c"), destinationTag: 103 }),
      pay({ sender: "ml", hash: "4".padStart(64, "d"), destinationTag: 104 }),
    ],
  });
  assert.equal(result.mode, "proportional");
  assert.equal(result.votesCast, 62);
  assert.ok(Math.abs(result.split[101] - (30 / 62) * 100) < 1e-9);
  assert.ok(Math.abs(result.split[102] - (20 / 62) * 100) < 1e-9);
  assert.ok(Math.abs(result.split[103] - (8 / 62) * 100) < 1e-9);
  assert.ok(Math.abs(result.split[104] - (4 / 62) * 100) < 1e-9);
  assert.deepEqual(tagsRounded(result), [48, 32, 13, 6]);

  // Keep it even below the leader is left out of the percentage math.
  const withKeep = tallyVotes({
    voteWallet: VOTE,
    weights: { bd: 30, ip: 20, rm: 8, ml: 4, keep: 10 },
    payments: [
      pay({ sender: "bd", hash: "1".padStart(64, "a"), destinationTag: 101 }),
      pay({ sender: "ip", hash: "2".padStart(64, "b"), destinationTag: 102 }),
      pay({ sender: "rm", hash: "3".padStart(64, "c"), destinationTag: 103 }),
      pay({ sender: "ml", hash: "4".padStart(64, "d"), destinationTag: 104 }),
      pay({ sender: "keep", hash: "5".padStart(64, "e"), destinationTag: KEEP_TAG }),
    ],
  });
  assert.equal(withKeep.mode, "proportional");
  assert.deepEqual(tagsRounded(withKeep), [48, 32, 13, 6]);
});

test("abstain is recorded and does not change the split", () => {
  const result = tallyVotes({
    voteWallet: VOTE,
    weights: { bd: 10, sit: 5 },
    payments: [
      pay({ sender: "bd", hash: "1".padStart(64, "a"), destinationTag: 101 }),
      pay({ sender: "sit", hash: "2".padStart(64, "b"), destinationTag: ABSTAIN_TAG }),
    ],
  });
  assert.equal(result.mode, "proportional");
  assert.equal(result.abstainWeight, 5);
  assert.equal(result.votesCast, 10);
  assert.deepEqual(tagsRounded(result), [100, 0, 0, 0]);
  assert.equal(result.ballots.some((ballot) => ballot.tag === ABSTAIN_TAG && ballot.weight === 5), true);
});

test("payments after the close are ignored", () => {
  const result = tallyVotes({
    voteWallet: VOTE,
    closeTimeMs: 1_000,
    weights: { early: 1, late: 9 },
    payments: [
      pay({ sender: "early", hash: "1".padStart(64, "a"), destinationTag: 101, timeMs: 1_000 }),
      pay({ sender: "late", hash: "2".padStart(64, "b"), destinationTag: 102, timeMs: 1_001 }),
    ],
  });
  assert.equal(result.ballots.length, 1);
  assert.equal(result.ballots[0].sender, "early");
  assert.equal(result.splitRounded[101], 100);
});

test("ledger entry parser accepts 1-drop payments and drops partials", () => {
  const legacy = paymentFromLedgerEntry({
    hash: "a".repeat(64),
    ledger_index: 42,
    validated: true,
    tx: {
      TransactionType: "Payment",
      Account: "rSender11111111111111111111111",
      Destination: VOTE,
      Amount: "1",
      DestinationTag: 101,
      date: 100,
    },
    meta: { TransactionResult: "tesSUCCESS", TransactionIndex: 3, delivered_amount: "1" },
  });
  assert.equal(legacy.amountDrops, "1");
  assert.equal(legacy.destinationTag, 101);
  assert.equal(legacy.txIndex, 3);
  assert.equal(legacy.timeMs, (100 + 946684800) * 1000);

  const v2 = paymentFromLedgerEntry({
    hash: "b".repeat(64),
    ledger_index: 43,
    tx_json: {
      TransactionType: "Payment",
      Account: "rSender11111111111111111111111",
      Destination: VOTE,
      DeliverMax: "1",
      DestinationTag: "102",
    },
    meta: { TransactionResult: "tesSUCCESS", delivered_amount: "1" },
  });
  assert.equal(v2.amountDrops, "1");
  assert.equal(v2.destinationTag, "102");

  const partial = paymentFromLedgerEntry({
    hash: "c".repeat(64),
    tx: {
      TransactionType: "Payment",
      Account: "rSender11111111111111111111111",
      Destination: VOTE,
      Amount: "100",
      DestinationTag: 101,
    },
    meta: { TransactionResult: "tesSUCCESS", delivered_amount: "1" },
  });
  assert.equal(partial, null);

  const failed = paymentFromLedgerEntry({
    hash: "d".repeat(64),
    validated: false,
    tx: {
      TransactionType: "Payment",
      Account: "rSender11111111111111111111111",
      Destination: VOTE,
      Amount: "1",
      DestinationTag: 101,
    },
    meta: { TransactionResult: "tesSUCCESS" },
  });
  assert.equal(failed, null);
});

test("NFT counter skips other issuers, taxons, burns, and duplicate ids", () => {
  const count = countCollectionNfts([
    { NFTokenID: "A", Issuer: ISSUER, NFTokenTaxon: TAXON },
    { NFTokenID: "A", Issuer: ISSUER, NFTokenTaxon: TAXON },
    { NFTokenID: "B", Issuer: ISSUER, NFTokenTaxon: 4517 },
    { NFTokenID: "C", Issuer: "rOtherIssuer1111111111111111111", NFTokenTaxon: TAXON },
    { nft_id: "D", issuer: ISSUER, nft_taxon: TAXON, is_burned: true },
    { nft_id: "E", issuer: ISSUER, nft_taxon: "7777" },
  ]);
  assert.equal(count, 2);
});

test("placeholder wallet does not query and disables voting", () => {
  const soon = describeVoteWindow({
    voteWallet: "VOTE_WALLET_ADDRESS",
    closeDate: "CLOSE_DATE",
    nowMs: Date.parse("2026-11-29T00:00:00Z"),
  });
  assert.equal(soon.phase, "soon");
  assert.equal(soon.queryLedger, false);
  assert.equal(soon.buttonsEnabled, false);
  assert.equal(soon.closeMs, null);

  const blank = describeVoteWindow({ voteWallet: "  ", closeDate: "CLOSE_DATE" });
  assert.equal(blank.phase, "soon");
  assert.equal(blank.queryLedger, false);

  const invalid = describeVoteWindow({ voteWallet: "not-an-address", closeDate: "CLOSE_DATE" });
  assert.equal(invalid.phase, "invalid");
  assert.equal(invalid.queryLedger, false);
  assert.equal(invalid.buttonsEnabled, false);

  const project = describeVoteWindow({ voteWallet: DEV_WALLET, closeDate: "CLOSE_DATE" });
  assert.equal(project.phase, "project");
  assert.equal(project.queryLedger, false);
  assert.equal(project.buttonsEnabled, false);

  for (const wallet of PROJECT_WALLETS) assert.equal(isClassicAddress(wallet), true);
  assert.equal(isClassicAddress("VOTE_WALLET_ADDRESS"), false);

  const ready = "r" + "1".repeat(28);
  assert.equal(isClassicAddress(ready), true);
  const open = describeVoteWindow({ voteWallet: ready, closeDate: "CLOSE_DATE", nowMs: 0 });
  assert.equal(open.phase, "open");
  assert.equal(open.queryLedger, true);
  assert.equal(open.buttonsEnabled, true);

  const closed = describeVoteWindow({
    voteWallet: ready,
    closeDate: "2020-01-01T00:00:00Z",
    nowMs: Date.parse("2026-01-01T00:00:00Z"),
  });
  assert.equal(closed.phase, "closed");
  assert.equal(closed.queryLedger, true);
  assert.equal(closed.buttonsEnabled, false);

  const future = describeVoteWindow({
    voteWallet: ready,
    closeDate: "2026-12-31T23:59:59Z",
    nowMs: Date.parse("2026-11-29T00:00:00Z"),
  });
  assert.equal(future.phase, "open");
  assert.equal(future.buttonsEnabled, true);
});

test("sample preview is refused once a vote wallet is set", () => {
  assert.equal(allowSamplePreview("sample", "soon"), true);
  assert.equal(allowSamplePreview("sample", "open"), false);
  assert.equal(allowSamplePreview("sample", "closed"), false);
  assert.equal(allowSamplePreview("yes", "soon"), false);
});

test("page source has one config block, the safety box, the disclaimer, and the nav link", () => {
  const page = readFileSync(new URL("./index.html", import.meta.url), "utf8");
  const app = readFileSync(new URL("./app.js", import.meta.url), "utf8");
  const home = readFileSync(new URL("../index.html", import.meta.url), "utf8");

  assert.equal((page.match(/VOTE_WALLET_ADDRESS\s*=\s*"/g) || []).length, 1);
  assert.equal((page.match(/CLOSE_DATE\s*=\s*"/g) || []).length, 1);
  assert.equal(page.includes('var VOTE_WALLET_ADDRESS = "VOTE_WALLET_ADDRESS"'), true);
  assert.equal(page.includes('var CLOSE_DATE = "CLOSE_DATE"'), true);
  assert.equal((app.match(/VOTE_WALLET_ADDRESS\s*=\s*"/g) || []).length, 0);
  assert.equal((app.match(/CLOSE_DATE\s*=\s*"/g) || []).length, 0);

  const safety = textInside(page, "safety");
  assert.equal(
    safety,
    "Only 1 drop (0.000001 XRP) leaves your wallet. We never ask for your seed or secret. Before you sign, check the destination is VOTE_WALLET_ADDRESS, the amount is 1 drop, and the tag matches your choice. If anything looks different, reject it.",
  );
  const disclaimer = textInside(page, "disclaimer");
  assert.equal(
    disclaimer,
    "This is a community preference vote on charity giving. It is not an investment, not a share of profits, and not financial advice.",
  );

  for (const wallet of PROJECT_WALLETS) assert.equal(page.includes(wallet), true);
  const cards = [...page.matchAll(/data-tag="(\d+)"[\s\S]*?<h3>([^<]+)<\/h3>/g)];
  assert.deepEqual(
    cards.map((match) => [Number(match[1]), match[2]]),
    CHOICES.map((choice) => [choice.tag, choice.name]),
  );
  assert.equal((page.match(/Vote in Xaman/g) || []).length, CHOICES.length);
  assert.equal((page.match(/<button type="button" class="btn btn-primary vote-btn" disabled>/g) || []).length, CHOICES.length);

  assert.equal(home.includes('href="vote/"'), true);
  assert.equal(home.includes(">Holder Vote<"), true);
  assert.equal(page.includes('wss://xrplcluster.com'), true);
  assert.equal(page.includes('wss://s1.ripple.com'), true);
  assert.equal(app.includes("wss://xrplcluster.com"), true);
  assert.equal(app.includes("wss://s1.ripple.com"), true);
});

function even() {
  return { 101: 25, 102: 25, 103: 25, 104: 25 };
}

function textInside(html, className) {
  const match = html.match(new RegExp(`<p class="${className}">([\\s\\S]*?)<\\/p>`));
  assert.ok(match, `missing <p class="${className}">`);
  return match[1].replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();
}
