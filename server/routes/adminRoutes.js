const express = require("express");
const { getMetrics } = require("../controllers/adminController");
const { requireAuth, requireAdmin } = require("../middleware/auth");

const router = express.Router();

router.get("/admin/metrics", requireAuth, requireAdmin, getMetrics);

module.exports = router;
