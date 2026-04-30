const mongoose = require("mongoose");

const betSchema = new mongoose.Schema(
  {
    round_id: { type: Number, required: true, index: true },
    user_id: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    username: { type: String, required: true },
    amount: { type: Number, required: true, min: 0.01 },
    status: {
      type: String,
      enum: ["PLACED", "CASHED_OUT", "LOST"],
      required: true,
      default: "PLACED",
    },
    cashout_multiplier: { type: Number, default: null },
    payout: { type: Number, required: true, default: 0 },
    placed_at: { type: Date, required: true, default: Date.now },
    cashed_out_at: { type: Date, default: null },
    lost_at: { type: Date, default: null },
  },
  {
    timestamps: { createdAt: "created_at", updatedAt: "updated_at" },
    versionKey: false,
  }
);

betSchema.index({ round_id: 1, user_id: 1 }, { unique: true });

module.exports = mongoose.model("Bet", betSchema);
