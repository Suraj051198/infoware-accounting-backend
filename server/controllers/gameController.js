const Round = require("../models/Round");
const { round2 } = require("../utils/helpers");
const { calculateCrashPointFromSeed } = require("../utils/crash");

const MAX_RECENT_ROUNDS = 20;

async function getRoundHistory(_req, res) {
  try {
    const rounds = await Round.find({})
      .sort({ round_id: -1 })
      .limit(MAX_RECENT_ROUNDS)
      .lean();

    const history = rounds.map((round) => ({
      round_id: round.round_id,
      crash_at: round2(round.crash_at),
      state: round.state,
      started_at: round.started_at,
      crashed_at: round.crashed_at,
    }));

    return res.json({ history });
  } catch (error) {
    return res.status(500).json({ message: error.message || "Server error" });
  }
}

async function getFairness(req, res) {
  try {
    const roundId = Number(req.params.roundId);
    if (!Number.isInteger(roundId) || roundId <= 0) {
      return res.status(400).json({ message: "Invalid round id." });
    }

    const round = await Round.findOne({ round_id: roundId }).lean();

    if (!round) {
      return res.status(404).json({ message: "Round not found." });
    }

    const calculation = calculateCrashPointFromSeed(
      round.fairness.server_seed,
      round.round_id,
      process.env.HOUSE_SECRET
    );

    return res.json({
      round_id: round.round_id,
      crash_at: round2(round.crash_at),
      server_seed: round.fairness.server_seed,
      nonce: round.fairness.nonce,
      hmac_sha256: round.fairness.hmac_sha256,
      verification: {
        formula: "HMAC_SHA256(server_seed:round_id) -> first52Bits -> normalized -> 1 + normalized*9",
        first_52_bits: calculation.first52Bits,
        normalized: calculation.normalized,
        calculated_crash_at: calculation.crashAt,
        matches_stored_crash: round2(round.crash_at) === round2(calculation.crashAt),
      },
    });
  } catch (error) {
    return res.status(500).json({ message: error.message || "Server error" });
  }
}

module.exports = {
  getRoundHistory,
  getFairness,
};
