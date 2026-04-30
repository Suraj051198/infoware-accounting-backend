const Bet = require("../models/Bet");
const Round = require("../models/Round");
const User = require("../models/User");
const { round2 } = require("../utils/helpers");

async function getMetrics(_req, res) {
  try {
    const [users, rounds, bets] = await Promise.all([
      User.countDocuments({}),
      Round.countDocuments({}),
      Bet.countDocuments({}),
    ]);

    const [volumeResult, payoutResult] = await Promise.all([
      Bet.aggregate([{ $group: { _id: null, total: { $sum: "$amount" } } }]),
      Bet.aggregate([{ $group: { _id: null, total: { $sum: "$payout" } } }]),
    ]);

    const totalVolume = Number(volumeResult[0]?.total || 0);
    const totalPayout = Number(payoutResult[0]?.total || 0);

    return res.json({
      users,
      rounds,
      bets,
      total_volume: round2(totalVolume),
      total_payout: round2(totalPayout),
      house_profit: round2(totalVolume - totalPayout),
    });
  } catch (error) {
    return res.status(500).json({ message: error.message || "Server error" });
  }
}

module.exports = {
  getMetrics,
};
