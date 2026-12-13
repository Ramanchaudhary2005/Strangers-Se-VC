"use client";
import { FormEvent, useEffect, useRef, useState } from "react";
import {
  Video,
  Mic,
  MessageCircle,
  ShieldCheck,
  ChevronDown,
  Globe,
  ArrowRight,
  PhoneOff,
  SkipForward,
  Flag,
  Ban,
  Send,
  CameraOff,
  MicOff,
  Eye,
  Heart,
  Users,
  Lock,
  Menu,
  X,
  Check,
  Headphones,
  Sparkles,
  Mail,
  Calendar,
} from "lucide-react";

type Mode = "video" | "voice" | "text";
type Phase = "home" | "waiting" | "matched" | "ended";
type Auth = { id: string; token: string };
type Message = { who: "you" | "stranger"; text: string };

const langs = [
  "Any",
  "English",
  "Hindi",
  "Tamil",
  "Telugu",
  "Bengali",
  "Marathi",
  "Gujarati",
  "Punjabi",
];
const reasons = [
  "Nudity or sexual content",
  "Harassment or threats",
  "Suspected minor",
  "Spam or scam",
  "Other",
];
const format = {
  video: { title: "Video", note: "Face to face", icon: Video },
  voice: { title: "Voice", note: "Just talk", icon: Mic },
  text: { title: "Text", note: "Type it out", icon: MessageCircle },
};

function checkIsAdult(dobValue: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dobValue)) return false;
  const [y, m, d] = dobValue.split("-").map(Number);
  if (y < 1900) return false;
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (
    dt.getUTCFullYear() !== y ||
    dt.getUTCMonth() !== m - 1 ||
    dt.getUTCDate() !== d
  ) {
    return false;
  }
  const today = new Date();
  let age = today.getUTCFullYear() - y;
  const monthDiff = today.getUTCMonth() + 1 - m;
  if (monthDiff < 0 || (monthDiff === 0 && today.getUTCDate() < d)) {
    age--;
  }
  return age >= 18 && age <= 120;
}

