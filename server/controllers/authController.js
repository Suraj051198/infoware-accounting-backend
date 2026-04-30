const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");
const User = require("../models/User");
const { round2 } = require("../utils/helpers");

async function register(req, res) {
  try {
    const { username, password } = req.body;

    if (!username || !password) {
      return res.status(400).json({ message: "Username and password are required." });
    }

    const existing = await User.findOne({ username: username.trim() });
    if (existing) {
      return res.status(400).json({ message: "Username already exists! Please login." });
    }

    const hashedPassword = await bcrypt.hash(password, 10);
    await User.create({
      username: username.trim(),
      password: hashedPassword,
      balance: 1000,
      role: "player",
    });

    return res.json({ message: "Account created successfully! You can login now." });
  } catch (error) {
    return res.status(500).json({ message: error.message || "Server error" });
  }
}

async function login(req, res) {
  try {
    const { username, password } = req.body;
    const user = await User.findOne({ username: username?.trim() });

    if (!user) {
      return res.status(401).json({ message: "User not found! Please register." });
    }

    const valid = await bcrypt.compare(password || "", user.password);
    if (!valid) {
      return res.status(401).json({ message: "Incorrect password!" });
    }

    const token = jwt.sign(
      { username: user.username, role: user.role, userId: String(user._id) },
      process.env.JWT_SECRET,
      { expiresIn: "12h" }
    );

    return res.json({
      token,
      username: user.username,
      balance: round2(user.balance),
      role: user.role,
    });
  } catch (error) {
    return res.status(500).json({ message: error.message || "Server error" });
  }
}

module.exports = {
  register,
  login,
};
