import React, { useState, useEffect, useRef, useCallback } from "react";
import { Send, Mic, Image as ImageIcon, Paperclip, Smile, Square, Users, Globe2, Radio, X, Download } from "lucide-react";

// ---------------------------------------------------------------------------
// i18n
// ---------------------------------------------------------------------------
const STR = {
  en: {
    appName: "Signal",
    tagline: "Open frequency. Anyone can transmit.",
    joinTitle: "Pick a call sign",
    joinSub: "No account, no password. Just a name to broadcast under.",
    joinPlaceholder: "e.g. NightHawk",
    joinBtn: "Go live",
    joinHint: "Your call sign is only remembered for this session.",
    onAir: "channels online",
    global: "Open Channel",
    globalSub: "everyone hears everyone",
    directTab: "Direct",
    online: "On frequency now",
    noOnline: "No one else is broadcasting right now.",
    typePlaceholder: "Transmit a message…",
    you: "you",
    recording: "Recording…",
    tapToStop: "tap to stop",
    sendVoice: "Send voice note",
    dropDoc: "Send a document",
    dropImg: "Send an image",
    emoji: "Emoji",
    switchLang: "বাংলা",
    leave: "Sign off",
    privacyNote: "No profiles, no history beyond this session — only call signs are visible.",
    fileTooBig: "That file is too large for the open channel (max ~3MB).",
    startDM: "Message privately",
    backToGlobal: "Back to Open Channel",
    micDenied: "Microphone access was denied — voice notes need it.",
    connecting: "Tuning in…",
  },
  bn: {
    appName: "সিগন্যাল",
    tagline: "খোলা চ্যানেল। যে কেউ কথা বলতে পারবে।",
    joinTitle: "একটা কল সাইন বেছে নিন",
    joinSub: "কোনো অ্যাকাউন্ট বা পাসওয়ার্ড লাগবে না। শুধু একটা নাম দিন।",
    joinPlaceholder: "যেমন: নাইটহক",
    joinBtn: "লাইভ হোন",
    joinHint: "আপনার কল সাইন শুধু এই সেশনের জন্য মনে রাখা হবে।",
    onAir: "জন এখন চ্যানেলে",
    global: "খোলা চ্যানেল",
    globalSub: "সবাই সবার কথা শুনবে",
    directTab: "সরাসরি",
    online: "এখন যারা অনলাইনে",
    noOnline: "এই মুহূর্তে আর কেউ অনলাইনে নেই।",
    typePlaceholder: "মেসেজ লিখুন…",
    you: "আপনি",
    recording: "রেকর্ডিং চলছে…",
    tapToStop: "থামাতে ট্যাপ করুন",
    sendVoice: "ভয়েস মেসেজ পাঠান",
    dropDoc: "ডকুমেন্ট পাঠান",
    dropImg: "ছবি পাঠান",
    emoji: "ইমোজি",
    switchLang: "English",
    leave: "সাইন অফ",
    privacyNote: "কোনো প্রোফাইল নেই, কোনো তথ্য দেখা যাবে না — শুধু কল সাইন দেখা যাবে।",
    fileTooBig: "খোলা চ্যানেলের জন্য ফাইলটি অনেক বড় (সর্বোচ্চ ~৩ মেগাবাইট)।",
    startDM: "ব্যক্তিগতভাবে মেসেজ করুন",
    backToGlobal: "খোলা চ্যানেলে ফিরুন",
    micDenied: "মাইক্রোফোন অ্যাক্সেস দেওয়া হয়নি — ভয়েস মেসেজের জন্য এটি দরকার।",
    connecting: "সংযোগ হচ্ছে…",
  },
};

const EMOJIS = ["😀","😂","😍","😎","🥳","😢","😡","👍","👎","🙏","🔥","🎉","❤️","💯","😴","🤔","👋","✅","😱","🤝"];

const MAX_INLINE_BYTES = 3 * 1024 * 1024; // ~3MB safety margin under the 5MB storage cap

