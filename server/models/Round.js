const mongoose = require("mongoose");

const fairnessSchema = new mongoose.Schema(
  {
    server_seed: { type: String, required: true },
    nonce: { type: String, required: true },
    hmac_sha256: { type: String, required: true },
  },
  { _id: false }
);

const roundSchema = new mongoose.Schema(
  {
    round_id: { type: Number, required: true, unique: true, index: true },
    state: {
      type: String,
      enum: ["WAITING", "FLYING", "CRASHED"],
      required: true,
      default: "WAITING",
    },
    crash_at: { type: Number, required: true, min: 1.01 },
    started_at: { type: Date, default: null },
    crashed_at: { type: Date, default: null },
    countdown_ms: { type: Number, required: true, default: 5000 },
    fairness: { type: fairnessSchema, required: true },
  },
  {
    timestamps: { createdAt: "created_at", updatedAt: "updated_at" },
    versionKey: false,
  }
);

module.exports = mongoose.model("Round", roundSchema);
