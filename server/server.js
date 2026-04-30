const express = require("express");
const http = require("http");
const cors = require("cors");
const bcrypt = require("bcrypt");
const dotenv = require("dotenv");
const { Server } = require("socket.io");
const connectDB = require("./config/db");
const User = require("./models/User");
const authRoutes = require("./routes/authRoutes");
const gameRoutes = require("./routes/gameRoutes");
const adminRoutes = require("./routes/adminRoutes");
const { errorHandler, notFoundHandler } = require("./middleware/errorHandler");
const { registerGameSocket } = require("./sockets/gameSocket");

dotenv.config();

const app = express();
const PORT = Number(process.env.PORT || 5000);
const CLIENT_ORIGIN = process.env.CLIENT_ORIGIN;

app.use(cors({ origin: CLIENT_ORIGIN }));
app.use(express.json());

app.use(authRoutes);
app.use(gameRoutes);
app.use(adminRoutes);
app.use(notFoundHandler);
app.use(errorHandler);

const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: CLIENT_ORIGIN, methods: ["GET", "POST"] },
});

const gameSocket = registerGameSocket(io);

async function ensureDefaultAdmin() {
  const adminUsername = process.env.ADMIN_USERNAME;
  const adminPassword = process.env.ADMIN_PASSWORD;

  const existingAdmin = await User.findOne({ username: adminUsername });
  if (existingAdmin) {
    return;
  }

  const hashedPassword = await bcrypt.hash(adminPassword, 10);
  await User.create({
    username: adminUsername,
    password: hashedPassword,
    balance: 0,
    role: "admin",
  });
}

async function startServer() {
  if (!CLIENT_ORIGIN) {
    throw new Error("CLIENT_ORIGIN is required.");
  }
  if (!process.env.JWT_SECRET) {
    throw new Error("JWT_SECRET is required.");
  }
  if (!process.env.HOUSE_SECRET) {
    throw new Error("HOUSE_SECRET is required.");
  }
  if (!process.env.ADMIN_USERNAME || !process.env.ADMIN_PASSWORD) {
    throw new Error("ADMIN_USERNAME and ADMIN_PASSWORD are required.");
  }

  await connectDB();
  await ensureDefaultAdmin();
  await gameSocket.startGameLoop();
  server.listen(PORT);
}

startServer().catch((error) => {
  console.error("Failed to start server:", error.message);
  process.exit(1);
});