function dmKey(a, b) {
  return "dm:" + [a, b].sort().join("::");
}

function uid() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

function fileToDataUrl(file) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result);
    r.onerror = reject;
    r.readAsDataURL(file);
  });
}

function resizeImage(file, maxDim = 1280, quality = 0.72) {
  return new Promise((resolve, reject) => {
    const img = new window.Image();
    const reader = new FileReader();
    reader.onload = (e) => {
      img.onload = () => {
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          if (width > height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL("image/jpeg", quality));
      };
      img.onerror = reject;
      img.src = e.target.result;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

function timeAgo(ts) {
  const d = new Date(ts);
  return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

// ---------------------------------------------------------------------------
// Storage helpers (best-effort, tolerant of missing keys)
// ---------------------------------------------------------------------------
async function safeGet(key, shared) {
  try {
    const r = await window.storage.get(key, shared);
    return r ? r.value : null;
  } catch {
    return null;
  }
}
async function safeSet(key, value, shared) {
  try {
    await window.storage.set(key, value, shared);
    return true;
  } catch {
    return false;
  }
}

// ---------------------------------------------------------------------------
// Main App
// ---------------------------------------------------------------------------
export default function App() {
  const [lang, setLang] = useState("en");
  const t = STR[lang];
  const [name, setName] = useState("");
  const [joined, setJoined] = useState(false);
  const [joinInput, setJoinInput] = useState("");
  const [activeThread, setActiveThread] = useState("global"); // "global" or a peer name
  const [onlineUsers, setOnlineUsers] = useState([]);
  const [messages, setMessages] = useState({}); // { threadKey: [msg,...] }
  const [draft, setDraft] = useState("");
  const [showEmoji, setShowEmoji] = useState(false);
  const [recording, setRecording] = useState(false);
  const [recSeconds, setRecSeconds] = useState(0);
  const [toast, setToast] = useState(null);

  const mediaRecorderRef = useRef(null);
  const chunksRef = useRef([]);
  const recTimerRef = useRef(null);
  const scrollRef = useRef(null);
  const fileInputRef = useRef(null);
  const docInputRef = useRef(null);

  const threadKey = activeThread === "global" ? "public:messages" : dmKey(name, activeThread);

  const flash = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3200);
  };

  // ---- presence heartbeat ----
  useEffect(() => {
    if (!joined) return;
    let stop = false;
    const beat = async () => {
      await safeSet("presence:" + name, JSON.stringify({ name, lastSeen: Date.now() }), true);
    };
    beat();
    const iv = setInterval(beat, 4000);
    return () => {
      stop = true;
      clearInterval(iv);
    };
  }, [joined, name]);

  // ---- poll online users ----
  useEffect(() => {
    if (!joined) return;
    const poll = async () => {
      try {
        const list = await window.storage.list("presence:", true);
        if (!list || !list.keys) return;
        const now = Date.now();
        const users = [];
        for (const k of list.keys) {
          const raw = await safeGet(k, true);
          if (!raw) continue;
          try {
            const p = JSON.parse(raw);
            if (now - p.lastSeen < 12000 && p.name !== name) users.push(p.name);
          } catch {}
        }
        setOnlineUsers([...new Set(users)]);
      } catch {}
    };
    poll();
    const iv = setInterval(poll, 3500);
    return () => clearInterval(iv);
  }, [joined, name]);

  // ---- poll messages for active thread ----
  const loadThread = useCallback(async () => {
    if (!joined) return;
    const shared = true;
    const raw = await safeGet(threadKey, shared);
    if (raw) {
      try {
        const arr = JSON.parse(raw);
        setMessages((m) => ({ ...m, [threadKey]: arr }));
      } catch {}
    } else {
      setMessages((m) => ({ ...m, [threadKey]: m[threadKey] || [] }));
    }
  }, [threadKey, joined]);

  useEffect(() => {
    loadThread();
    const iv = setInterval(loadThread, 2500);
    return () => clearInterval(iv);
  }, [loadThread]);

  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
  }, [messages[threadKey]]);

  const pushMessage = async (msg) => {
    const existingRaw = await safeGet(threadKey, true);
    let arr = [];
    if (existingRaw) {
      try { arr = JSON.parse(existingRaw); } catch {}
    }
    arr = [...arr, msg].slice(-200); // cap thread length
    setMessages((m) => ({ ...m, [threadKey]: arr }));
    await safeSet(threadKey, JSON.stringify(arr), true);
  };

  const handleJoin = () => {
    const clean = joinInput.trim().slice(0, 24);
    if (!clean) return;
    setName(clean);
    setJoined(true);
  };

  const sendText = async () => {
    const text = draft.trim();
    if (!text) return;
    setDraft("");
    setShowEmoji(false);
    await pushMessage({ id: uid(), type: "text", from: name, text, ts: Date.now() });
  };

  const addEmoji = (e) => setDraft((d) => d + e);

  const handleImageFile = async (file) => {
    if (!file) return;
    try {
      const dataUrl = await resizeImage(file);
      if (dataUrl.length > MAX_INLINE_BYTES * 1.4) {
        flash(t.fileTooBig);
        return;
      }
      await pushMessage({ id: uid(), type: "image", from: name, data: dataUrl, ts: Date.now() });
    } catch {
      flash(t.fileTooBig);
    }
  };

  const handleDocFile = async (file) => {
    if (!file) return;
    if (file.size > MAX_INLINE_BYTES) {
      flash(t.fileTooBig);
      return;
    }
    const dataUrl = await fileToDataUrl(file);
    await pushMessage({
      id: uid(),
      type: "doc",
      from: name,
      data: dataUrl,
      filename: file.name,
      size: file.size,
      ts: Date.now(),
    });
  };

  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mr = new MediaRecorder(stream);
      chunksRef.current = [];
      mr.ondataavailable = (e) => chunksRef.current.push(e.data);
      mr.onstop = async () => {
        stream.getTracks().forEach((tr) => tr.stop());
        const blob = new Blob(chunksRef.current, { type: "audio/webm" });
        if (blob.size > MAX_INLINE_BYTES) {
          flash(t.fileTooBig);
          return;
        }
        const dataUrl = await new Promise((resolve) => {
          const r = new FileReader();
          r.onload = () => resolve(r.result);
          r.readAsDataURL(blob);
        });
        await pushMessage({ id: uid(), type: "voice", from: name, data: dataUrl, ts: Date.now() });
      };
      mediaRecorderRef.current = mr;
      mr.start();
      setRecording(true);
      setRecSeconds(0);
      recTimerRef.current = setInterval(() => {
        setRecSeconds((s) => {
          if (s >= 59) {
            stopRecording();
            return s;
          }
          return s + 1;
        });
      }, 1000);
    } catch {
      flash(t.micDenied);
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
      mediaRecorderRef.current.stop();
    }
    clearInterval(recTimerRef.current);
    setRecording(false);
  };

  const currentMessages = messages[threadKey] || [];

  // -------------------------------------------------------------------------
  // JOIN SCREEN
  // -------------------------------------------------------------------------
  if (!joined) {
    return (
      <div style={styles.joinWrap}>
        <style>{globalCss}</style>
        <div style={styles.joinCard}>
          <div style={styles.joinGlyph}>
            <Radio size={30} color="#F2A93B" strokeWidth={1.6} />
          </div>
          <div style={styles.brandRow}>
            <span style={styles.brandName}>{t.appName}</span>
            <button style={styles.langBtn} onClick={() => setLang(lang === "en" ? "bn" : "en")}>
              <Globe2 size={13} style={{ marginRight: 5 }} />
              {t.switchLang}
            </button>
          </div>
          <p style={styles.tagline}>{t.tagline}</p>

          <div style={{ marginTop: 28 }}>
            <div style={styles.label}>{t.joinTitle}</div>
            <div style={styles.subLabel}>{t.joinSub}</div>
            <input
              autoFocus
              value={joinInput}
              onChange={(e) => setJoinInput(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleJoin()}
              placeholder={t.joinPlaceholder}
              style={styles.joinInput}
              maxLength={24}
            />
            <button style={styles.joinBtn} onClick={handleJoin} disabled={!joinInput.trim()}>
              {t.joinBtn} →
            </button>
            <div style={styles.joinHint}>{t.joinHint}</div>
          </div>
        </div>
      </div>
    );
  }

  // -------------------------------------------------------------------------
  // MAIN CHAT
  // -------------------------------------------------------------------------
  return (
    <div style={styles.appWrap}>
      <style>{globalCss}</style>

      {/* Sidebar */}
      <div style={styles.sidebar}>
        <div style={styles.sideHeader}>
          <Radio size={18} color="#F2A93B" strokeWidth={1.8} />
          <span style={styles.sideBrand}>{t.appName}</span>
        </div>
        <div style={styles.youRow}>
          <div style={styles.avatarDot} />
          <div>
            <div style={styles.youName}>{name}</div>
            <div style={styles.youTag}>{t.you}</div>
          </div>
        </div>

        <button
          style={{
            ...styles.channelRow,
            ...(activeThread === "global" ? styles.channelRowActive : {}),
          }}
          onClick={() => setActiveThread("global")}
        >
          <span style={styles.channelDot} />
          <div style={{ textAlign: "left" }}>
            <div style={styles.channelName}>{t.global}</div>
            <div style={styles.channelSub}>{t.globalSub}</div>
          </div>
        </button>

        <div style={styles.onlineHeader}>
          <Users size={13} />
          <span>{t.online}</span>
          <span style={styles.onlineCount}>{onlineUsers.length}</span>
        </div>
        <div style={styles.onlineList}>
          {onlineUsers.length === 0 && <div style={styles.noOnline}>{t.noOnline}</div>}
          {onlineUsers.map((u) => (
            <button
              key={u}
              onClick={() => setActiveThread(u)}
              style={{
                ...styles.userRow,
                ...(activeThread === u ? styles.userRowActive : {}),
              }}
            >
              <span style={styles.userDot} />
              {u}
            </button>
          ))}
        </div>

        <div style={styles.sideFooter}>
          <button style={styles.langBtnGhost} onClick={() => setLang(lang === "en" ? "bn" : "en")}>
            <Globe2 size={13} style={{ marginRight: 5 }} />
            {t.switchLang}
          </button>
          <div style={styles.privacyNote}>{t.privacyNote}</div>
        </div>
      </div>

      {/* Chat panel */}
      <div style={styles.chatPanel}>
        <div style={styles.chatHeader}>
          <div>
            <div style={styles.chatTitle}>
              {activeThread === "global" ? t.global : activeThread}
            </div>
            <div style={styles.chatSub}>
              {activeThread === "global" ? t.globalSub : t.startDM}
            </div>
          </div>
          {activeThread !== "global" && (
            <button style={styles.backBtn} onClick={() => setActiveThread("global")}>
              {t.backToGlobal}
            </button>
          )}
        </div>

        <div style={styles.messages} ref={scrollRef}>
          {currentMessages.map((m) => (
            <MessageBubble key={m.id} msg={m} mine={m.from === name} />
          ))}
        </div>

        {toast && <div style={styles.toast}>{toast}</div>}

        {recording && (
          <div style={styles.recordingBar}>
            <span style={styles.recPulse} />
            {t.recording} 0:{String(recSeconds).padStart(2, "0")} — {t.tapToStop}
          </div>
        )}

        {showEmoji && (
          <div style={styles.emojiPanel}>
            {EMOJIS.map((e) => (
              <button key={e} style={styles.emojiBtn} onClick={() => addEmoji(e)}>
                {e}
              </button>
            ))}
          </div>
        )}

        <div style={styles.composer}>
          <button style={styles.iconBtn} title={t.emoji} onClick={() => setShowEmoji((s) => !s)}>
            <Smile size={19} />
          </button>
          <button
            style={styles.iconBtn}
            title={t.dropImg}
            onClick={() => fileInputRef.current && fileInputRef.current.click()}
          >
            <ImageIcon size={19} />
          </button>
          <button
            style={styles.iconBtn}
            title={t.dropDoc}
            onClick={() => docInputRef.current && docInputRef.current.click()}
          >
            <Paperclip size={19} />
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            style={{ display: "none" }}
            onChange={(e) => {
              handleImageFile(e.target.files[0]);
              e.target.value = "";
            }}
          />
          <input
            ref={docInputRef}
            type="file"
            style={{ display: "none" }}
            onChange={(e) => {
              handleDocFile(e.target.files[0]);
              e.target.value = "";
            }}
          />

          <input
            style={styles.textInput}
            placeholder={t.typePlaceholder}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && sendText()}
          />

          {draft.trim() ? (
            <button style={styles.sendBtn} onClick={sendText}>
              <Send size={17} />
            </button>
          ) : (
            <button
              style={{ ...styles.sendBtn, ...(recording ? styles.sendBtnRec : {}) }}
              onMouseDown={startRecording}
              onMouseUp={stopRecording}
              onTouchStart={startRecording}
              onTouchEnd={stopRecording}
              title={t.sendVoice}
            >
              {recording ? <Square size={15} /> : <Mic size={17} />}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Message bubble
// ---------------------------------------------------------------------------
function MessageBubble({ msg, mine }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: mine ? "flex-end" : "flex-start", marginBottom: 14 }}>
      {!mine && <div style={styles.bubbleFrom}>{msg.from}</div>}
      <div style={{ ...styles.bubble, ...(mine ? styles.bubbleMine : styles.bubbleTheirs) }}>
        {msg.type === "text" && <span>{msg.text}</span>}
        {msg.type === "image" && (
          <img src={msg.data} alt="shared" style={styles.imageMsg} />
        )}
        {msg.type === "voice" && (
          <audio controls src={msg.data} style={{ width: 220 }} />
        )}
        {msg.type === "doc" && (
          <a
            href={msg.data}
            download={msg.filename}
            style={styles.docLink}
          >
            <Paperclip size={14} />
            <span style={{ marginLeft: 6, marginRight: 8 }}>{msg.filename}</span>
            <Download size={13} />
          </a>
        )}
      </div>
      <div style={styles.bubbleTime}>{timeAgo(msg.ts)}</div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Styles
// ---------------------------------------------------------------------------
const NAVY = "#0E111A";
const PANEL = "#161B27";
const PANEL2 = "#1D2333";
const AMBER = "#F2A93B";
const TEAL = "#2BB3A3";
const TEXT = "#E7E9F2";
const SUBTEXT = "#8A90A6";

const globalCss = `
  @import url('https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@400;500;600;700&display=swap');
  * { box-sizing: border-box; }
  body { margin: 0; }
  ::-webkit-scrollbar { width: 8px; }
  ::-webkit-scrollbar-thumb { background: #2A3145; border-radius: 8px; }
  @keyframes pulse { 0%,100% { opacity: 1; } 50% { opacity: 0.3; } }
`;

const styles = {
  joinWrap: {
    minHeight: "100vh",
    background: `radial-gradient(circle at 20% 20%, #171C2C 0%, ${NAVY} 60%)`,
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    fontFamily: "'Space Grotesk', 'Segoe UI', sans-serif",
    padding: 20,
  },
  joinCard: {
    background: PANEL,
    border: "1px solid #262D42",
    borderRadius: 18,
    padding: "36px 34px",
    width: 380,
    maxWidth: "100%",
    boxShadow: "0 20px 60px rgba(0,0,0,0.45)",
  },
  joinGlyph: {
    width: 52,
    height: 52,
    borderRadius: 14,
    background: "#1E2436",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 18,
  },
  brandRow: { display: "flex", alignItems: "center", justifyContent: "space-between" },
  brandName: { color: TEXT, fontSize: 22, fontWeight: 700, letterSpacing: 0.3 },
  tagline: { color: SUBTEXT, fontSize: 13.5, marginTop: 6, lineHeight: 1.5 },
  label: { color: TEXT, fontSize: 15, fontWeight: 600 },
  subLabel: { color: SUBTEXT, fontSize: 12.5, marginTop: 4, marginBottom: 14, lineHeight: 1.5 },
  joinInput: {
    width: "100%",
    background: "#10141F",
    border: "1px solid #2A3145",
    borderRadius: 10,
    padding: "12px 14px",
    color: TEXT,
    fontSize: 14.5,
    outline: "none",
  },
  joinBtn: {
    width: "100%",
    marginTop: 12,
    background: AMBER,
    color: "#221604",
    border: "none",
    borderRadius: 10,
    padding: "12px 14px",
    fontSize: 14.5,
    fontWeight: 700,
    cursor: "pointer",
  },
  joinHint: { color: "#5C6480", fontSize: 11, marginTop: 10, textAlign: "center" },
  langBtn: {
    background: "transparent",
    border: "1px solid #2A3145",
    color: SUBTEXT,
    borderRadius: 8,
    padding: "5px 10px",
    fontSize: 12,
    display: "flex",
    alignItems: "center",
    cursor: "pointer",
  },
  appWrap: {
    display: "flex",
    height: "100vh",
    background: NAVY,
    fontFamily: "'Space Grotesk', 'Segoe UI', sans-serif",
    color: TEXT,
  },
  sidebar: {
    width: 250,
    minWidth: 250,
    background: PANEL,
    borderRight: "1px solid #232A3D",
    display: "flex",
    flexDirection: "column",
    padding: "18px 14px",
  },
  sideHeader: { display: "flex", alignItems: "center", gap: 8, marginBottom: 18 },
  sideBrand: { fontWeight: 700, fontSize: 16 },
  youRow: {
    display: "flex",
    alignItems: "center",
    gap: 10,
    background: "#10141F",
    border: "1px solid #232A3D",
    borderRadius: 10,
    padding: "9px 11px",
    marginBottom: 16,
  },
  avatarDot: { width: 9, height: 9, borderRadius: 999, background: TEAL, boxShadow: `0 0 0 3px ${TEAL}33` },
  youName: { fontSize: 13.5, fontWeight: 600 },
  youTag: { fontSize: 10.5, color: SUBTEXT },
  channelRow: {
    display: "flex",
    alignItems: "center",
    gap: 10,
    width: "100%",
    background: "transparent",
    border: "none",
    borderRadius: 10,
    padding: "10px 11px",
    cursor: "pointer",
    marginBottom: 4,
  },
  channelRowActive: { background: "#1E2436" },
  channelDot: { width: 8, height: 8, borderRadius: 999, background: AMBER },
  channelName: { fontSize: 13.5, fontWeight: 600, color: TEXT },
  channelSub: { fontSize: 10.5, color: SUBTEXT },
  onlineHeader: {
    display: "flex",
    alignItems: "center",
    gap: 6,
    color: SUBTEXT,
    fontSize: 11,
    textTransform: "uppercase",
    letterSpacing: 0.6,
    marginTop: 18,
    marginBottom: 8,
    padding: "0 4px",
  },
  onlineCount: { marginLeft: "auto", background: "#232A3D", padding: "1px 7px", borderRadius: 999, fontSize: 10.5 },
  onlineList: { flex: 1, overflowY: "auto" },
  noOnline: { color: "#5C6480", fontSize: 12, padding: "6px 4px", lineHeight: 1.5 },
  userRow: {
    display: "flex",
    alignItems: "center",
    gap: 9,
    width: "100%",
    background: "transparent",
    border: "none",
    color: TEXT,
    borderRadius: 9,
    padding: "8px 10px",
    fontSize: 13,
    cursor: "pointer",
    marginBottom: 2,
  },
  userRowActive: { background: "#1E2436" },
  userDot: { width: 7, height: 7, borderRadius: 999, background: TEAL },
  sideFooter: { marginTop: 10, paddingTop: 12, borderTop: "1px solid #232A3D" },
  langBtnGhost: {
    background: "transparent",
    border: "1px solid #2A3145",
    color: SUBTEXT,
    borderRadius: 8,
    padding: "6px 10px",
    fontSize: 11.5,
    display: "flex",
    alignItems: "center",
    cursor: "pointer",
    marginBottom: 10,
  },
  privacyNote: { color: "#525A70", fontSize: 10, lineHeight: 1.5 },
  chatPanel: { flex: 1, display: "flex", flexDirection: "column", minWidth: 0 },
  chatHeader: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    padding: "16px 24px",
    borderBottom: "1px solid #1F2536",
  },
  chatTitle: { fontSize: 15.5, fontWeight: 700 },
  chatSub: { fontSize: 11.5, color: SUBTEXT, marginTop: 2 },
  backBtn: {
    background: "#1E2436",
    border: "1px solid #2A3145",
    color: TEXT,
    borderRadius: 8,
    padding: "7px 12px",
    fontSize: 12,
    cursor: "pointer",
  },
  messages: { flex: 1, overflowY: "auto", padding: "20px 24px" },
  bubbleFrom: { fontSize: 11, color: SUBTEXT, marginBottom: 3, marginLeft: 4 },
  bubble: {
    maxWidth: 380,
    padding: "10px 13px",
    borderRadius: 14,
    fontSize: 14,
    lineHeight: 1.45,
    wordBreak: "break-word",
  },
  bubbleMine: { background: AMBER, color: "#221604", borderBottomRightRadius: 4 },
  bubbleTheirs: { background: PANEL2, color: TEXT, borderBottomLeftRadius: 4 },
  bubbleTime: { fontSize: 10, color: "#525A70", marginTop: 3, marginRight: 2, marginLeft: 2 },
  imageMsg: { maxWidth: 260, maxHeight: 260, borderRadius: 8, display: "block" },
  docLink: {
    display: "flex",
    alignItems: "center",
    color: "inherit",
    textDecoration: "none",
    fontSize: 13,
    fontWeight: 600,
  },
  composer: {
    display: "flex",
    alignItems: "center",
    gap: 8,
    padding: "14px 20px",
    borderTop: "1px solid #1F2536",
    background: "#12151F",
  },
  iconBtn: {
    background: "transparent",
    border: "none",
    color: SUBTEXT,
    cursor: "pointer",
    padding: 6,
    display: "flex",
  },
  textInput: {
    flex: 1,
    background: "#1B2130",
    border: "1px solid #262D42",
    borderRadius: 999,
    padding: "10px 16px",
    color: TEXT,
    fontSize: 14,
    outline: "none",
  },
  sendBtn: {
    background: AMBER,
    border: "none",
    borderRadius: 999,
    width: 38,
    height: 38,
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    color: "#221604",
    cursor: "pointer",
  },
  sendBtnRec: { background: "#E15252", color: "#fff" },
  emojiPanel: {
    display: "grid",
    gridTemplateColumns: "repeat(10, 1fr)",
    gap: 4,
    padding: "10px 20px",
    borderTop: "1px solid #1F2536",
    background: "#12151F",
  },
  emojiBtn: {
    background: "transparent",
    border: "none",
    fontSize: 19,
    cursor: "pointer",
    padding: 4,
  },
  toast: {
    position: "absolute",
    bottom: 90,
    left: "50%",
    transform: "translateX(-50%)",
    background: "#2A1616",
    border: "1px solid #5A2A2A",
    color: "#F2B8B8",
    padding: "8px 16px",
    borderRadius: 10,
    fontSize: 12.5,
  },
  recordingBar: {
    display: "flex",
    alignItems: "center",
    gap: 8,
    padding: "8px 24px",
    background: "#241414",
    color: "#F0A5A5",
    fontSize: 12.5,
  },
  recPulse: {
    width: 8,
    height: 8,
    borderRadius: 999,
    background: "#E15252",
    animation: "pulse 1s infinite",
  },
};
