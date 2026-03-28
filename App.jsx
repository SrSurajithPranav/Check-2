import { useEffect, useState, useRef } from "react";
import { socket } from "./socket";

const ROLE_COLORS = {
  Batsman: "#f59e0b",
  Bowler: "#3b82f6",
  Wicketkeeper: "#a78bfa",
  "All-Rounder": "#10b981",
};

const fmtAmt = (v) => {
  if (!v && v !== 0) return "—";
  if (v >= 10000000) return `₹${(v / 10000000).toFixed(2)} Cr`;
  return `₹${(v / 100000).toFixed(0)}L`;
};

const inc = (b) => {
  if (b < 10000000) return 500000;
  if (b < 50000000) return 1000000;
  return 2000000;
};

const SCREEN = { LOBBY: "lobby", WAITING: "waiting", AUCTION: "auction", DONE: "done" };

export default function App() {
  const [screen, setScreen] = useState(SCREEN.LOBBY);
  const [name, setName] = useState("");
  const [roomInput, setRoomInput] = useState("");
  const [roomId, setRoomId] = useState("");
  const [isHost, setIsHost] = useState(false);
  const [players, setPlayers] = useState([]);
  const [error, setError] = useState("");

  // Auction state
  const [me, setMe] = useState(null);
  const [current, setCurrent] = useState(null);
  const [bidAmt, setBidAmt] = useState(0);
  const [leader, setLeader] = useState({ team: null, amt: 0 });
  const [timer, setTimer] = useState(20);
  const [log, setLog] = useState([]);
  const [flash, setFlash] = useState(null);
  const [results, setResults] = useState(null);

  const logRef = useRef([]);

  const addLog = (msg, type = "") => {
    const entry = { msg, type, id: Date.now() + Math.random() };
    logRef.current = [entry, ...logRef.current].slice(0, 80);
    setLog([...logRef.current]);
  };

  useEffect(() => {
    socket.on("room", (id) => {
      setRoomId(id);
      setIsHost(true);
      setScreen(SCREEN.WAITING);
    });

    socket.on("players", (list) => {
      setPlayers(list);
    });

    socket.on("error", (msg) => {
      setError(msg);
    });

    socket.on("started", () => {
      setScreen(SCREEN.AUCTION);
      // request my info
      socket.emit("me", roomId);
    });

    socket.on("me", (data) => {
      setMe(data);
    });

    socket.on("player", (p) => {
      setCurrent(p);
      setBidAmt(p.basePrice);
      setLeader({ team: null, amt: p.basePrice });
      addLog(`🏏 UP: ${p.name} (Base: ${fmtAmt(p.basePrice)})`);
    });

    socket.on("bid", ({ team, amt }) => {
      setBidAmt(amt);
      setLeader({ team, amt });
      if (team) addLog(`💰 ${team} bids ${fmtAmt(amt)}`, "bid");
    });

    socket.on("timer", (t) => {
      setTimer(t);
    });

    socket.on("sold", ({ player, team, amt }) => {
      addLog(`✅ SOLD: ${player} → ${team} for ${fmtAmt(amt)}`, "sold");
      setFlash({ type: "sold", text: "SOLD!" });
      setTimeout(() => setFlash(null), 1300);
      // refresh my info
      socket.emit("me", roomId);
    });

    socket.on("unsold", (name) => {
      addLog(`❌ UNSOLD: ${name}`, "unsold");
      setFlash({ type: "unsold", text: "UNSOLD" });
      setTimeout(() => setFlash(null), 1300);
    });

    socket.on("auctionEnd", () => {
      setScreen(SCREEN.DONE);
    });

    return () => {
      socket.off("room"); socket.off("players"); socket.off("error");
      socket.off("started"); socket.off("me"); socket.off("player");
      socket.off("bid"); socket.off("timer"); socket.off("sold");
      socket.off("unsold"); socket.off("auctionEnd");
    };
  }, [roomId]);

  const createRoom = () => {
    if (!name.trim()) { setError("Enter your name first"); return; }
    setError("");
    socket.emit("create", { name: name.trim() });
  };

  const joinRoom = () => {
    if (!name.trim()) { setError("Enter your name first"); return; }
    if (!roomInput.trim()) { setError("Enter a room code"); return; }
    setError("");
    const rid = roomInput.trim().toUpperCase();
    setRoomId(rid);
    socket.emit("join", { room: rid, name: name.trim() });
    setScreen(SCREEN.WAITING);
  };

  const startAuction = () => {
    socket.emit("start", roomId);
  };

  const placeBid = () => {
    const nextBid = bidAmt + inc(bidAmt);
    socket.emit("bid", { room: roomId, amt: nextBid });
  };

  const placeHighBid = () => {
    const nextBid = bidAmt + inc(bidAmt) * 2;
    socket.emit("bid", { room: roomId, amt: nextBid });
  };

  const iAmLeading = me && leader.team === me.team;
  const nextBid = bidAmt + inc(bidAmt);
  const canAfford = me && me.purse >= nextBid;

  return (
    <div className="wrap">
      {/* Header */}
      <div className="header">
        <div className="logo">AUXIN</div>
        <div className="tagline">IPL Auction · Multiplayer · Real-Time</div>
      </div>

      {/* ── LOBBY ── */}
      {screen === SCREEN.LOBBY && (
        <div className="lobby-grid">
          <div className="card">
            <div className="card-title">Create Room</div>
            {error && <div className="error-msg">{error}</div>}
            <div className="field">
              <label>Your Name</label>
              <input
                placeholder="Team owner name..."
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </div>
            <button className="btn btn-gold" onClick={createRoom}>
              Create Room
            </button>
          </div>

          <div className="card">
            <div className="card-title">Join Room</div>
            <div className="field">
              <label>Your Name</label>
              <input
                placeholder="Team owner name..."
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </div>
            <div className="field">
              <label>Room Code</label>
              <input
                placeholder="e.g. AB12CD"
                value={roomInput}
                onChange={(e) => setRoomInput(e.target.value.toUpperCase())}
                maxLength={6}
              />
            </div>
            <button className="btn btn-blue" onClick={joinRoom}>
              Join Room
            </button>
          </div>
        </div>
      )}

      {/* ── WAITING ── */}
      {screen === SCREEN.WAITING && (
        <div className="card">
          <div className="card-title">Waiting Room</div>
          <div className="room-code">{roomId}</div>
          <div className="room-hint">Share this code with friends</div>

          <div style={{ marginBottom: 16 }}>
            {players.map((p, i) => (
              <div className="player-slot" key={p.id}>
                <span>{p.name}</span>
                {p.id === socket.id && <span className="slot-you">YOU</span>}
                <span className="slot-team">Team {String.fromCharCode(65 + i)}</span>
              </div>
            ))}
          </div>

          {isHost ? (
            <button
              className="btn btn-green"
              onClick={startAuction}
              disabled={players.length < 2}
            >
              {players.length < 2 ? "Waiting for players..." : `Start Auction (${players.length} teams)`}
            </button>
          ) : (
            <div style={{ textAlign: "center", fontFamily: "Space Mono, monospace", color: "var(--muted)", fontSize: 13 }}>
              <span className="status-dot yellow" />
              Waiting for host to start...
            </div>
          )}
        </div>
      )}

      {/* ── AUCTION ── */}
      {screen === SCREEN.AUCTION && (
        <div>
          {/* My bar */}
          {me && (
            <div className="my-bar">
              <div>
                <div className="my-team-name">{me.team}</div>
                <div style={{ fontSize: 12, color: "var(--muted)", fontFamily: "Space Mono", marginTop: 2 }}>
                  {me.squad?.length ?? 0} players acquired
                </div>
              </div>
              <div className="my-purse">Purse: {fmtAmt(me.purse)}</div>
            </div>
          )}

          {/* Player on block */}
          {current && (
            <div className="player-card">
              <div>
                <div className="player-name">{current.name}</div>
                <div className="player-meta">
                  <span
                    className="role-badge"
                    style={{
                      background: (ROLE_COLORS[current.role] || "#888") + "22",
                      color: ROLE_COLORS[current.role] || "#888",
                      border: `1px solid ${(ROLE_COLORS[current.role] || "#888")}55`,
                    }}
                  >
                    {current.role}
                  </span>
                  <span className="player-base">Base: {fmtAmt(current.basePrice)}</span>
                </div>
              </div>
              <div className="timer-block">
                <div className={`timer-num ${timer <= 5 ? "timer-urgent" : "timer-normal"}`}>
                  {String(timer).padStart(2, "0")}
                </div>
                <div className="timer-label">seconds</div>
              </div>
            </div>
          )}

          {/* Bid stats */}
          <div className="bid-section">
            <div className="bid-stat">
              <div className="bid-stat-val">{fmtAmt(bidAmt)}</div>
              <div className="bid-stat-label">Current Bid</div>
            </div>
            <div className="bid-stat">
              <div className="bid-stat-val" style={{ color: leader.team ? "var(--accent)" : "var(--muted)", fontSize: 16 }}>
                {leader.team ?? "No bids yet"}
              </div>
              <div className="bid-stat-label">Leading</div>
            </div>
            <div className="bid-stat">
              <div className="bid-stat-val">{fmtAmt(nextBid)}</div>
              <div className="bid-stat-label">Your Next Bid</div>
            </div>
          </div>

          {/* Bid buttons */}
          <div className="bid-actions">
            <button
              className="bid-btn primary"
              onClick={placeBid}
              disabled={!canAfford || iAmLeading}
            >
              {iAmLeading ? "🏆 You're Leading" : `BID ${fmtAmt(nextBid)}`}
            </button>
            <button
              className="bid-btn"
              onClick={placeHighBid}
              disabled={!canAfford || iAmLeading || me?.purse < bidAmt + inc(bidAmt) * 2}
            >
              RAISE +{fmtAmt(inc(bidAmt) * 2)}
            </button>
          </div>

          {/* Log */}
          <div className="log-panel">
            <div className="log-title">Live Feed</div>
            {log.map((l) => (
              <div key={l.id} className={`log-item ${l.type}`}>{l.msg}</div>
            ))}
          </div>
        </div>
      )}

      {/* ── DONE ── */}
      {screen === SCREEN.DONE && (
        <div>
          <div className="winner-banner">
            <h2>🏏 Auction Complete</h2>
            <p>Final results — check your squad</p>
          </div>
          {me && (
            <div className="card">
              <div className="card-title">Your Team: {me.team}</div>
              <div className="my-purse" style={{ marginBottom: 12 }}>Remaining purse: {fmtAmt(me.purse)}</div>
              {me.squad?.map((p, i) => (
                <div key={i} className="result-player-item">
                  {p.name} · <span>{fmtAmt(p.paid || p.basePrice)}</span>
                </div>
              ))}
              {(!me.squad || me.squad.length === 0) && (
                <div style={{ color: "var(--muted)", fontFamily: "Space Mono", fontSize: 12 }}>No players acquired</div>
              )}
            </div>
          )}
          <div style={{ textAlign: "center", marginTop: 24 }}>
            <button className="btn btn-gold" style={{ width: "auto", padding: "14px 40px" }} onClick={() => window.location.reload()}>
              Play Again
            </button>
          </div>
        </div>
      )}

      {/* Flash overlay */}
      {flash && (
        <div className="result-flash">
          <div className={`flash-text flash-${flash.type}`}>{flash.text}</div>
        </div>
      )}
    </div>
  );
}
