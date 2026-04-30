import { useEffect, useMemo, useState } from "react";
import { io } from "socket.io-client";
import Login from "./Login";

const API_URL = import.meta.env.VITE_API_URL;
const SOCKET_URL = import.meta.env.VITE_SOCKET_URL;
if (!API_URL || !SOCKET_URL) {
  throw new Error("VITE_API_URL and VITE_SOCKET_URL must be defined.");
}
const socket = io(SOCKET_URL, { autoConnect: true });

function App() {
  const [isLoggedIn, setIsLoggedIn] = useState(() => Boolean(localStorage.getItem("token")));
  const [token, setToken] = useState(() => localStorage.getItem("token") || "");
  const [username, setUsername] = useState(() => localStorage.getItem("username") || "");
  const [role, setRole] = useState(() => localStorage.getItem("role") || "player");
  const [balance, setBalance] = useState(() => Number(localStorage.getItem("balance") || 0));
  const [errorMsg, setErrorMsg] = useState("");

  const [gameState, setGameState] = useState("WAITING");
  const [multiplier, setMultiplier] = useState(1);
  const [roundId, setRoundId] = useState(null);
  const [countdown, setCountdown] = useState(0);
  const [roundHistory, setRoundHistory] = useState([]);
  const [cashoutFeed, setCashoutFeed] = useState([]);

  const [betAmount, setBetAmount] = useState(10);
  const [myBetActive, setMyBetActive] = useState(false);
  const [myBetRoundId, setMyBetRoundId] = useState(null);
  const [cashoutAmount, setCashoutAmount] = useState(null);
  const [lastCrashAt, setLastCrashAt] = useState(null);

  const [fairnessRound, setFairnessRound] = useState("");
  const [fairnessData, setFairnessData] = useState(null);
  const [showFairnessHelp, setShowFairnessHelp] = useState(false);
  const [adminMetrics, setAdminMetrics] = useState(null);

  useEffect(() => {
    const savedToken = localStorage.getItem("token");
    if (savedToken) {
      socket.emit("join_room", { token: savedToken });
    }

    const fetchInitialHistory = async () => {
      try {
        const response = await fetch(`${API_URL}/round-history`);
        const data = await response.json();
        if (!response.ok) {
          return;
        }

        const history = (data.history || []).map((r) => ({
          round_id: r.round_id,
          crash_at: Number(r.crash_at),
          state: r.state || "CRASHED",
        }));
        setRoundHistory(history);
      } catch {
        // Ignore silent history prefetch failures.
      }
    };

    void fetchInitialHistory();

    socket.on("joined_room", (data) => {
      setBalance(Number(data.balance || 0));
      setRole(data.role || "player");
      localStorage.setItem("balance", String(Number(data.balance || 0)));
      localStorage.setItem("role", data.role || "player");
    });

    socket.on("error_event", (data) => {
      setErrorMsg(data.message || "Something went wrong.");
    });

    socket.on("game_state", (data) => {
      setGameState(data.state);
      setMultiplier(Number(data.multiplier || 1));
      setRoundId(data.round_id || null);
    });

    socket.on("round_waiting", (data) => {
      setGameState("WAITING");
      setMultiplier(1);
      setCountdown(Number(data.countdown || 0));
      setRoundId(data.round_id || null);
      setCashoutAmount(null);
      setLastCrashAt(null);
      setErrorMsg("");
      setMyBetActive(false);
      setMyBetRoundId(null);
    });

    socket.on("round_started", (data) => {
      setGameState("FLYING");
      setRoundId(data.round_id);
      setCountdown(0);
    });

    socket.on("multiplier_tick", (data) => {
      setMultiplier(Number(data.value || 1));
    });

    socket.on("player_cashout", (data) => {
      setCashoutFeed((prev) => [data, ...prev].slice(0, 8));
    });

    socket.on("round_crashed", (data) => {
      setGameState("CRASHED");
      setLastCrashAt(Number(data.crash_at));
      setMultiplier(Number(data.crash_at));
      setMyBetActive(false);
    });

    socket.on("history_update", (data) => {
      const history = (data.history || []).map((r) => ({
        round_id: r.id || r.round_id,
        crash_at: Number(r.crash_at),
        state: r.state || "CRASHED",
      }));
      setRoundHistory(history);
    });

    socket.on("bet_placed", (data) => {
      setMyBetActive(true);
      setMyBetRoundId(data.round_id);
      setBalance(Number(data.new_balance));
      localStorage.setItem("balance", String(Number(data.new_balance)));
      setCashoutAmount(null);
    });

    socket.on("bet_result", (data) => {
      setMyBetActive(false);
      setCashoutAmount(Number(data.payout));
      setBalance(Number(data.new_balance));
      localStorage.setItem("balance", String(Number(data.new_balance)));
    });

    return () => {
      socket.off("joined_room");
      socket.off("error_event");
      socket.off("game_state");
      socket.off("round_waiting");
      socket.off("round_started");
      socket.off("multiplier_tick");
      socket.off("player_cashout");
      socket.off("round_crashed");
      socket.off("history_update");
      socket.off("bet_placed");
      socket.off("bet_result");
    };
  }, []);

  const handleLoginSuccess = (name, bal, jwtToken, userRole) => {
    setIsLoggedIn(true);
    setUsername(name);
    setBalance(Number(bal));
    setToken(jwtToken);
    setRole(userRole || "player");
    socket.emit("join_room", { token: jwtToken });
  };

  const handleLogout = () => {
    localStorage.clear();
    setIsLoggedIn(false);
    setToken("");
    setUsername("");
    setRole("player");
    setBalance(0);
  };

  const handleBet = () => {
    setErrorMsg("");
    socket.emit("place_bet", { amount: Number(betAmount) });
  };

  const handleCashOut = () => {
    setErrorMsg("");
    socket.emit("cash_out");
  };

  const fetchFairness = async () => {
    setFairnessData(null);
    if (!fairnessRound) return;
    try {
      const response = await fetch(`${API_URL}/fairness/${fairnessRound}`);
      const data = await response.json();
      if (!response.ok) {
        setErrorMsg(data.message || "Failed fairness fetch.");
        return;
      }
      setFairnessData(data);
    } catch {
      setErrorMsg("Fairness endpoint unreachable.");
    }
  };

  const fetchAdminMetrics = async () => {
    try {
      const response = await fetch(`${API_URL}/admin/metrics`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await response.json();
      if (!response.ok) {
        setErrorMsg(data.message || "Admin metrics failed.");
        return;
      }
      setAdminMetrics(data);
    } catch {
      setErrorMsg("Admin metrics endpoint unreachable.");
    }
  };

  const displayMultiplier = useMemo(
    () => Number(multiplier || 1).toFixed(2),
    [multiplier]
  );
  const canBet = gameState === "WAITING" && !myBetActive;
  const canCashOut = gameState === "FLYING" && myBetActive && myBetRoundId === roundId;

  if (!isLoggedIn) {
    return <Login onLogin={handleLoginSuccess} />;
  }

  const currentX =
    gameState === "WAITING" ? 0 : Math.min((Number(multiplier) - 1) * 80, 500);
  const currentY =
    gameState === "WAITING"
      ? 300
      : Math.max(300 - (Number(multiplier) - 1) * 40, 20);

  return (
    <div
      style={{
        backgroundColor: "#111",
        color: "white",
        minHeight: "100vh",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        fontFamily: "sans-serif",
        paddingTop: "20px",
        paddingBottom: "30px",
      }}
    >
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          width: "900px",
          backgroundColor: "#222",
          padding: "10px 20px",
          borderRadius: "10px",
          marginBottom: "20px",
        }}
      >
        <h2 style={{ color: "#e50b20", margin: 0 }}>Aviator</h2>
        <div style={{ display: "flex", gap: "20px", alignItems: "center" }}>
          <div style={{ textAlign: "right" }}>
            <span style={{ fontSize: "14px", color: "#aaa" }}>
              👤 {username} ({role})
            </span>
            <h3 style={{ margin: "0", color: "#00e676" }}>₹{balance.toFixed(2)}</h3>
          </div>
          <button
            onClick={handleLogout}
            style={{
              padding: "8px 15px",
              backgroundColor: "#555",
              color: "white",
              border: "none",
              borderRadius: "5px",
              cursor: "pointer",
            }}
          >
            Logout
          </button>
        </div>
      </div>

      <div style={{ display: "flex", gap: "18px", width: "900px" }}>
        <div style={{ flex: 2 }}>
          <div
            style={{
              position: "relative",
              width: "100%",
              height: "320px",
              backgroundColor: "#0a0a0a",
              border: "2px solid #333",
              borderRadius: "10px",
              overflow: "hidden",
              marginBottom: "14px",
            }}
          >
            {gameState !== "WAITING" && (
              <svg width="100%" height="100%" style={{ position: "absolute", top: 0, left: 0 }}>
                <path
                  d={`M 0 320 Q ${currentX * 0.5} 320 ${currentX} ${currentY} L ${currentX} 320 Z`}
                  fill="rgba(229, 11, 32, 0.3)"
                  stroke="#e50b20"
                  strokeWidth="3"
                />
              </svg>
            )}

            <div
              style={{
                position: "absolute",
                left: `${currentX}px`,
                top: `${currentY - 30}px`,
                fontSize: "40px",
                transition: "all 0.1s linear",
                transform: `rotate(${gameState === "FLYING" ? -15 : gameState === "CRASHED" ? 60 : 0}deg)`,
              }}
            >
              🚀
            </div>

            <div
              style={{
                position: "absolute",
                width: "100%",
                height: "100%",
                display: "flex",
                justifyContent: "center",
                alignItems: "center",
              }}
            >
              <div
                style={{
                  fontSize: "86px",
                  fontWeight: "900",
                  color: gameState === "CRASHED" ? "#e50b20" : "white",
                }}
              >
                {displayMultiplier}x
              </div>
            </div>

            <div
              style={{
                position: "absolute",
                top: "10px",
                width: "100%",
                textAlign: "center",
                color: gameState === "CRASHED" ? "#e50b20" : "#00e676",
                fontWeight: "bold",
              }}
            >
              {gameState === "WAITING"
                ? `Waiting ${countdown}s`
                : gameState === "CRASHED"
                ? `CRASHED at ${lastCrashAt?.toFixed(2)}x`
                : "FLYING"}
            </div>
          </div>

          <div
            style={{
              width: "100%",
              padding: "16px",
              backgroundColor: "#222",
              borderRadius: "10px",
              border: "1px solid #333",
            }}
          >
            <div style={{ display: "flex", gap: "12px", alignItems: "center" }}>
              <input
                type="number"
                min={1}
                value={betAmount}
                onChange={(e) => setBetAmount(Number(e.target.value))}
                disabled={!canBet}
                style={{
                  padding: "10px",
                  fontSize: "20px",
                  width: "150px",
                  borderRadius: "5px",
                  border: "1px solid #444",
                  textAlign: "center",
                  backgroundColor: "#111",
                  color: "white",
                  fontWeight: "bold",
                }}
              />
              {!myBetActive ? (
                <button
                  onClick={handleBet}
                  disabled={!canBet}
                  style={{
                    width: "220px",
                    height: "56px",
                    fontSize: "22px",
                    backgroundColor: canBet ? "#00e676" : "#555",
                    color: canBet ? "black" : "#888",
                    border: "none",
                    borderRadius: "8px",
                    cursor: canBet ? "pointer" : "not-allowed",
                    fontWeight: "900",
                  }}
                >
                  BET
                </button>
              ) : (
                <button
                  onClick={handleCashOut}
                  disabled={!canCashOut}
                  style={{
                    width: "220px",
                    height: "56px",
                    fontSize: "22px",
                    backgroundColor: canCashOut ? "#ff9100" : "#555",
                    color: canCashOut ? "black" : "#888",
                    border: "none",
                    borderRadius: "8px",
                    cursor: canCashOut ? "pointer" : "not-allowed",
                    fontWeight: "900",
                  }}
                >
                  CASH OUT
                </button>
              )}
            </div>

            {cashoutAmount && (
              <div style={{ marginTop: "10px", color: "#00e676", fontSize: "18px", fontWeight: "bold" }}>
                You cashed out: ₹{cashoutAmount.toFixed(2)}
              </div>
            )}
            {errorMsg && <div style={{ marginTop: "8px", color: "#ff5c5c" }}>{errorMsg}</div>}
          </div>
        </div>

        <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: "12px" }}>
          <div style={{ background: "#1f1f1f", borderRadius: "10px", padding: "12px" }}>
            <h4 style={{ margin: "0 0 10px 0" }}>Player Cashouts</h4>
            {cashoutFeed.length === 0 ? (
              <div style={{ color: "#aaa", fontSize: "13px" }}>No recent cashouts</div>
            ) : (
              cashoutFeed.map((item, index) => (
                <div key={`${item.username}-${index}`} style={{ fontSize: "13px", marginBottom: "6px" }}>
                  {item.username}: {Number(item.multiplier).toFixed(2)}x (₹
                  {Number(item.payout).toFixed(2)})
                </div>
              ))
            )}
          </div>

          <div style={{ background: "#1f1f1f", borderRadius: "10px", padding: "12px" }}>
            <h4 style={{ margin: "0 0 10px 0" }}>Round History</h4>
            {roundHistory.length === 0 ? (
              <div style={{ color: "#aaa", fontSize: "13px" }}>No round history yet</div>
            ) : (
              roundHistory.slice(0, 10).map((r) => (
                <div key={r.round_id} style={{ fontSize: "13px", marginBottom: "6px" }}>
                  Round #{r.round_id}: {Number(r.crash_at).toFixed(2)}x ({r.state})
                </div>
              ))
            )}
          </div>

          <div style={{ background: "#1f1f1f", borderRadius: "10px", padding: "12px" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <h4 style={{ margin: "0 0 10px 0" }}>Fairness Verify</h4>
              <button
                onClick={() => setShowFairnessHelp((prev) => !prev)}
                style={{ fontSize: "12px", padding: "4px 8px", cursor: "pointer" }}
              >
                {showFairnessHelp ? "Hide logic" : "Show logic"}
              </button>
            </div>
            <div style={{ display: "flex", gap: "8px" }}>
              <input
                type="number"
                value={fairnessRound}
                onChange={(e) => setFairnessRound(e.target.value)}
                placeholder="Round ID"
                style={{ flex: 1, background: "#111", color: "white", border: "1px solid #444" }}
              />
              <button onClick={fetchFairness}>Check</button>
            </div>
            {showFairnessHelp && (
              <div
                style={{
                  marginTop: "8px",
                  fontSize: "12px",
                  color: "#cfcfcf",
                  background: "#121212",
                  border: "1px solid #333",
                  borderRadius: "6px",
                  padding: "8px",
                }}
              >
                Crash calculation: HMAC-SHA256(serverSeed:roundId), then take first 52 bits,
                normalize to 0-1, then map to a crash multiplier in range 1.01x to 10.00x.
              </div>
            )}
            {fairnessData && (
              <div style={{ marginTop: "8px", fontSize: "12px", wordBreak: "break-all" }}>
                <div>Crash: {Number(fairnessData.crash_at).toFixed(2)}x</div>
                <div>Seed: {fairnessData.server_seed}</div>
                <div>Nonce: {fairnessData.nonce}</div>
                <div>HMAC: {fairnessData.hmac_sha256}</div>
                <div>
                  Verified: {fairnessData.verification?.matches_stored_crash ? "Yes" : "No"}
                </div>
                <div>
                  Recalculated Crash:{" "}
                  {Number(fairnessData.verification?.calculated_crash_at || 0).toFixed(2)}x
                </div>
              </div>
            )}
          </div>

          {role === "admin" && (
            <div style={{ background: "#1f1f1f", borderRadius: "10px", padding: "12px" }}>
              <h4 style={{ margin: "0 0 10px 0" }}>Admin Panel</h4>
              <button onClick={fetchAdminMetrics}>Load Metrics</button>
              {adminMetrics && (
                <div style={{ marginTop: "8px", fontSize: "12px" }}>
                  <div>Users: {adminMetrics.users}</div>
                  <div>Rounds: {adminMetrics.rounds}</div>
                  <div>Bets: {adminMetrics.bets}</div>
                  <div>Volume: ₹{Number(adminMetrics.total_volume).toFixed(2)}</div>
                  <div>Payout: ₹{Number(adminMetrics.total_payout).toFixed(2)}</div>
                  <div>House Profit: ₹{Number(adminMetrics.house_profit).toFixed(2)}</div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default App;