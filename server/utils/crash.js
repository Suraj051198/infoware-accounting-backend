const crypto = require("crypto");
const { round2 } = require("./helpers");

function calculateCrashPointFromSeed(serverSeed, roundId, houseSecret) {
  const nonce = String(roundId);
  const hmacSha256 = crypto
    .createHmac("sha256", houseSecret)
    .update(`${serverSeed}:${nonce}`)
    .digest("hex");

  const first52Bits = parseInt(hmacSha256.slice(0, 13), 16);
  const e = Math.pow(2, 52);
  const normalized = first52Bits / e;
  const rawCrash = 1 + normalized * 9;
  const crashAt = Math.max(1.01, round2(rawCrash));

  return {
    crashAt,
    nonce,
    hmacSha256,
    rawCrash: round2(rawCrash),
    first52Bits,
    normalized,
  };
}

function generateCrashPoint(roundId, houseSecret) {
  const serverSeed = crypto.randomBytes(32).toString("hex");
  const calculation = calculateCrashPointFromSeed(serverSeed, roundId, houseSecret);

  return {
    crashAt: calculation.crashAt,
    fairness: {
      server_seed: serverSeed,
      nonce: calculation.nonce,
      hmac_sha256: calculation.hmacSha256,
    },
  };
}

module.exports = {
  generateCrashPoint,
  calculateCrashPointFromSeed,
};
