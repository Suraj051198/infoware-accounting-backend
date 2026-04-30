const express = require("express");
const { getRoundHistory, getFairness } = require("../controllers/gameController");

const router = express.Router();

router.get("/round-history", getRoundHistory);
router.get("/fairness/:roundId", getFairness);

module.exports = router;