export default function Home() {
  const [mode, setMode] = useState<Mode>("video"),
    [lang, setLang] = useState("Any"),
    [dob, setDob] = useState(""),
    [dobError, setDobError] = useState(""),
    [adult, setAdult] = useState(false),
    [phase, setPhase] = useState<Phase>("home");
  const [status, setStatus] = useState(""),
    [busy, setBusy] = useState(false),
    [messages, setMessages] = useState<Message[]>([]),
    [draft, setDraft] = useState("");
  const [connected, setConnected] = useState(false),
    [accepted, setAccepted] = useState(false),
    [peerAccepted, setPeerAccepted] = useState(false),
    [reveal, setReveal] = useState(false),
    [cam, setCam] = useState(true),
    [mic, setMic] = useState(true),
    [report, setReport] = useState(false),
    [reason, setReason] = useState(reasons[0]),
    [notice, setNotice] = useState(""),
    [menu, setMenu] = useState(false);

  const auth = useRef<Auth | null>(null),
    room = useRef(""),
    initiator = useRef(false),
    cursor = useRef(0),
    current = useRef<Phase>("home"),
    modeRef = useRef<Mode>("video"),
    pc = useRef<RTCPeerConnection | null>(null),
    media = useRef<MediaStream | null>(null),
    remote = useRef<MediaStream | null>(null),
    localRef = useRef<HTMLVideoElement>(null),
    remoteRef = useRef<HTMLVideoElement>(null),
    remoteAudio = useRef<HTMLAudioElement>(null),
    pending = useRef<RTCIceCandidateInit[]>([]),
    myConsent = useRef(false),
    otherConsent = useRef(false),
    started = useRef(false),
    timer = useRef<ReturnType<typeof setTimeout> | null>(null),
    epoch = useRef(0),
    list = useRef<HTMLDivElement>(null),
    errors = useRef(0);

  useEffect(() => {
    try {
      const savedDob = sessionStorage.getItem("ssvc_dob") || "";
      if (savedDob && checkIsAdult(savedDob)) {
        setDob(savedDob);
        setAdult(true);
      }
    } catch {}
  }, []);

  function verifyDob(e: FormEvent) {
    e.preventDefault();
    if (!dob) {
      setDobError("Please enter your date of birth.");
      return;
    }
    if (!checkIsAdult(dob)) {
      setDobError("Sorry, you must be 18 or older to use Strangers Se VC.");
      setAdult(false);
      return;
    }
    setDobError("");
    setNotice("");
    setAdult(true);
    try {
      sessionStorage.setItem("ssvc_dob", dob);
    } catch {}
  }

  function move(p: Phase) {
    current.current = p;
    setPhase(p);
  }

  async function api(
    action: string,
    data: Record<string, unknown> = {},
    creds = auth.current
  ) {
    const response = await fetch("/api/session", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, ...creds, ...data }),
      cache: "no-store",
    });
    const result = (await response.json()) as any;
    if (!response.ok) {
      const err = new Error(result.error || "Connection unavailable") as Error & {
        status?: number;
      };
      err.status = response.status;
      throw err;
    }
    return result;
  }

  function clearMedia() {
    pc.current?.close();
    pc.current = null;
    media.current?.getTracks().forEach((t) => t.stop());
    media.current = null;
    remote.current = null;
    pending.current = [];
    started.current = false;
    myConsent.current = false;
    otherConsent.current = false;
    setAccepted(false);
    setPeerAccepted(false);
    setConnected(false);
    setReveal(false);
    setCam(true);
    setMic(true);
    if (localRef.current) localRef.current.srcObject = null;
    if (remoteRef.current) remoteRef.current.srcObject = null;
    if (remoteAudio.current) remoteAudio.current.srcObject = null;
  }

  async function signal(kind: string, payload: unknown) {
    if (!room.current) return;
    await api("signal", { room: room.current, kind, payload });
  }

  async function makePeer() {
    if (pc.current) return pc.current;
    if (!media.current) throw Error("Please enable your device first.");
    const connection = new RTCPeerConnection({
      iceServers: [{ urls: "stun:stun.l.google.com:19302" }],
    });
    pc.current = connection;
    for (const track of media.current.getTracks())
      connection.addTrack(track, media.current);
    connection.onicecandidate = (e) => {
      if (e.candidate && pc.current === connection)
        signal("ice", e.candidate.toJSON()).catch(() => {});
    };
    connection.ontrack = (e) => {
      if (pc.current !== connection) return;
      remote.current = e.streams[0] || new MediaStream([e.track]);
      if (remoteRef.current) {
        remoteRef.current.srcObject = remote.current;
        remoteRef.current.play().catch(() => {});
      }
      if (remoteAudio.current) remoteAudio.current.srcObject = remote.current;
    };
    connection.onconnectionstatechange = () => {
      if (pc.current !== connection) return;
      setConnected(connection.connectionState === "connected");
      if (connection.connectionState === "failed")
        setStatus(
          "Direct call could not connect on this network. Try text or another network."
        );
    };
    return connection;
  }

  async function maybeStart() {
    if (
      !myConsent.current ||
      !otherConsent.current ||
      !initiator.current ||
      started.current ||
      modeRef.current === "text"
    )
      return;
    started.current = true;
    const c = await makePeer();
    const offer = await c.createOffer();
    await c.setLocalDescription(offer);
    await signal("offer", offer);
  }

  async function applySignal(kind: string, p: any) {
    if (kind === "text") {
      setMessages((m) => [...m, { who: "stranger", text: p }]);
      return;
    }
    if (kind === "consent") {
      otherConsent.current = !!p;
      setPeerAccepted(!!p);
      if (!p) {
        clearMedia();
        setStatus("The stranger paused their camera or microphone.");
        return;
      }
      await maybeStart();
      return;
    }
    if (
      modeRef.current === "text" ||
      !myConsent.current ||
      !otherConsent.current
    )
      return;
    if (kind === "offer") {
      const c = await makePeer();
      await c.setRemoteDescription(p);
      for (const item of pending.current.splice(0))
        await c.addIceCandidate(item).catch(() => {});
      const answer = await c.createAnswer();
      await c.setLocalDescription(answer);
      await signal("answer", answer);
    }
    if (kind === "answer" && pc.current) {
      await pc.current.setRemoteDescription(p);
      for (const item of pending.current.splice(0))
        await pc.current.addIceCandidate(item).catch(() => {});
    }
    if (kind === "ice") {
      if (pc.current?.remoteDescription)
        await pc.current.addIceCandidate(p).catch(() => {});
      else pending.current.push(p);
    }
  }

  async function poll(g: number) {
    if (g !== epoch.current || !auth.current) return;
    try {
      const result = await api("poll", { after: cursor.current });
      if (g !== epoch.current) return;
      errors.current = 0;
      if (result.state === "ended") {
        clearMedia();
        room.current = "";
        move("ended");
        setStatus(
          "Your conversation ended. Find someone new whenever you're ready."
        );
        return;
      }
      if (result.state === "paired") {
        if (room.current !== result.room) {
          clearMedia();
          room.current = result.room;
          initiator.current = result.initiator;
          cursor.current = 0;
          setMessages([]);
          move("matched");
          setStatus("You found a stranger. Say hi!");
        }
        for (const item of result.signals || []) {
          cursor.current = Math.max(cursor.current, item.id);
          try {
            await applySignal(item.kind, JSON.parse(item.payload));
          } catch {
            setStatus("A call signal failed. You can still use text chat.");
          }
        }
      }
    } catch (e) {
      errors.current++;
      setStatus(String((e as Error).message));
      if ([401, 403].includes((e as any).status) || errors.current >= 4) {
        clearMedia();
        move("ended");
        auth.current = null;
        if ((e as any).status === 403) setAdult(false);
        return;
      }
    }
    if (g === epoch.current) timer.current = setTimeout(() => poll(g), 1500);
  }

  async function begin() {
    if (!adult || !checkIsAdult(dob)) {
      setAdult(false);
      setNotice("Please verify your date of birth (18+) before joining.");
      return;
    }
    if (busy) return;
    setBusy(true);
    setNotice("");
    setMessages([]);
    clearMedia();
    modeRef.current = mode;
    try {
      if (auth.current) await api("end").catch(() => {});
      auth.current = await api("join", { dob, adult: true, mode, lang });
      room.current = "";
      cursor.current = 0;
      move("waiting");
      setStatus("Looking for someone online…");
      epoch.current++;
      void poll(epoch.current);
    } catch (e) {
      setNotice((e as Error).message);
      if ((e as any).status === 403) setAdult(false);
      move("home");
    } finally {
      setBusy(false);
    }
  }

  async function acceptMedia() {
    if (accepted || busy) return;
    setBusy(true);
    setNotice("");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: modeRef.current === "video" ? { facingMode: "user" } : false,
        audio: true,
      });
      if (current.current !== "matched") {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      media.current = stream;
      if (localRef.current) localRef.current.srcObject = stream;
      myConsent.current = true;
      setAccepted(true);
      await signal("consent", true);
      await maybeStart();
    } catch (e) {
      setNotice(
        "Camera or microphone unavailable. Check your browser permissions, or stay in text chat."
      );
      clearMedia();
    } finally {
      setBusy(false);
    }
  }

  async function leave(
    action: "next" | "end" | "block" | "report",
    category?: string
  ) {
    if (busy) return;
    setBusy(true);
    epoch.current++;
    if (timer.current) clearTimeout(timer.current);
    clearMedia();
    setReport(false);
    try {
      await api(action, { category });
      room.current = "";
      cursor.current = 0;
      setMessages([]);
      if (action === "next") {
        move("waiting");
        setStatus("Finding your next conversation…");
        void poll(epoch.current);
      } else {
        auth.current = null;
        move(action === "end" ? "home" : "ended");
        setStatus(
          action === "report"
            ? "Report submitted. The conversation is closed."
            : action === "block"
              ? "This participant has been blocked."
              : ""
        );
      }
    } catch (e) {
      auth.current = null;
      move("ended");
      setStatus("Disconnected locally. " + (e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function send() {
    const value = draft.trim();
    if (!value || phase !== "matched") return;
    setDraft("");
    try {
      await signal("text", value);
      setMessages((m) => [...m, { who: "you", text: value }]);
    } catch (e) {
      setDraft(value);
      setNotice((e as Error).message);
    }
  }

  function toggleTrack(kind: "video" | "audio") {
    const tracks =
      kind === "video"
        ? media.current?.getVideoTracks()
        : media.current?.getAudioTracks();
    if (!tracks?.length) return;
    const active = !tracks[0].enabled;
    tracks.forEach((t) => (t.enabled = active));
    if (kind === "video") setCam(active);
    else setMic(active);
  }

  useEffect(() => {
    if (list.current) list.current.scrollTop = list.current.scrollHeight;
  }, [messages]);

  useEffect(() => {
    if (localRef.current && media.current)
      localRef.current.srcObject = media.current;
    if (remoteRef.current && remote.current)
      remoteRef.current.srcObject = remote.current;
  }, [phase, accepted, reveal]);

  useEffect(() => {
    const end = () => {
      epoch.current++;
      if (timer.current) clearTimeout(timer.current);
      media.current?.getTracks().forEach((t) => t.stop());
      pc.current?.close();
      if (auth.current)
        fetch("/api/session", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "end", ...auth.current }),
          keepalive: true,
        }).catch(() => {});
    };
    window.addEventListener("pagehide", end);
    return () => {
      window.removeEventListener("pagehide", end);
      end();
    };
  }, []);

  useEffect(() => {
    setMenu(false);
    window.scrollTo({ top: 0, behavior: "instant" });
  }, [phase]);

  const showRoom = phase !== "home",
    ModeIcon = format[mode].icon;
  const maxDate = new Date().toISOString().split("T")[0];

  return (
    <div className="site">
      <header className="header">
        <div className="shell nav">
          <a href="#top" className="brand">
            <span className="logo">
              <Video size={23} />
              <i />
            </span>
            <span>
              strangers<span className="brandAccent"> se VC</span>
              <small>GOOD CONVERSATIONS START HERE</small>
            </span>
          </a>
          <button
            className="mobileMenu"
            onClick={() => setMenu(!menu)}
            aria-label="Menu"
          >
            {menu ? <X /> : <Menu />}
          </button>
          <nav className={menu ? "navlinks show" : "navlinks"}>
            <a href="#how" onClick={() => setMenu(false)}>
              How it works
            </a>
            <a href="#safety" onClick={() => setMenu(false)}>
              Safety
            </a>
            <a href="#faq" onClick={() => setMenu(false)}>
              FAQ
            </a>
            <a href="#contact" onClick={() => setMenu(false)}>
              Contact Us
            </a>
          </nav>
          <span className="beta">
            <span /> 18+ Live Chat
          </span>
        </div>
      </header>

      <main id="top">
        {!showRoom ? (
          <section className="shell hero">
            <div className="heroCopy">
              <div className="eyebrow">
                <Sparkles size={15} /> SAY HELLO TO SOMETHING NEW
              </div>
              <h1>
                New faces.
                <br />
                Real stories.
                <br />
                <span>Good vibes.</span>
              </h1>
              <p>
                Meet someone new online. A quick video call, a casual voice chat,
                or just a friendly message. Enter your date of birth to confirm
                you&apos;re 18+ and start talking right away.
              </p>
              <div className="heroBadges">
                <span>
                  <ShieldCheck size={18} /> 18+ only
                </span>
                <span>
                  <Lock size={18} /> No public profiles
                </span>
                <span>
                  <Heart size={18} /> Respect first
                </span>
              </div>
              <aside className="heroFoot">
                <span className="miniFaces">
                  <span>A</span>
                  <span>R</span>
                  <span>S</span>
                </span>
                <span>
                  Everyone starts as a stranger.
                  <br />
                  <strong>Maybe not for long.</strong>
                </span>
              </aside>
            </div>

            <div className="startCard">
              {!adult ? (
                <form onSubmit={verifyDob}>
                  <div className="cardHeading">
                    <div className="cardIcon">
                      <Calendar />
                    </div>
                    <div>
                      <h2>Confirm your age</h2>
                      <p>Enter your date of birth (18+ only) to start chatting.</p>
                    </div>
                  </div>
                  <label className="label" htmlFor="dob">
                    Date of birth
                  </label>
                  <input
                    id="dob"
                    type="date"
                    value={dob}
                    max={maxDate}
                    min="1900-01-01"
                    required
                    onChange={(e) => {
                      setDob(e.target.value);
                      if (dobError) setDobError("");
                    }}
                    style={{
                      width: "100%",
                      padding: "12px 14px",
                      borderRadius: "12px",
                      border: "1px solid rgba(148, 163, 184, 0.45)",
                      background: "transparent",
                      color: "inherit",
                      fontSize: "1rem",
                      marginBottom: "14px",
                    }}
                  />
                  {dobError && (
                    <p className="notice" role="alert">
                      {dobError}
                    </p>
                  )}
                  <button className="primary start" type="submit">
                    <ShieldCheck size={20} /> Continue to chat{" "}
                    <ArrowRight size={20} />
                  </button>
                  <p className="cardNote">
                    <Lock size={13} /> No sign-up or approval required · 18+ only
                  </p>
                </form>
              ) : (
                <>
                  <div className="cardHeading">
                    <div className="cardIcon">
                      <Video />
                    </div>
                    <div>
                      <h2>Start a conversation</h2>
                      <p>Pick the way you want to connect.</p>
                    </div>
                  </div>
                  <div className="modeGrid">
                    {(Object.keys(format) as Mode[]).map((k) => {
                      const Icon = format[k].icon;
                      return (
                        <button
                          key={k}
                          className={"mode " + (mode === k ? "selected" : "")}
                          onClick={() => setMode(k)}
                        >
                          <Icon size={25} />
                          <strong>{format[k].title}</strong>
                          <small>{format[k].note}</small>
                          {mode === k && (
                            <span className="modeCheck">
                              <Check size={12} />
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                  <label className="label" htmlFor="lang">
                    Preferred language
                  </label>
                  <div className="selectWrap">
                    <Globe size={18} />
                    <select
                      id="lang"
                      value={lang}
                      onChange={(e) => setLang(e.target.value)}
                    >
                      {langs.map((l) => (
                        <option key={l}>{l}</option>
                      ))}
                    </select>
                    <ChevronDown size={16} />
                  </div>
                  <p className="consent">
                    <ShieldCheck size={18} /> 18+ confirmed ·{" "}
                    <a href="/community-guidelines">Read safety rules.</a>
                  </p>
                  {notice && (
                    <p className="notice" role="alert">
                      {notice}
                    </p>
                  )}
                  <button
                    className="primary start"
                    onClick={begin}
                    disabled={busy}
                  >
                    <ModeIcon size={21} />
                    {busy
                      ? "Connecting…"
                      : "Start " + format[mode].title.toLowerCase() + " chat"}
                    <ArrowRight size={20} />
                  </button>
                  <p className="cardNote">
                    <Lock size={13} /> 18+ adults only · Real strangers online
                  </p>
                </>
              )}
            </div>
          </section>
        ) : (
          <section className="shell roomSection">
            <div className="roomHeading">
              <div>
                <div className="eyebrow">
                  <ModeIcon size={17} />{" "}
                  {format[modeRef.current].title.toUpperCase()} CHAT · {lang}{" "}
                  LANGUAGE
                </div>
                <h1>
                  {phase === "waiting"
                    ? "Finding a stranger"
                    : phase === "matched"
                      ? "You're connected"
                      : "Conversation ended"}
                </h1>
                <p aria-live="polite">{status}</p>
              </div>
              <button
                className="ghost"
                onClick={() => (phase === "ended" ? move("home") : leave("end"))}
              >
                <PhoneOff size={17} />{" "}
                {phase === "ended" ? "Back home" : "End chat"}
              </button>
            </div>

            {phase === "waiting" && (
              <div className="waiting">
                <div className="radar">
                  <div>
                    <Users size={39} />
                  </div>
                </div>
                <h2>Someone new is just a hello away.</h2>
                <p>
                  Waiting for another online user who shares your mode and
                  language. No fake matches.
                </p>
                <button className="ghost" onClick={() => leave("end")}>
                  Cancel search
                </button>
              </div>
            )}

            {phase === "ended" && (
              <div className="waiting">
                <div className="cardIcon endIcon">
                  <Heart size={28} />
                </div>
                <h2>It&apos;s okay to move on.</h2>
                <p>
                  {status || "Start another conversation when you're ready."}
                </p>
                <button className="primary" onClick={begin} disabled={busy}>
                  Find someone new <ArrowRight size={18} />
                </button>
              </div>
            )}

            {phase === "matched" && (
              <div className="callGrid">
                <div className="mediaPane">
                  {modeRef.current === "video" ? (
                    <div className="videos">
                      <div className="videoBox stranger">
                        <video
                          ref={remoteRef}
                          autoPlay
                          playsInline
                          className={reveal ? "" : "blurred"}
                          muted={!reveal}
                        />
                        <div className="videoLabel">
                          <span /> Stranger {connected ? "· connected" : ""}
                        </div>
                        {(!connected || !reveal) && (
                          <div className="videoOverlay">
                            <div className="avatar">
                              <Users size={30} />
                            </div>
                            <h3>
                              {connected ? "Video is hidden" : "Stranger's camera"}
                            </h3>
                            <p>
                              {connected
                                ? "Reveal only if you're comfortable."
                                : "Both people must enable media."}
                            </p>
                            {connected && (
                              <button
                                className="darkBtn"
                                onClick={() => setReveal(true)}
                              >
                                <Eye size={17} /> Reveal video
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                      <div className="videoBox local">
                        <video ref={localRef} muted autoPlay playsInline />
                        <div className="videoLabel">You</div>
                        {!accepted && (
                          <div className="videoOverlay">
                            <CameraOff size={30} />
                            <p>Camera off</p>
                          </div>
                        )}
                      </div>
                    </div>
                  ) : modeRef.current === "voice" ? (
                    <div className="voiceBox">
                      <Headphones size={54} />
                      <h2>{connected ? "Audio connected" : "Voice connection"}</h2>
                      <p>Microphone is off until you enable it.</p>
                      <audio ref={remoteAudio} autoPlay />
                    </div>
                  ) : (
                    <div className="voiceBox textBox">
                      <MessageCircle size={52} />
                      <h2>Just say hi.</h2>
                      <p>No camera or microphone required for text chat.</p>
                    </div>
                  )}

                  {modeRef.current !== "text" && !accepted && (
                    <div className="permission">
                      <p>
                        Media is only sent after both participants opt in. Direct
                        calls may expose your IP address to your peer.
                      </p>
                      <button
                        className="primary"
                        onClick={acceptMedia}
                        disabled={busy}
                      >
                        {busy
                          ? "Requesting permissions…"
                          : "Enable " +
                            (modeRef.current === "video"
                              ? "camera & mic"
                              : "microphone")}
                      </button>
                    </div>
                  )}

                  {accepted && !connected && (
                    <p className="inlineStatus">
                      {peerAccepted
                        ? "Connecting your call…"
                        : "Waiting for the other participant to accept media."}
                    </p>
                  )}

                  <div className="controls">
                    {accepted && (
                      <>
                        <button
                          className="control"
                          onClick={() => toggleTrack("audio")}
                          aria-label="Toggle microphone"
                        >
                          {mic ? <Mic /> : <MicOff />}
                          <small>{mic ? "Mute" : "Unmute"}</small>
                        </button>
                        {modeRef.current === "video" && (
                          <button
                            className="control"
                            onClick={() => toggleTrack("video")}
                            aria-label="Toggle camera"
                          >
                            {cam ? <Video /> : <CameraOff />}
                            <small>{cam ? "Camera off" : "Camera on"}</small>
                          </button>
                        )}
                        {modeRef.current === "video" && connected && (
                          <button
                            className="control"
                            onClick={() => setReveal(!reveal)}
                          >
                            <Eye />
                            <small>{reveal ? "Hide" : "Reveal"}</small>
                          </button>
                        )}
                      </>
                    )}
                    <button
                      className="control next"
                      onClick={() => leave("next")}
                      disabled={busy}
                    >
                      <SkipForward />
                      <small>Next</small>
                    </button>
                    <button
                      className="control danger"
                      onClick={() => leave("end")}
                      disabled={busy}
                    >
                      <PhoneOff />
                      <small>End</small>
                    </button>
                  </div>
                </div>

                <div className="chatPane">
                  <div className="chatHead">
                    <div>
                      <h3>Conversation</h3>
                      <small>Keep it friendly and respectful.</small>
                    </div>
                    <button
                      className="iconBtn"
                      title="Report"
                      aria-label="Report stranger"
                      onClick={() => setReport(true)}
                    >
                      <Flag size={19} />
                    </button>
                    <button
                      className="iconBtn"
                      title="Block"
                      aria-label="Block stranger"
                      onClick={() => leave("block")}
                      disabled={busy}
                    >
                      <Ban size={19} />
                    </button>
                  </div>
                  <div className="messages" ref={list}>
                    <p className="systemMessage">
                      <ShieldCheck size={15} /> You&apos;re chatting with a real
                      stranger online.
                    </p>
                    {messages.map((m, i) => (
                      <div key={i} className={"bubble " + m.who}>
                        {m.text}
                      </div>
                    ))}
                  </div>
                  <form
                    className="composer"
                    onSubmit={(e) => {
                      e.preventDefault();
                      void send();
                    }}
                  >
                    <input
                      value={draft}
                      onChange={(e) => setDraft(e.target.value)}
                      placeholder="Type a message…"
                      maxLength={500}
                      aria-label="Message"
                    />
                    <button
                      className="send"
                      type="submit"
                      disabled={!draft.trim()}
                      aria-label="Send message"
                    >
                      <Send size={20} />
                    </button>
                  </form>
                  {notice && (
                    <p className="notice" role="alert">
                      {notice}
                    </p>
                  )}
                </div>
              </div>
            )}

            {report && (
              <div className="modalBackdrop">
                <div
                  className="modal"
                  role="dialog"
                  aria-modal="true"
                  aria-label="Report stranger"
                >
                  <button
                    className="close"
                    aria-label="Close"
                    onClick={() => setReport(false)}
                  >
                    <X />
                  </button>
                  <h2>Report this participant</h2>
                  <p>
                    Reporting ends the conversation and saves the category and up
                    to ten recent text messages for owner review. No camera
                    footage or audio is saved.
                  </p>
                  {reasons.map((r) => (
                    <label key={r} className="reportReason">
                      <input
                        type="radio"
                        name="reason"
                        checked={reason === r}
                        onChange={() => setReason(r)}
                      />
                      {r}
                    </label>
                  ))}
                  <button
                    className="primary"
                    onClick={() => leave("report", reason)}
                    disabled={busy}
                  >
                    Submit report &amp; leave
                  </button>
                </div>
              </div>
            )}
          </section>
        )}

        <section id="how" className="shell section">
          <div className="sectionTitle">
            <div className="eyebrow">IT&apos;S THAT SIMPLE</div>
            <h2>From hello to a good chat.</h2>
            <p>Three small steps. No profile or photo upload needed.</p>
          </div>
          <div className="steps">
            {[
              [
                Video,
                "Choose your mode",
                "Video, voice, or text. Connect the way you prefer.",
              ],
              [
                Users,
                "Meet someone",
                "Join the queue and match with another online user.",
              ],
              [
                Heart,
                "Enjoy the conversation",
                "Be kind, share stories, or skip whenever you like.",
              ],
            ].map(([Icon, title, desc], i) => {
              const I = Icon as typeof Video;
              return (
                <article className="step" key={i}>
                  <div className="stepIcon">
                    <I />
                  </div>
                  <h3>{title as string}</h3>
                  <p>{desc as string}</p>
                </article>
              );
            })}
          </div>
        </section>

        <section id="safety" className="shell safety">
          <div>
            <div className="eyebrow">
              <ShieldCheck size={17} /> BUILT WITH BOUNDARIES
            </div>
            <h2>
              Good vibes.
              <br />
              Clear boundaries.
            </h2>
            <p>
              Everyone deserves to feel comfortable. Never share private
              information, and never continue a conversation you don&apos;t want.
            </p>
            <span className="safetyBadge">
              18+ live chat · Self-declared date of birth
            </span>
          </div>
          <div className="safetyList">
            {[
              [
                "Adults only",
                "Users must enter a date of birth confirming they are 18+.",
              ],
              [
                "Media by consent",
                "Media is only sent after both people opt in.",
              ],
              [
                "Report or block",
                "End a conversation instantly and submit a report for review.",
              ],
              [
                "Privacy aware",
                "Do not share your address, phone, financial details or private images. Direct peer connections can disclose network information.",
              ],
            ].map(([a, b]) => (
              <article key={a}>
                <span>
                  <Check size={20} />
                </span>
                <div>
                  <h3>{a}</h3>
                  <p>{b}</p>
                </div>
              </article>
            ))}
          </div>
        </section>

        <section id="faq" className="shell faq section">
          <div className="sectionTitle">
            <div className="eyebrow">THE LITTLE DETAILS</div>
            <h2>Frequently asked questions</h2>
          </div>
          {[
            [
              "Is this available to the public?",
              "Yes. Anyone aged 18 or older can enter their date of birth and start chatting with other online users immediately—no sign-up or approval needed.",
            ],
            [
              "Do I need a camera?",
              "No. Choose text mode or voice if you prefer.",
            ],
            [
              "Are conversations recorded?",
              "We do not record video or audio. Short-lived signaling and text messages are processed to deliver the chat. Reports are retained separately; participants may independently record conversations, so never share sensitive information.",
            ],
            [
              "Can I go to the next stranger?",
              "Yes. Next closes the current session and looks for another match. Block prevents the same session from being matched with you again.",
            ],
            [
              "Why might a video call not connect?",
              "Direct peer-to-peer calls can fail behind restricted networks. A TURN relay improves reliability across strict NATs and mobile networks.",
            ],
          ].map(([a, b]) => (
            <details key={a}>
              <summary>
                {a}
                <ChevronDown size={19} />
              </summary>
              <p>{b}</p>
            </details>
          ))}
        </section>

        <section id="contact" className="shell contact section">
          <div className="contactPanel">
            <div className="contactIcon">
              <Mail size={27} />
            </div>
            <div>
              <div className="eyebrow">WE&apos;RE HERE TO HELP</div>
              <h2>Contact Us</h2>
              <p>
                Have a question, feedback, or a safety concern? Reach out to the
                site owner directly.
              </p>
              <a className="contactEmail" href="mailto:ramanch7890@gmail.com">
                ramanch7890@gmail.com
              </a>
            </div>
            <a
              className="primary contactButton"
              href="mailto:ramanch7890@gmail.com"
            >
              <Mail size={19} /> Send an email
            </a>
          </div>
        </section>
      </main>

      <footer className="footer">
        <div className="shell">
          <div className="brand">
            <span className="logo">
              <Video size={20} />
            </span>
            <span>
              strangers<span className="brandAccent"> se VC</span>
            </span>
          </div>
          <p>Made for conversations, not assumptions. 18+ only.</p>
          <div className="footerLinks">
            <a href="/about">About Us</a>
            <a href="/privacy-policy">Privacy Policy</a>
            <a href="/terms">Terms &amp; Conditions</a>
            <a href="/community-guidelines">Community Guidelines</a>
            <a href="/disclaimer">Disclaimer</a>
            <a href="#contact">Contact Us</a>
          </div>
        </div>
      </footer>
    </div>
  );
}
