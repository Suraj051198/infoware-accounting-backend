const jwt = require("jsonwebtoken");
const Bet = require("../models/Bet");
const Round = require("../models/Round");
const User = require("../models/User");
const { generateCrashPoint } = require("../utils/crash");
const { nowIso, round2 } = require("../utils/helpers");

const WAITING_MS = 5000;
const CRASHED_MS = 3000;
const TICK_MS = 100;
const MAX_RECENT_ROUNDS = 20;

function registerGameSocket(io) {
  let gameState = "WAITING";
  let multiplier = 1.0;
  let currentRound = null;
  let roundIdCounter = 1;
  let tickTimer = null;
  let waitingTimer = null;
  let crashedTimer = null;
  const socketEventLimiter = new Map();

  function checkSocketRateLimit(socket, eventName, limit, windowMs) {
    const key = `${socket.id}:${eventName}`;
    const now = Date.now();
    const entry = socketEventLimiter.get(key) || { count: 0, windowStart: now };

    if (now - entry.windowStart > windowMs) {
      entry.count = 0;
      entry.windowStart = now;
    }

    entry.count += 1;
    socketEventLimiter.set(key, entry);

    if (entry.count > limit) {
      socket.emit("error_event", {
        message: `Too many ${eventName} attempts. Slow down.`,
      });
      return false;
    }
    return true;
  }

  function getAuthenticatedSocketUser(socket) {
    const userId = socket.data.userId;
    const username = socket.data.username;

    if (!userId || !username) {
      socket.emit("error_event", { message: "Authenticate socket first." });
      return null;
    }

    return { userId, username };
  }

  async function getRecentRounds() {
    return Round.find({}).sort({ round_id: -1 }).limit(MAX_RECENT_ROUNDS).lean();
  }

  function emitGlobalState(target = io) {
    target.emit("game_state", {
      state: gameState,
      multiplier: round2(multiplier),
      round_id: currentRound ? currentRound.round_id : null,
    });
  }

  async function emitHistory(target = io) {
    const history = await getRecentRounds();
    target.emit("history_update", { history });
  }

  async function beginWaitingState() {
    gameState = "WAITING";
    multiplier = 1.0;

    const roundId = roundIdCounter++;
    const { crashAt, fairness } = generateCrashPoint(roundId, process.env.HOUSE_SECRET);

    currentRound = await Round.create({
      round_id: roundId,
      state: "WAITING",
      started_at: null,
      crashed_at: null,
      crash_at: crashAt,
      fairness,
      countdown_ms: WAITING_MS,
    });

    io.emit("round_waiting", {
      countdown: Math.floor(WAITING_MS / 1000),
      round_id: currentRound.round_id,
    });
    emitGlobalState();

    waitingTimer = setTimeout(() => {
      void startFlyingState();
    }, WAITING_MS);
  }

  async function startFlyingState() {
    if (!currentRound) {
      return;
    }

    gameState = "FLYING";
    currentRound.state = "FLYING";
    currentRound.started_at = nowIso();
    await currentRound.save();

    io.emit("round_started", { round_id: currentRound.round_id });
    emitGlobalState();

    tickTimer = setInterval(() => {
      multiplier = round2(multiplier + 0.02);
      io.emit("multiplier_tick", { value: round2(multiplier) });

      if (multiplier >= currentRound.crash_at) {
        void crashRound();
      }
    }, TICK_MS);
  }

  async function crashRound() {
    if (!currentRound || gameState === "CRASHED") {
      return;
    }

    if (tickTimer) {
      clearInterval(tickTimer);
      tickTimer = null;
    }

    gameState = "CRASHED";
    currentRound.state = "CRASHED";
    currentRound.crashed_at = nowIso();
    await currentRound.save();

    await Bet.updateMany(
      { round_id: currentRound.round_id, status: "PLACED" },
      { $set: { status: "LOST", lost_at: nowIso() } }
    );

    io.emit("round_crashed", { crash_at: round2(currentRound.crash_at) });
    emitGlobalState();
    await emitHistory();

    crashedTimer = setTimeout(() => {
      void beginWaitingState();
    }, CRASHED_MS);
  }

  async function initializeRoundCounter() {
    const latestRound = await Round.findOne({}).sort({ round_id: -1 }).lean();
    roundIdCounter = latestRound ? latestRound.round_id + 1 : 1;
  }

  io.on("connection", (socket) => {
    socket.data.userId = null;
    socket.data.username = null;

    emitGlobalState(socket);
    void emitHistory(socket);

    socket.on("join_room", async ({ token }) => {
      try {
        const payload = jwt.verify(token, process.env.JWT_SECRET);
        const user = await User.findById(payload.userId).lean();

        if (!user) {
          socket.emit("error_event", { message: "User not found for socket auth." });
          return;
        }

        socket.data.userId = String(user._id);
        socket.data.username = user.username;
        socket.emit("joined_room", {
          username: user.username,
          balance: round2(user.balance),
          role: user.role,
        });
      } catch (_error) {
        socket.emit("error_event", { message: "Invalid or expired token." });
      }
    });

    socket.on("place_bet", async ({ amount }) => {
      try {
        if (!checkSocketRateLimit(socket, "place_bet", 4, 2000)) {
          return;
        }

        const authUser = getAuthenticatedSocketUser(socket);
        if (!authUser) {
          return;
        }
        const { userId, username } = authUser;

        if (gameState !== "WAITING" || !currentRound) {
          socket.emit("error_event", { message: "Betting is closed for this round." });
          return;
        }

        const numericAmount = Number(amount);
        if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
          socket.emit("error_event", { message: "Bet amount must be a positive number." });
          return;
        }

        if (numericAmount > 1_000_000) {
          socket.emit("error_event", { message: "Bet amount is too large." });
          return;
        }

        const betAmount = round2(numericAmount);
        if (betAmount <= 0) {
          socket.emit("error_event", { message: "Invalid bet amount." });
          return;
        }

        const existingBet = await Bet.findOne({
          round_id: currentRound.round_id,
          user_id: userId,
        }).lean();

        if (existingBet) {
          socket.emit("error_event", { message: "You already placed a bet in this round." });
          return;
        }

        const updatedUser = await User.findOneAndUpdate(
          { _id: userId, balance: { $gte: betAmount } },
          { $inc: { balance: -betAmount } },
          { new: true }
        );

        if (!updatedUser) {
          socket.emit("error_event", { message: "Insufficient balance." });
          return;
        }

        try {
          await Bet.create({
            round_id: currentRound.round_id,
            user_id: userId,
            username,
            amount: betAmount,
            placed_at: nowIso(),
            status: "PLACED",
            cashout_multiplier: null,
            payout: 0,
          });
        } catch (error) {
          await User.findByIdAndUpdate(userId, { $inc: { balance: betAmount } });
          if (error && error.code === 11000) {
            socket.emit("error_event", { message: "You already placed a bet in this round." });
            return;
          }
          throw error;
        }

        socket.emit("bet_placed", {
          amount: betAmount,
          new_balance: round2(updatedUser.balance),
          round_id: currentRound.round_id,
        });
      } catch (error) {
        socket.emit("error_event", { message: error.message || "Failed to place bet." });
      }
    });

    socket.on("cash_out", async () => {
      try {
        if (!checkSocketRateLimit(socket, "cash_out", 5, 2000)) {
          return;
        }

        const authUser = getAuthenticatedSocketUser(socket);
        if (!authUser) {
          return;
        }
        const { userId, username } = authUser;

        if (gameState !== "FLYING" || !currentRound) {
          socket.emit("error_event", { message: "Cannot cash out right now." });
          return;
        }

        const liveRound = await Round.findOne({
          round_id: currentRound.round_id,
          state: "FLYING",
        }).lean();

        if (!liveRound) {
          socket.emit("error_event", { message: "Round already crashed. Cashout rejected." });
          return;
        }

        const openBet = await Bet.findOne({
          round_id: currentRound.round_id,
          user_id: userId,
          status: "PLACED",
        }).lean();

        if (!openBet) {
          socket.emit("error_event", { message: "No active bet found or bet already settled." });
          return;
        }

        const cashoutMultiplier = round2(multiplier);
        const payout = round2(openBet.amount * cashoutMultiplier);
        const now = nowIso();

        const finalizedBet = await Bet.findOneAndUpdate(
          { _id: openBet._id, status: "PLACED" },
          {
            $set: {
              status: "CASHED_OUT",
              cashout_multiplier: cashoutMultiplier,
              payout,
              cashed_out_at: now,
            },
          },
          { new: true }
        );

        if (!finalizedBet) {
          socket.emit("error_event", { message: "Bet already settled. Cashout rejected." });
          return;
        }

        const updatedUser = await User.findByIdAndUpdate(
          userId,
          { $inc: { balance: payout } },
          { new: true }
        );

        if (!updatedUser) {
          socket.emit("error_event", { message: "User not found." });
          return;
        }

        io.emit("player_cashout", {
          username,
          multiplier: cashoutMultiplier,
          payout,
        });

        socket.emit("bet_result", {
          profit: round2(payout - openBet.amount),
          payout,
          new_balance: round2(updatedUser.balance),
        });
      } catch (error) {
        socket.emit("error_event", { message: error.message || "Failed to cash out." });
      }
    });

    socket.on("disconnect", () => {
      for (const key of socketEventLimiter.keys()) {
        if (key.startsWith(`${socket.id}:`)) {
          socketEventLimiter.delete(key);
        }
      }
    });
  });

  async function startGameLoop() {
    await initializeRoundCounter();
    await beginWaitingState();
  }

  function stopGameLoop() {
    if (tickTimer) clearInterval(tickTimer);
    if (waitingTimer) clearTimeout(waitingTimer);
    if (crashedTimer) clearTimeout(crashedTimer);
  }

  return {
    startGameLoop,
    stopGameLoop,
  };
}

module.exports = {
  registerGameSocket,
};
