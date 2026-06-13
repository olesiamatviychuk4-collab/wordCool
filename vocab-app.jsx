import { useState, useEffect, useCallback, useRef, useMemo } from "react";

// ─── Constants ───────────────────────────────────────────────────────────────
const THEMES = { light: "light", dark: "dark" };
const VIEWS = { home: "home", dictionary: "dictionary", study: "study", stats: "stats", settings: "settings" };
const STUDY_MODES = { flashcard: "flashcard", multiChoice: "multiChoice", typeAnswer: "typeAnswer", sprintReview: "sprintReview" };

// SM-2 Spaced Repetition Algorithm
function sm2Next(card, quality) {
  // quality: 0-5 (0-2 = fail, 3-5 = success)
  let { interval = 1, repetitions = 0, easeFactor = 2.5, nextReview } = card;
  if (quality < 3) {
    repetitions = 0;
    interval = 1;
  } else {
    if (repetitions === 0) interval = 1;
    else if (repetitions === 1) interval = 6;
    else interval = Math.round(interval * easeFactor);
    repetitions += 1;
  }
  easeFactor = Math.max(1.3, easeFactor + 0.1 - (5 - quality) * (0.08 + (5 - quality) * 0.02));
  const next = new Date();
  next.setDate(next.getDate() + interval);
  return { interval, repetitions, easeFactor, nextReview: next.toISOString().split("T")[0] };
}

function todayStr() { return new Date().toISOString().split("T")[0]; }

// ─── Storage ─────────────────────────────────────────────────────────────────
const STORAGE_KEY = "vocabapp_v1";
function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return JSON.parse(raw);
  } catch {}
  return null;
}
function saveState(state) {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch {}
}

// ─── Initial State ────────────────────────────────────────────────────────────
function makeInitialState() {
  const demoWords = [
    { id: "w1", word: "Serendipity", translation: "Щасливий випадок", transcription: "/ˌserənˈdɪpɪti/", example: "Finding that café was pure serendipity.", notes: "Noun, often used positively", tags: ["noun", "positive"], favorite: false, interval: 1, repetitions: 0, easeFactor: 2.5, nextReview: todayStr(), correctCount: 0, incorrectCount: 0 },
    { id: "w2", word: "Ephemeral", translation: "Минущий, тимчасовий", transcription: "/ɪˈfem(ə)r(ə)l/", example: "Youth is ephemeral.", notes: "Often used in poetry", tags: ["adjective", "philosophical"], favorite: true, interval: 1, repetitions: 0, easeFactor: 2.5, nextReview: todayStr(), correctCount: 0, incorrectCount: 0 },
    { id: "w3", word: "Melancholy", translation: "Меланхолія, смуток", transcription: "/ˈmelənkɒli/", example: "A deep melancholy settled over her.", notes: "Can be noun or adjective", tags: ["emotion", "noun"], favorite: false, interval: 1, repetitions: 0, easeFactor: 2.5, nextReview: todayStr(), correctCount: 0, incorrectCount: 0 },
    { id: "w4", word: "Resilience", translation: "Стійкість, витривалість", transcription: "/rɪˈzɪlɪəns/", example: "Her resilience helped her overcome obstacles.", notes: "Important life skill", tags: ["noun", "character"], favorite: true, interval: 1, repetitions: 0, easeFactor: 2.5, nextReview: todayStr(), correctCount: 0, incorrectCount: 0 },
    { id: "w5", word: "Eloquent", translation: "Красномовний, виразний", transcription: "/ˈeləkwənt/", example: "He gave an eloquent speech.", notes: "Used to describe speech or writing", tags: ["adjective", "communication"], favorite: false, interval: 3, repetitions: 2, easeFactor: 2.6, nextReview: todayStr(), correctCount: 3, incorrectCount: 1 },
  ];
  return {
    theme: "light",
    dailyGoal: 10,
    dictionaries: [
      { id: "d1", name: "Англійська B2", emoji: "🇬🇧", color: "#6366f1", words: demoWords, createdAt: todayStr() }
    ],
    studySessions: [],
    achievements: [],
    streak: { count: 0, lastDate: null },
    todayStudied: 0,
    settings: { tts: true, showTranscription: true, autoNextCard: false, cardFlipSpeed: "normal" }
  };
}

// ─── Icons ───────────────────────────────────────────────────────────────────
const Icon = ({ name, size = 20, style = {} }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" style={style}>
    {name === "home" && <><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></>}
    {name === "book" && <><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></>}
    {name === "zap" && <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/>}
    {name === "bar-chart" && <><line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/></>}
    {name === "settings" && <><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></>}
    {name === "plus" && <><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></>}
    {name === "search" && <><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></>}
    {name === "star" && <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>}
    {name === "heart" && <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/>}
    {name === "trash" && <><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14H6L5 6"/><path d="M10 11v6M14 11v6"/><path d="M9 6V4h6v2"/></>}
    {name === "edit" && <><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></>}
    {name === "x" && <><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></>}
    {name === "check" && <polyline points="20 6 9 17 4 12"/>}
    {name === "rotate-ccw" && <><polyline points="1 4 1 10 7 10"/><path d="M3.51 15a9 9 0 1 0 .49-5"/></>}
    {name === "volume" && <><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14M15.54 8.46a5 5 0 0 1 0 7.07"/></>}
    {name === "download" && <><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></>}
    {name === "upload" && <><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></>}
    {name === "sun" && <><circle cx="12" cy="12" r="5"/><line x1="12" y1="1" x2="12" y2="3"/><line x1="12" y1="21" x2="12" y2="23"/><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/><line x1="1" y1="12" x2="3" y2="12"/><line x1="21" y1="12" x2="23" y2="12"/><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/></>}
    {name === "moon" && <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/>}
    {name === "tag" && <><path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z"/><line x1="7" y1="7" x2="7.01" y2="7"/></>}
    {name === "award" && <><circle cx="12" cy="8" r="7"/><polyline points="8.21 13.89 7 23 12 20 17 23 15.79 13.88"/></>}
    {name === "target" && <><circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/></>}
    {name === "flame" && <path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5z"/>}
    {name === "arrow-left" && <><line x1="19" y1="12" x2="5" y2="12"/><polyline points="12 19 5 12 12 5"/></>}
    {name === "arrow-right" && <><line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/></>}
    {name === "refresh" && <><polyline points="23 4 23 10 17 10"/><polyline points="1 20 1 14 7 14"/><path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"/></>}
    {name === "layers" && <><polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/><polyline points="2 12 12 17 22 12"/></>}
    {name === "copy" && <><rect x="9" y="9" width="13" height="13" rx="2" ry="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></>}
    {name === "filter" && <polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3"/>}
    {name === "sort" && <><line x1="8" y1="6" x2="21" y2="6"/><line x1="8" y1="12" x2="21" y2="12"/><line x1="8" y1="18" x2="21" y2="18"/><line x1="3" y1="6" x2="3.01" y2="6"/><line x1="3" y1="12" x2="3.01" y2="12"/><line x1="3" y1="18" x2="3.01" y2="18"/></>}
    {name === "chevron-right" && <polyline points="9 18 15 12 9 6"/>}
    {name === "chevron-down" && <polyline points="6 9 12 15 18 9"/>}
    {name === "trophy" && <><path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6"/><path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18"/><path d="M4 22h16"/><path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22"/><path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22"/><path d="M18 2H6v7a6 6 0 0 0 12 0V2z"/></>}
    {name === "calendar" && <><rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></>}
    {name === "trending-up" && <><polyline points="23 6 13.5 15.5 8.5 10.5 1 18"/><polyline points="17 6 23 6 23 12"/></>}
  </svg>
);

// ─── TTS ─────────────────────────────────────────────────────────────────────
function speak(text, lang = "en-US") {
  if (!window.speechSynthesis) return;
  window.speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = lang;
  window.speechSynthesis.speak(u);
}

// ─── Unique ID ────────────────────────────────────────────────────────────────
let idCtr = Date.now();
function uid() { return "id_" + (++idCtr); }

// ─── Main App ─────────────────────────────────────────────────────────────────
export default function App() {
  const [state, setState] = useState(() => loadState() || makeInitialState());
  const [view, setView] = useState(VIEWS.home);
  const [activeDictId, setActiveDictId] = useState(null);
  const [studyConfig, setStudyConfig] = useState(null); // { dictId, mode }
  const [toast, setToast] = useState(null);

  // Persist on change
  useEffect(() => { saveState(state); }, [state]);

  // Toast helper
  const showToast = useCallback((msg, type = "success") => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 2800);
  }, []);

  const update = useCallback((fn) => setState(s => ({ ...s, ...fn(s) })), []);

  const isDark = state.theme === "dark";

  // Active dict
  const activeDictionary = useMemo(() =>
    state.dictionaries.find(d => d.id === activeDictId) || null,
    [state.dictionaries, activeDictId]
  );

  function startStudy(dictId, mode) {
    setStudyConfig({ dictId, mode });
    setView(VIEWS.study);
  }

  function onWordStudied(wordId, correct, dictId) {
    update(s => {
      const dicts = s.dictionaries.map(d => {
        if (d.id !== dictId) return d;
        return {
          ...d,
          words: d.words.map(w => {
            if (w.id !== wordId) return w;
            const quality = correct ? 4 : 1;
            const srData = sm2Next(w, quality);
            return {
              ...w,
              ...srData,
              correctCount: w.correctCount + (correct ? 1 : 0),
              incorrectCount: w.incorrectCount + (correct ? 0 : 1),
            };
          })
        };
      });
      const today = todayStr();
      const streak = s.streak.lastDate === today
        ? s.streak
        : s.streak.lastDate === new Date(Date.now() - 86400000).toISOString().split("T")[0]
          ? { count: s.streak.count + 1, lastDate: today }
          : { count: 1, lastDate: today };
      return { dictionaries: dicts, streak, todayStudied: s.todayStudied + 1 };
    });
  }

  const css = `
    *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; }
    :root {
      --bg: ${isDark ? "#0f0f13" : "#f8f8fc"};
      --bg2: ${isDark ? "#1a1a24" : "#ffffff"};
      --bg3: ${isDark ? "#232333" : "#f0f0f8"};
      --text: ${isDark ? "#e8e8f0" : "#1a1a2e"};
      --text2: ${isDark ? "#9090a8" : "#6b6b8a"};
      --border: ${isDark ? "rgba(255,255,255,0.08)" : "rgba(0,0,0,0.08)"};
      --accent: #6366f1;
      --accent-light: ${isDark ? "rgba(99,102,241,0.2)" : "rgba(99,102,241,0.1)"};
      --success: #10b981;
      --danger: #ef4444;
      --warning: #f59e0b;
      --radius: 12px;
      --radius-sm: 8px;
      --nav-h: 64px;
    }
    .app { min-height: 100vh; background: var(--bg); color: var(--text); display: flex; flex-direction: column; }
    /* Nav */
    .nav { position: sticky; top: 0; z-index: 100; background: var(--bg2); border-bottom: 1px solid var(--border); height: var(--nav-h); display: flex; align-items: center; padding: 0 20px; gap: 8px; }
    .nav-logo { font-weight: 700; font-size: 20px; letter-spacing: -0.5px; color: var(--accent); margin-right: auto; display: flex; align-items: center; gap: 8px; }
    .nav-btn { display: flex; flex-direction: column; align-items: center; gap: 3px; padding: 8px 14px; border-radius: var(--radius-sm); border: none; background: none; color: var(--text2); cursor: pointer; font-size: 11px; font-weight: 500; transition: all 0.15s; min-width: 56px; }
    .nav-btn svg { transition: color 0.15s; }
    .nav-btn:hover { background: var(--bg3); color: var(--text); }
    .nav-btn.active { background: var(--accent-light); color: var(--accent); }
    /* Content */
    .content { flex: 1; max-width: 900px; width: 100%; margin: 0 auto; padding: 24px 20px 40px; }
    /* Cards */
    .card { background: var(--bg2); border-radius: var(--radius); border: 1px solid var(--border); padding: 20px; }
    .card-sm { background: var(--bg2); border-radius: var(--radius); border: 1px solid var(--border); padding: 14px 16px; }
    /* Buttons */
    .btn { display: inline-flex; align-items: center; gap: 8px; padding: 10px 18px; border-radius: var(--radius-sm); border: none; cursor: pointer; font-size: 14px; font-weight: 500; transition: all 0.15s; }
    .btn-primary { background: var(--accent); color: white; }
    .btn-primary:hover { filter: brightness(1.1); }
    .btn-secondary { background: var(--bg3); color: var(--text); border: 1px solid var(--border); }
    .btn-secondary:hover { background: var(--border); }
    .btn-ghost { background: none; color: var(--text2); border: 1px solid var(--border); }
    .btn-ghost:hover { background: var(--bg3); color: var(--text); }
    .btn-danger { background: var(--danger); color: white; }
    .btn-sm { padding: 6px 12px; font-size: 13px; }
    .btn-icon { padding: 8px; border-radius: var(--radius-sm); background: var(--bg3); border: 1px solid var(--border); cursor: pointer; color: var(--text2); display: flex; align-items: center; justify-content: center; transition: all 0.15s; }
    .btn-icon:hover { color: var(--text); background: var(--border); }
    /* Input */
    .input { width: 100%; padding: 10px 14px; border-radius: var(--radius-sm); border: 1px solid var(--border); background: var(--bg3); color: var(--text); font-size: 14px; outline: none; transition: border-color 0.15s; }
    .input:focus { border-color: var(--accent); }
    .input::placeholder { color: var(--text2); }
    textarea.input { resize: vertical; min-height: 70px; }
    /* Grid */
    .grid-2 { display: grid; grid-template-columns: repeat(auto-fill, minmax(280px, 1fr)); gap: 16px; }
    .grid-3 { display: grid; grid-template-columns: repeat(auto-fill, minmax(200px, 1fr)); gap: 12px; }
    .grid-4 { display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; }
    /* Badge */
    .badge { display: inline-flex; align-items: center; gap: 4px; padding: 3px 10px; border-radius: 999px; font-size: 12px; font-weight: 500; }
    .badge-accent { background: var(--accent-light); color: var(--accent); }
    .badge-success { background: rgba(16,185,129,0.12); color: var(--success); }
    .badge-danger { background: rgba(239,68,68,0.12); color: var(--danger); }
    .badge-warning { background: rgba(245,158,11,0.12); color: var(--warning); }
    .badge-gray { background: var(--bg3); color: var(--text2); }
    /* Heading */
    h1 { font-size: 28px; font-weight: 700; letter-spacing: -0.5px; margin-bottom: 4px; }
    h2 { font-size: 20px; font-weight: 600; letter-spacing: -0.3px; }
    h3 { font-size: 16px; font-weight: 600; }
    /* Misc */
    .flex { display: flex; align-items: center; }
    .gap-2 { gap: 8px; }
    .gap-3 { gap: 12px; }
    .gap-4 { gap: 16px; }
    .mt-2 { margin-top: 8px; }
    .mt-3 { margin-top: 12px; }
    .mt-4 { margin-top: 16px; }
    .mt-6 { margin-top: 24px; }
    .mb-4 { margin-bottom: 16px; }
    .ml-auto { margin-left: auto; }
    .text-muted { color: var(--text2); font-size: 14px; }
    .text-sm { font-size: 13px; }
    .text-lg { font-size: 18px; }
    .divider { height: 1px; background: var(--border); margin: 16px 0; }
    /* Stat card */
    .stat-card { background: var(--bg2); border-radius: var(--radius); border: 1px solid var(--border); padding: 16px; }
    .stat-value { font-size: 32px; font-weight: 700; letter-spacing: -1px; color: var(--accent); }
    .stat-label { font-size: 12px; color: var(--text2); margin-top: 2px; font-weight: 500; text-transform: uppercase; letter-spacing: 0.5px; }
    /* Progress bar */
    .progress-bar { height: 6px; background: var(--bg3); border-radius: 999px; overflow: hidden; }
    .progress-fill { height: 100%; background: var(--accent); border-radius: 999px; transition: width 0.4s ease; }
    /* Toast */
    .toast { position: fixed; bottom: 24px; right: 24px; z-index: 999; padding: 12px 20px; border-radius: var(--radius-sm); font-size: 14px; font-weight: 500; display: flex; align-items: center; gap: 8px; animation: slide-in 0.3s ease; }
    .toast-success { background: var(--success); color: white; }
    .toast-error { background: var(--danger); color: white; }
    @keyframes slide-in { from { transform: translateY(20px); opacity: 0; } to { transform: translateY(0); opacity: 1; } }
    /* Flip card */
    .flip-scene { perspective: 1000px; }
    .flip-card { width: 100%; transition: transform 0.5s; transform-style: preserve-3d; position: relative; }
    .flip-card.flipped { transform: rotateY(180deg); }
    .flip-face { backface-visibility: hidden; -webkit-backface-visibility: hidden; }
    .flip-back { transform: rotateY(180deg); position: absolute; top: 0; left: 0; width: 100%; }
    /* Tag */
    .tag { background: var(--bg3); border: 1px solid var(--border); border-radius: 999px; padding: 2px 10px; font-size: 12px; color: var(--text2); cursor: pointer; transition: all 0.15s; }
    .tag:hover, .tag.active { background: var(--accent-light); color: var(--accent); border-color: var(--accent); }
    /* Empty state */
    .empty-state { text-align: center; padding: 60px 20px; color: var(--text2); }
    .empty-icon { font-size: 48px; margin-bottom: 16px; }
    /* Modal */
    .modal-overlay { position: fixed; inset: 0; background: rgba(0,0,0,0.5); z-index: 200; display: flex; align-items: center; justify-content: center; padding: 20px; }
    .modal { background: var(--bg2); border-radius: var(--radius); border: 1px solid var(--border); width: 100%; max-width: 520px; max-height: 90vh; overflow-y: auto; padding: 24px; }
    /* Word list item */
    .word-item { display: flex; align-items: center; gap: 12px; padding: 12px 0; border-bottom: 1px solid var(--border); }
    .word-item:last-child { border-bottom: none; }
    /* Study mode card */
    .study-card { min-height: 280px; display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center; cursor: pointer; user-select: none; }
    /* Choice btn */
    .choice-btn { width: 100%; text-align: left; padding: 14px 16px; border-radius: var(--radius-sm); border: 1.5px solid var(--border); background: var(--bg2); color: var(--text); font-size: 15px; cursor: pointer; transition: all 0.15s; }
    .choice-btn:hover { border-color: var(--accent); background: var(--accent-light); }
    .choice-btn.correct { border-color: var(--success); background: rgba(16,185,129,0.12); color: var(--success); }
    .choice-btn.wrong { border-color: var(--danger); background: rgba(239,68,68,0.12); color: var(--danger); }
    /* Scrollbar */
    ::-webkit-scrollbar { width: 6px; }
    ::-webkit-scrollbar-track { background: transparent; }
    ::-webkit-scrollbar-thumb { background: var(--border); border-radius: 3px; }
    @media (max-width: 640px) {
      .grid-4 { grid-template-columns: repeat(2,1fr); }
      .nav-btn { min-width: 44px; padding: 6px 8px; font-size: 10px; }
      .content { padding: 16px 12px 32px; }
      h1 { font-size: 22px; }
    }
  `;

  return (
    <div className="app" style={{ minHeight: "100vh" }}>
      <style>{css}</style>

      {/* Navigation */}
      <nav className="nav">
        <div className="nav-logo">
          <Icon name="layers" size={22} />
          OlesixWord
        </div>
        {[
          { v: VIEWS.home, icon: "home", label: "Головна" },
          { v: VIEWS.dictionary, icon: "book", label: "Словники" },
          { v: VIEWS.study, icon: "zap", label: "Навчання" },
          { v: VIEWS.stats, icon: "bar-chart", label: "Статистика" },
          { v: VIEWS.settings, icon: "settings", label: "Налаштування" },
        ].map(({ v, icon, label }) => (
          <button
            key={v}
            className={`nav-btn ${view === v ? "active" : ""}`}
            onClick={() => { setView(v); if (v !== VIEWS.study) setStudyConfig(null); }}
          >
            <Icon name={icon} size={20} />
            {label}
          </button>
        ))}
      </nav>

      {/* Main content */}
      <main className="content">
        {view === VIEWS.home && (
          <HomeView state={state} onStartStudy={startStudy} onNavigate={(v, dictId) => { if (dictId) setActiveDictId(dictId); setView(v); }} />
        )}
        {view === VIEWS.dictionary && (
          <DictionaryView
            state={state}
            activeDictId={activeDictId}
            setActiveDictId={setActiveDictId}
            update={update}
            showToast={showToast}
            onStartStudy={startStudy}
          />
        )}
        {view === VIEWS.study && (
          <StudyView
            state={state}
            config={studyConfig}
            setConfig={setStudyConfig}
            onWordStudied={onWordStudied}
            showToast={showToast}
            onNavigate={(v) => setView(v)}
          />
        )}
        {view === VIEWS.stats && <StatsView state={state} />}
        {view === VIEWS.settings && <SettingsView state={state} update={update} showToast={showToast} />}
      </main>

      {/* Toast */}
      {toast && (
        <div className={`toast toast-${toast.type}`}>
          <Icon name={toast.type === "success" ? "check" : "x"} size={16} />
          {toast.msg}
        </div>
      )}
    </div>
  );
}

// ─── Home View ────────────────────────────────────────────────────────────────
function HomeView({ state, onStartStudy, onNavigate }) {
  const today = todayStr();
  const totalWords = state.dictionaries.reduce((s, d) => s + d.words.length, 0);
  const dueToday = state.dictionaries.reduce((s, d) =>
    s + d.words.filter(w => w.nextReview <= today).length, 0
  );
  const goalPercent = Math.min(100, Math.round((state.todayStudied / (state.dailyGoal || 10)) * 100));

  return (
    <div>
      <div className="flex gap-3 mb-4" style={{ flexWrap: "wrap", alignItems: "flex-start" }}>
        <div>
          <h1>Привіт! 👋</h1>
          <p className="text-muted">Ти вивчаєш мову — і це вже круто.</p>
        </div>
        <div className="ml-auto flex gap-2">
          <div className="badge badge-warning flex gap-2" style={{ padding: "8px 14px" }}>
            <Icon name="flame" size={16} />
            {state.streak.count} день поспіль
          </div>
        </div>
      </div>

      {/* Stats row */}
      <div className="grid-4 mt-4 mb-6">
        {[
          { label: "Всього слів", value: totalWords, icon: "book", color: "#6366f1" },
          { label: "До повторення", value: dueToday, icon: "rotate-ccw", color: "#f59e0b" },
          { label: "Словників", value: state.dictionaries.length, icon: "layers", color: "#10b981" },
          { label: "Вивчено сьогодні", value: state.todayStudied, icon: "target", color: "#ec4899" },
        ].map(({ label, value, icon, color }) => (
          <div key={label} className="stat-card">
            <div style={{ color, marginBottom: 8 }}><Icon name={icon} size={22} /></div>
            <div className="stat-value" style={{ color }}>{value}</div>
            <div className="stat-label">{label}</div>
          </div>
        ))}
      </div>

      {/* Daily goal */}
      <div className="card mb-4">
        <div className="flex gap-2 mb-3">
          <Icon name="target" size={18} style={{ color: "var(--accent)" }} />
          <h3>Денна ціль</h3>
          <span className="ml-auto text-sm text-muted">{state.todayStudied} / {state.dailyGoal} слів</span>
        </div>
        <div className="progress-bar">
          <div className="progress-fill" style={{ width: `${goalPercent}%` }} />
        </div>
        {goalPercent >= 100 && (
          <p className="text-sm mt-2" style={{ color: "var(--success)" }}>🎉 Ціль на сьогодні виконано!</p>
        )}
      </div>

      {/* Due for review */}
      {dueToday > 0 && (
        <div className="card mb-4" style={{ borderColor: "rgba(245,158,11,0.4)", background: "rgba(245,158,11,0.05)" }}>
          <div className="flex gap-2 mb-2">
            <Icon name="rotate-ccw" size={18} style={{ color: "var(--warning)" }} />
            <h3>Час повторити!</h3>
          </div>
          <p className="text-muted text-sm mb-3">{dueToday} слів чекають на повторення сьогодні</p>
          <div className="flex gap-2" style={{ flexWrap: "wrap" }}>
            {state.dictionaries.filter(d => d.words.some(w => w.nextReview <= today)).map(d => (
              <button key={d.id} className="btn btn-secondary btn-sm" onClick={() => onStartStudy(d.id, STUDY_MODES.flashcard)}>
                {d.emoji} {d.name}
                <span className="badge badge-warning" style={{ marginLeft: 4 }}>
                  {d.words.filter(w => w.nextReview <= today).length}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Quick start */}
      <h2 className="mb-4">Мої словники</h2>
      {state.dictionaries.length === 0 ? (
        <div className="empty-state">
          <div className="empty-icon">📚</div>
          <h3>Ще немає словників</h3>
          <p className="text-muted mt-2">Створи перший словник і почни вивчати слова</p>
          <button className="btn btn-primary mt-4" onClick={() => onNavigate(VIEWS.dictionary)}>
            <Icon name="plus" size={16} /> Створити словник
          </button>
        </div>
      ) : (
        <div className="grid-2">
          {state.dictionaries.map(d => (
            <DictCard key={d.id} dict={d} onStudy={onStartStudy} onOpen={() => onNavigate(VIEWS.dictionary, d.id)} />
          ))}
        </div>
      )}
    </div>
  );
}

function DictCard({ dict, onStudy, onOpen }) {
  const today = todayStr();
  const due = dict.words.filter(w => w.nextReview <= today).length;
  const learned = dict.words.filter(w => w.repetitions > 0).length;
  const pct = dict.words.length ? Math.round(learned / dict.words.length * 100) : 0;

  return (
    <div className="card" style={{ cursor: "pointer" }} onClick={onOpen}>
      <div className="flex gap-2 mb-3">
        <span style={{ fontSize: 28 }}>{dict.emoji}</span>
        <div>
          <h3>{dict.name}</h3>
          <p className="text-sm text-muted">{dict.words.length} слів</p>
        </div>
        {due > 0 && <span className="ml-auto badge badge-warning">{due} до повтор.</span>}
      </div>
      <div className="progress-bar mb-2">
        <div className="progress-fill" style={{ width: `${pct}%` }} />
      </div>
      <div className="flex gap-2 text-sm text-muted">
        <span>{pct}% вивчено</span>
        <div className="ml-auto flex gap-2">
          <button className="btn btn-primary btn-sm" onClick={e => { e.stopPropagation(); onStudy(dict.id, STUDY_MODES.flashcard); }}>
            <Icon name="zap" size={14} /> Вчити
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── Dictionary View ──────────────────────────────────────────────────────────
function DictionaryView({ state, activeDictId, setActiveDictId, update, showToast, onStartStudy }) {
  const [showCreateDict, setShowCreateDict] = useState(false);
  const [showAddWord, setShowAddWord] = useState(false);
  const [editWord, setEditWord] = useState(null);
  const [search, setSearch] = useState("");
  const [sortBy, setSortBy] = useState("az");
  const [filterTag, setFilterTag] = useState(null);
  const [filterFav, setFilterFav] = useState(false);

  const activeDict = state.dictionaries.find(d => d.id === activeDictId);

  function deleteDict(id) {
    if (!confirm("Видалити словник і всі слова?")) return;
    update(s => ({ dictionaries: s.dictionaries.filter(d => d.id !== id) }));
    setActiveDictId(null);
    showToast("Словник видалено");
  }

  function toggleFav(dictId, wordId) {
    update(s => ({
      dictionaries: s.dictionaries.map(d =>
        d.id !== dictId ? d : {
          ...d,
          words: d.words.map(w => w.id === wordId ? { ...w, favorite: !w.favorite } : w)
        }
      )
    }));
  }

  function deleteWord(dictId, wordId) {
    update(s => ({
      dictionaries: s.dictionaries.map(d =>
        d.id !== dictId ? d : { ...d, words: d.words.filter(w => w.id !== wordId) }
      )
    }));
    showToast("Слово видалено");
  }

  function exportDict(dict, format) {
    let content, filename, mime;
    if (format === "json") {
      content = JSON.stringify(dict.words, null, 2);
      filename = `${dict.name}.json`;
      mime = "application/json";
    } else {
      const rows = [["word", "translation", "transcription", "example", "notes", "tags"].join(",")];
      dict.words.forEach(w => rows.push([w.word, w.translation, w.transcription, w.example, w.notes, (w.tags || []).join("|")].map(v => `"${(v || "").replace(/"/g, '""')}"`).join(",")));
      content = rows.join("\n");
      filename = `${dict.name}.csv`;
      mime = "text/csv";
    }
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([content], { type: mime }));
    a.download = filename;
    a.click();
    showToast("Файл завантажено");
  }

  function importCSV(dictId, text) {
    const lines = text.trim().split("\n");
    const headers = lines[0].split(",").map(h => h.replace(/"/g, "").trim());
    const words = lines.slice(1).map(line => {
      const vals = line.match(/("(?:[^"]|"")*"|[^,]*)/g).map(v => v.replace(/^"|"$/g, "").replace(/""/g, '"').trim());
      const obj = {};
      headers.forEach((h, i) => obj[h] = vals[i] || "");
      return {
        id: uid(), word: obj.word || "", translation: obj.translation || "",
        transcription: obj.transcription || "", example: obj.example || "",
        notes: obj.notes || "", tags: obj.tags ? obj.tags.split("|").filter(Boolean) : [],
        favorite: false, interval: 1, repetitions: 0, easeFactor: 2.5,
        nextReview: todayStr(), correctCount: 0, incorrectCount: 0
      };
    }).filter(w => w.word);
    update(s => ({
      dictionaries: s.dictionaries.map(d =>
        d.id !== dictId ? d : { ...d, words: [...d.words, ...words] }
      )
    }));
    showToast(`Імпортовано ${words.length} слів`);
  }

  // Tags from active dict
  const allTags = useMemo(() => {
    if (!activeDict) return [];
    const set = new Set();
    activeDict.words.forEach(w => (w.tags || []).forEach(t => set.add(t)));
    return [...set];
  }, [activeDict]);

  const filteredWords = useMemo(() => {
    if (!activeDict) return [];
    let words = [...activeDict.words];
    if (search) words = words.filter(w =>
      w.word.toLowerCase().includes(search.toLowerCase()) ||
      w.translation.toLowerCase().includes(search.toLowerCase())
    );
    if (filterFav) words = words.filter(w => w.favorite);
    if (filterTag) words = words.filter(w => (w.tags || []).includes(filterTag));
    if (sortBy === "az") words.sort((a, b) => a.word.localeCompare(b.word));
    else if (sortBy === "za") words.sort((a, b) => b.word.localeCompare(a.word));
    else if (sortBy === "new") words.sort((a, b) => b.id.localeCompare(a.id));
    else if (sortBy === "due") words.sort((a, b) => a.nextReview.localeCompare(b.nextReview));
    return words;
  }, [activeDict, search, filterFav, filterTag, sortBy]);

  if (!activeDict) {
    return (
      <div>
        <div className="flex gap-2 mb-6" style={{ flexWrap: "wrap" }}>
          <div>
            <h1>Словники</h1>
            <p className="text-muted">Всі твої колекції слів</p>
          </div>
          <button className="btn btn-primary ml-auto" onClick={() => setShowCreateDict(true)}>
            <Icon name="plus" size={16} /> Новий словник
          </button>
        </div>

        {state.dictionaries.length === 0 ? (
          <div className="empty-state">
            <div className="empty-icon">📚</div>
            <h3>Ще немає словників</h3>
            <p className="text-muted mt-2">Натисни «Новий словник», щоб почати</p>
          </div>
        ) : (
          <div className="grid-2">
            {state.dictionaries.map(d => (
              <div key={d.id} className="card" style={{ cursor: "pointer" }} onClick={() => setActiveDictId(d.id)}>
                <div className="flex gap-3 mb-2">
                  <span style={{ fontSize: 32 }}>{d.emoji}</span>
                  <div>
                    <h3>{d.name}</h3>
                    <p className="text-sm text-muted">{d.words.length} слів</p>
                  </div>
                  <div className="ml-auto flex gap-2">
                    <button className="btn-icon" onClick={e => { e.stopPropagation(); exportDict(d, "csv"); }}>
                      <Icon name="download" size={16} />
                    </button>
                    <button className="btn-icon" style={{ color: "var(--danger)" }} onClick={e => { e.stopPropagation(); deleteDict(d.id); }}>
                      <Icon name="trash" size={16} />
                    </button>
                  </div>
                </div>
                <div className="flex gap-2 mt-2" style={{ flexWrap: "wrap" }}>
                  <button className="btn btn-primary btn-sm" onClick={e => { e.stopPropagation(); onStartStudy(d.id, STUDY_MODES.flashcard); }}>
                    <Icon name="zap" size={14} /> Вчити
                  </button>
                  <button className="btn btn-secondary btn-sm" onClick={e => { e.stopPropagation(); onStartStudy(d.id, STUDY_MODES.multiChoice); }}>
                    Тест
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {showCreateDict && (
          <CreateDictModal
            onClose={() => setShowCreateDict(false)}
            onCreate={(dict) => {
              update(s => ({ dictionaries: [...s.dictionaries, { ...dict, id: uid(), words: [], createdAt: todayStr() }] }));
              setShowCreateDict(false);
              showToast("Словник створено!");
            }}
          />
        )}
      </div>
    );
  }

  // Word list view
  return (
    <div>
      {/* Header */}
      <div className="flex gap-2 mb-4" style={{ flexWrap: "wrap" }}>
        <button className="btn-icon" onClick={() => setActiveDictId(null)}>
          <Icon name="arrow-left" size={18} />
        </button>
        <div>
          <h1>{activeDict.emoji} {activeDict.name}</h1>
          <p className="text-muted text-sm">{activeDict.words.length} слів</p>
        </div>
        <div className="ml-auto flex gap-2" style={{ flexWrap: "wrap" }}>
          <button className="btn btn-secondary btn-sm" onClick={() => onStartStudy(activeDict.id, STUDY_MODES.flashcard)}>
            <Icon name="zap" size={14} /> Вчити
          </button>
          <button className="btn btn-secondary btn-sm" onClick={() => onStartStudy(activeDict.id, STUDY_MODES.multiChoice)}>
            Тест
          </button>
          <button className="btn btn-primary btn-sm" onClick={() => setShowAddWord(true)}>
            <Icon name="plus" size={14} /> Додати слово
          </button>
        </div>
      </div>

      {/* Toolbar */}
      <div className="card mb-4">
        <div className="flex gap-2 mb-3" style={{ flexWrap: "wrap" }}>
          <div style={{ position: "relative", flex: "1", minWidth: "180px" }}>
            <Icon name="search" size={16} style={{ position: "absolute", left: 10, top: "50%", transform: "translateY(-50%)", color: "var(--text2)" }} />
            <input className="input" style={{ paddingLeft: 34 }} placeholder="Пошук слів..." value={search} onChange={e => setSearch(e.target.value)} />
          </div>
          <select className="input" style={{ width: "auto" }} value={sortBy} onChange={e => setSortBy(e.target.value)}>
            <option value="az">А → Я</option>
            <option value="za">Я → А</option>
            <option value="new">Нові спочатку</option>
            <option value="due">За датою повторення</option>
          </select>
          <button className={`btn btn-sm ${filterFav ? "btn-primary" : "btn-secondary"}`} onClick={() => setFilterFav(!filterFav)}>
            <Icon name="heart" size={14} />
          </button>
          <label className="btn btn-secondary btn-sm" style={{ cursor: "pointer" }}>
            <Icon name="upload" size={14} /> Імпорт
            <input type="file" accept=".csv,.json" style={{ display: "none" }} onChange={e => {
              const f = e.target.files[0]; if (!f) return;
              const r = new FileReader();
              r.onload = ev => importCSV(activeDict.id, ev.target.result);
              r.readAsText(f);
              e.target.value = "";
            }} />
          </label>
          <button className="btn btn-secondary btn-sm" onClick={() => exportDict(activeDict, "csv")}>
            <Icon name="download" size={14} /> CSV
          </button>
          <button className="btn btn-secondary btn-sm" onClick={() => exportDict(activeDict, "json")}>
            <Icon name="download" size={14} /> JSON
          </button>
        </div>
        {allTags.length > 0 && (
          <div className="flex gap-2" style={{ flexWrap: "wrap" }}>
            <span className="text-sm text-muted">Теги:</span>
            {allTags.map(t => (
              <span key={t} className={`tag ${filterTag === t ? "active" : ""}`} onClick={() => setFilterTag(filterTag === t ? null : t)}>
                {t}
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Word list */}
      {filteredWords.length === 0 ? (
        <div className="empty-state">
          <div className="empty-icon">🔍</div>
          <h3>Нічого не знайдено</h3>
          <p className="text-muted mt-2">Спробуй змінити пошук або фільтри</p>
          {activeDict.words.length === 0 && (
            <button className="btn btn-primary mt-4" onClick={() => setShowAddWord(true)}>
              <Icon name="plus" size={16} /> Додати перше слово
            </button>
          )}
        </div>
      ) : (
        <div className="card" style={{ padding: "0 20px" }}>
          {filteredWords.map(w => (
            <div key={w.id} className="word-item">
              <div style={{ flex: 1 }}>
                <div className="flex gap-2 mb-1">
                  <span style={{ fontWeight: 600, fontSize: 16 }}>{w.word}</span>
                  {w.transcription && <span className="text-sm text-muted" style={{ fontFamily: "monospace" }}>{w.transcription}</span>}
                  {w.favorite && <Icon name="heart" size={14} style={{ color: "#ec4899", fill: "#ec4899" }} />}
                </div>
                <p className="text-muted text-sm">{w.translation}</p>
                {w.example && <p className="text-sm mt-1" style={{ color: "var(--text2)", fontStyle: "italic" }}>"{w.example}"</p>}
                <div className="flex gap-2 mt-1" style={{ flexWrap: "wrap" }}>
                  {(w.tags || []).map(t => <span key={t} className="badge badge-gray">{t}</span>)}
                  <span className="text-sm" style={{ color: w.repetitions > 3 ? "var(--success)" : "var(--text2)" }}>
                    {w.correctCount}✓ {w.incorrectCount}✗
                  </span>
                </div>
              </div>
              <div className="flex gap-1">
                <button className="btn-icon" onClick={() => speak(w.word)}>
                  <Icon name="volume" size={16} />
                </button>
                <button className="btn-icon" onClick={() => toggleFav(activeDict.id, w.id)}>
                  <Icon name="heart" size={16} style={{ color: w.favorite ? "#ec4899" : undefined, fill: w.favorite ? "#ec4899" : "none" }} />
                </button>
                <button className="btn-icon" onClick={() => setEditWord(w)}>
                  <Icon name="edit" size={16} />
                </button>
                <button className="btn-icon" style={{ color: "var(--danger)" }} onClick={() => deleteWord(activeDict.id, w.id)}>
                  <Icon name="trash" size={16} />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {(showAddWord || editWord) && (
        <WordModal
          word={editWord}
          onClose={() => { setShowAddWord(false); setEditWord(null); }}
          onSave={(wordData) => {
            if (editWord) {
              update(s => ({
                dictionaries: s.dictionaries.map(d =>
                  d.id !== activeDict.id ? d : {
                    ...d, words: d.words.map(w => w.id === editWord.id ? { ...w, ...wordData } : w)
                  }
                )
              }));
              showToast("Слово оновлено");
            } else {
              const newWord = { id: uid(), ...wordData, favorite: false, interval: 1, repetitions: 0, easeFactor: 2.5, nextReview: todayStr(), correctCount: 0, incorrectCount: 0 };
              update(s => ({
                dictionaries: s.dictionaries.map(d =>
                  d.id !== activeDict.id ? d : { ...d, words: [...d.words, newWord] }
                )
              }));
              showToast("Слово додано!");
            }
            setShowAddWord(false);
            setEditWord(null);
          }}
        />
      )}
    </div>
  );
}

// ─── Modals ───────────────────────────────────────────────────────────────────
const EMOJIS = ["🇬🇧", "🇺🇸", "🇩🇪", "🇫🇷", "🇯🇵", "🇰🇷", "🇪🇸", "🇮🇹", "🇵🇱", "🇨🇳", "📚", "🌍", "🎓", "💼", "✨"];

function CreateDictModal({ onClose, onCreate }) {
  const [name, setName] = useState("");
  const [emoji, setEmoji] = useState("🇬🇧");
  const [color, setColor] = useState("#6366f1");
  return (
    <div className="modal-overlay" onClick={e => e.target === e.currentTarget && onClose()}>
      <div className="modal">
        <div className="flex gap-2 mb-4">
          <h2>Новий словник</h2>
          <button className="btn-icon ml-auto" onClick={onClose}><Icon name="x" size={18} /></button>
        </div>
        <label className="text-sm text-muted">Назва словника</label>
        <input className="input mt-2 mb-3" placeholder="Наприклад: Англійська для роботи" value={name} onChange={e => setName(e.target.value)} autoFocus />
        <label className="text-sm text-muted">Емодзі</label>
        <div className="flex gap-2 mt-2 mb-3" style={{ flexWrap: "wrap" }}>
          {EMOJIS.map(e => (
            <button key={e} onClick={() => setEmoji(e)} style={{ fontSize: 24, background: emoji === e ? "var(--accent-light)" : "var(--bg3)", border: `2px solid ${emoji === e ? "var(--accent)" : "transparent"}`, borderRadius: 8, padding: "4px 6px", cursor: "pointer" }}>{e}</button>
          ))}
        </div>
        <label className="text-sm text-muted">Колір</label>
        <input type="color" className="mt-2 mb-4" value={color} onChange={e => setColor(e.target.value)} style={{ width: 48, height: 36, border: "none", background: "none", cursor: "pointer" }} />
        <div className="flex gap-2">
          <button className="btn btn-secondary" onClick={onClose}>Скасувати</button>
          <button className="btn btn-primary ml-auto" disabled={!name.trim()} onClick={() => onCreate({ name: name.trim(), emoji, color })}>
            Створити
          </button>
        </div>
      </div>
    </div>
  );
}

function WordModal({ word, onClose, onSave }) {
  const [form, setForm] = useState({
    word: word?.word || "",
    translation: word?.translation || "",
    transcription: word?.transcription || "",
    example: word?.example || "",
    notes: word?.notes || "",
    tags: (word?.tags || []).join(", "),
  });
  const set = (k, v) => setForm(f => ({ ...f, [k]: v }));
  return (
    <div className="modal-overlay" onClick={e => e.target === e.currentTarget && onClose()}>
      <div className="modal">
        <div className="flex gap-2 mb-4">
          <h2>{word ? "Редагувати слово" : "Нове слово"}</h2>
          <button className="btn-icon ml-auto" onClick={onClose}><Icon name="x" size={18} /></button>
        </div>
        {[
          { key: "word", label: "Слово *", placeholder: "Напр. Serendipity" },
          { key: "translation", label: "Переклад *", placeholder: "Напр. Щасливий випадок" },
          { key: "transcription", label: "Транскрипція", placeholder: "/ˌserənˈdɪpɪti/" },
          { key: "example", label: "Приклад речення", placeholder: "Finding that café was pure serendipity." },
          { key: "notes", label: "Примітки", placeholder: "Ваші нотатки..." },
          { key: "tags", label: "Теги (через кому)", placeholder: "іменник, позитивне" },
        ].map(({ key, label, placeholder }) => (
          <div key={key} className="mb-3">
            <label className="text-sm text-muted">{label}</label>
            {key === "example" || key === "notes" ? (
              <textarea className="input mt-1" placeholder={placeholder} value={form[key]} onChange={e => set(key, e.target.value)} style={{ minHeight: 60 }} />
            ) : (
              <input className="input mt-1" placeholder={placeholder} value={form[key]} onChange={e => set(key, e.target.value)} />
            )}
          </div>
        ))}
        <div className="flex gap-2 mt-2">
          <button className="btn btn-secondary" onClick={onClose}>Скасувати</button>
          <button className="btn btn-primary ml-auto"
            disabled={!form.word.trim() || !form.translation.trim()}
            onClick={() => onSave({
              ...form,
              tags: form.tags.split(",").map(t => t.trim()).filter(Boolean)
            })}>
            {word ? "Зберегти" : "Додати"}
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── Study View ───────────────────────────────────────────────────────────────
function StudyView({ state, config, setConfig, onWordStudied, showToast, onNavigate }) {
  if (!config) return <StudyPicker state={state} onStart={setConfig} />;

  const dict = state.dictionaries.find(d => d.id === config.dictId);
  if (!dict) return <div className="empty-state"><h3>Словник не знайдено</h3></div>;

  const today = todayStr();
  const dueWords = dict.words.filter(w => w.nextReview <= today);
  const studyWords = dueWords.length >= 3 ? dueWords : dict.words;

  if (studyWords.length === 0) {
    return (
      <div className="empty-state">
        <div className="empty-icon">🎉</div>
        <h3>Нема слів для вивчення!</h3>
        <p className="text-muted mt-2">Додай нові слова або зачекай до наступного повторення</p>
        <button className="btn btn-primary mt-4" onClick={() => setConfig(null)}>Назад</button>
      </div>
    );
  }

  const props = { dict, words: studyWords, onWordStudied, showToast, onBack: () => setConfig(null), config };

  if (config.mode === STUDY_MODES.flashcard) return <FlashcardMode {...props} />;
  if (config.mode === STUDY_MODES.multiChoice) return <MultiChoiceMode {...props} />;
  if (config.mode === STUDY_MODES.typeAnswer) return <TypeAnswerMode {...props} />;
  if (config.mode === STUDY_MODES.sprintReview) return <SprintMode {...props} />;
  return null;
}

function StudyPicker({ state, onStart }) {
  const [dictId, setDictId] = useState(state.dictionaries[0]?.id || "");
  const today = todayStr();

  return (
    <div>
      <h1 className="mb-2">Навчання</h1>
      <p className="text-muted mb-6">Вибери словник і режим</p>

      <div className="card mb-4">
        <h3 className="mb-3">Словник</h3>
        <select className="input" value={dictId} onChange={e => setDictId(e.target.value)}>
          {state.dictionaries.map(d => (
            <option key={d.id} value={d.id}>{d.emoji} {d.name} ({d.words.length} слів)</option>
          ))}
        </select>
      </div>

      <h3 className="mb-3">Режим навчання</h3>
      <div className="grid-2">
        {[
          { mode: STUDY_MODES.flashcard, icon: "rotate-ccw", name: "Флеш-картки", desc: "Класичне перевертання карток з оцінкою знань" },
          { mode: STUDY_MODES.multiChoice, icon: "layers", name: "Тест з вибором", desc: "Вибери правильний переклад із 4 варіантів" },
          { mode: STUDY_MODES.typeAnswer, icon: "edit", name: "Введення відповіді", desc: "Введи переклад вручну — максимальне запам'ятовування" },
          { mode: STUDY_MODES.sprintReview, icon: "zap", name: "Швидке повторення", desc: "Правильно чи ні? Пройди всі слова швидко" },
        ].map(({ mode, icon, name, desc }) => (
          <div key={mode} className="card" style={{ cursor: "pointer" }} onClick={() => dictId && onStart({ dictId, mode })}>
            <div className="flex gap-2 mb-2">
              <Icon name={icon} size={20} style={{ color: "var(--accent)" }} />
              <h3>{name}</h3>
            </div>
            <p className="text-sm text-muted">{desc}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

// ─── Flashcard Mode ───────────────────────────────────────────────────────────
function FlashcardMode({ dict, words, onWordStudied, onBack }) {
  const [idx, setIdx] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [results, setResults] = useState({ known: 0, unknown: 0 });
  const [done, setDone] = useState(false);
  const [queue, setQueue] = useState(() => [...words].sort(() => Math.random() - 0.5));

  const card = queue[idx];
  if (!card || done) {
    return (
      <SessionResult
        known={results.known}
        unknown={results.unknown}
        total={queue.length}
        onBack={onBack}
        onRestart={() => { setIdx(0); setFlipped(false); setResults({ known: 0, unknown: 0 }); setDone(false); setQueue([...words].sort(() => Math.random() - 0.5)); }}
      />
    );
  }

  function answer(known) {
    onWordStudied(card.id, known, dict.id);
    setResults(r => ({ ...r, known: r.known + (known ? 1 : 0), unknown: r.unknown + (known ? 0 : 1) }));
    if (idx + 1 >= queue.length) setDone(true);
    else { setIdx(i => i + 1); setFlipped(false); }
  }

  return (
    <div>
      <div className="flex gap-2 mb-4">
        <button className="btn-icon" onClick={onBack}><Icon name="arrow-left" size={18} /></button>
        <div>
          <h2>{dict.emoji} {dict.name}</h2>
          <p className="text-sm text-muted">Картка {idx + 1} із {queue.length}</p>
        </div>
        <div className="ml-auto flex gap-3 text-sm">
          <span style={{ color: "var(--success)" }}>✓ {results.known}</span>
          <span style={{ color: "var(--danger)" }}>✗ {results.unknown}</span>
        </div>
      </div>

      <div className="progress-bar mb-6">
        <div className="progress-fill" style={{ width: `${((idx) / queue.length) * 100}%` }} />
      </div>

      <div className="flip-scene" style={{ height: 280, marginBottom: 24 }} onClick={() => setFlipped(f => !f)}>
        <div className={`flip-card ${flipped ? "flipped" : ""}`} style={{ height: "100%" }}>
          {/* Front */}
          <div className="flip-face card study-card" style={{ height: "100%" }}>
            <p className="text-sm text-muted mb-2">Слово</p>
            <p style={{ fontSize: 36, fontWeight: 700, letterSpacing: -1 }}>{card.word}</p>
            {card.transcription && <p className="text-muted mt-2" style={{ fontFamily: "monospace", fontSize: 16 }}>{card.transcription}</p>}
            <p className="text-sm text-muted mt-6" style={{ opacity: 0.5 }}>Натисни, щоб побачити переклад</p>
          </div>
          {/* Back */}
          <div className="flip-face flip-back card study-card" style={{ height: "100%", background: "var(--accent-light)", borderColor: "var(--accent)" }}>
            <p className="text-sm mb-2" style={{ color: "var(--accent)" }}>Переклад</p>
            <p style={{ fontSize: 28, fontWeight: 700 }}>{card.translation}</p>
            {card.example && <p className="text-sm mt-4 text-muted" style={{ fontStyle: "italic", maxWidth: 340 }}>"{card.example}"</p>}
            {card.notes && <p className="text-sm mt-2 text-muted">{card.notes}</p>}
          </div>
        </div>
      </div>

      <div className="flex gap-3" style={{ justifyContent: "center" }}>
        <button className="btn btn-sm" style={{ background: "rgba(239,68,68,0.1)", color: "var(--danger)", border: "1px solid rgba(239,68,68,0.3)", minWidth: 140 }} onClick={() => answer(false)}>
          <Icon name="x" size={16} /> Не знаю
        </button>
        <button className="btn-icon" onClick={() => speak(card.word)}>
          <Icon name="volume" size={18} />
        </button>
        <button className="btn btn-sm" style={{ background: "rgba(16,185,129,0.1)", color: "var(--success)", border: "1px solid rgba(16,185,129,0.3)", minWidth: 140 }} onClick={() => answer(true)}>
          <Icon name="check" size={16} /> Знаю!
        </button>
      </div>

      {!flipped && (
        <p className="text-center text-sm text-muted mt-4">Клікни на картку, щоб побачити відповідь</p>
      )}
    </div>
  );
}

// ─── Multi Choice Mode ────────────────────────────────────────────────────────
function MultiChoiceMode({ dict, words, onWordStudied, onBack }) {
  const [idx, setIdx] = useState(0);
  const [selected, setSelected] = useState(null);
  const [results, setResults] = useState({ known: 0, unknown: 0 });
  const [done, setDone] = useState(false);
  const [queue] = useState(() => [...words].sort(() => Math.random() - 0.5));

  const card = queue[idx];
  const choices = useMemo(() => {
    if (!card) return [];
    const others = words.filter(w => w.id !== card.id).sort(() => Math.random() - 0.5).slice(0, 3);
    return [...others, card].sort(() => Math.random() - 0.5);
  }, [card, words]);

  if (!card || done) {
    return <SessionResult known={results.known} unknown={results.unknown} total={queue.length} onBack={onBack}
      onRestart={() => { setIdx(0); setSelected(null); setResults({ known: 0, unknown: 0 }); setDone(false); }} />;
  }

  function pick(choice) {
    if (selected) return;
    setSelected(choice.id);
    const correct = choice.id === card.id;
    onWordStudied(card.id, correct, dict.id);
    setResults(r => ({ ...r, known: r.known + (correct ? 1 : 0), unknown: r.unknown + (correct ? 0 : 1) }));
    setTimeout(() => {
      if (idx + 1 >= queue.length) setDone(true);
      else { setIdx(i => i + 1); setSelected(null); }
    }, 1000);
  }

  return (
    <div>
      <div className="flex gap-2 mb-4">
        <button className="btn-icon" onClick={onBack}><Icon name="arrow-left" size={18} /></button>
        <h2>{dict.emoji} Тест • {idx + 1}/{queue.length}</h2>
        <div className="ml-auto flex gap-3 text-sm">
          <span style={{ color: "var(--success)" }}>✓ {results.known}</span>
          <span style={{ color: "var(--danger)" }}>✗ {results.unknown}</span>
        </div>
      </div>
      <div className="progress-bar mb-6"><div className="progress-fill" style={{ width: `${(idx / queue.length) * 100}%` }} /></div>

      <div className="card study-card mb-6" style={{ minHeight: 160 }}>
        <p className="text-sm text-muted mb-2">Що означає?</p>
        <p style={{ fontSize: 36, fontWeight: 700 }}>{card.word}</p>
        {card.transcription && <p className="text-muted mt-1" style={{ fontFamily: "monospace" }}>{card.transcription}</p>}
        <button className="btn-icon mt-3" onClick={() => speak(card.word)}><Icon name="volume" size={18} /></button>
      </div>

      <div style={{ display: "grid", gap: 10 }}>
        {choices.map(c => (
          <button key={c.id} className={`choice-btn ${selected ? (c.id === card.id ? "correct" : c.id === selected ? "wrong" : "") : ""}`} onClick={() => pick(c)}>
            {c.translation}
          </button>
        ))}
      </div>
    </div>
  );
}

// ─── Type Answer Mode ─────────────────────────────────────────────────────────
function TypeAnswerMode({ dict, words, onWordStudied, onBack }) {
  const [idx, setIdx] = useState(0);
  const [input, setInput] = useState("");
  const [checked, setChecked] = useState(null); // null | 'correct' | 'wrong'
  const [results, setResults] = useState({ known: 0, unknown: 0 });
  const [done, setDone] = useState(false);
  const [queue] = useState(() => [...words].sort(() => Math.random() - 0.5));
  const inputRef = useRef(null);

  const card = queue[idx];
  useEffect(() => { if (inputRef.current && !checked) inputRef.current.focus(); }, [idx, checked]);

  if (!card || done) {
    return <SessionResult known={results.known} unknown={results.unknown} total={queue.length} onBack={onBack}
      onRestart={() => { setIdx(0); setInput(""); setChecked(null); setResults({ known: 0, unknown: 0 }); setDone(false); }} />;
  }

  function check() {
    const correct = input.trim().toLowerCase() === card.translation.toLowerCase();
    setChecked(correct ? "correct" : "wrong");
    onWordStudied(card.id, correct, dict.id);
    setResults(r => ({ ...r, known: r.known + (correct ? 1 : 0), unknown: r.unknown + (correct ? 0 : 1) }));
  }

  function next() {
    if (idx + 1 >= queue.length) setDone(true);
    else { setIdx(i => i + 1); setInput(""); setChecked(null); }
  }

  return (
    <div>
      <div className="flex gap-2 mb-4">
        <button className="btn-icon" onClick={onBack}><Icon name="arrow-left" size={18} /></button>
        <h2>{dict.emoji} Введення • {idx + 1}/{queue.length}</h2>
        <div className="ml-auto flex gap-3 text-sm">
          <span style={{ color: "var(--success)" }}>✓ {results.known}</span>
          <span style={{ color: "var(--danger)" }}>✗ {results.unknown}</span>
        </div>
      </div>
      <div className="progress-bar mb-6"><div className="progress-fill" style={{ width: `${(idx / queue.length) * 100}%` }} /></div>

      <div className="card study-card mb-6" style={{ minHeight: 160 }}>
        <p className="text-sm text-muted mb-2">Введи переклад</p>
        <p style={{ fontSize: 36, fontWeight: 700 }}>{card.word}</p>
        {card.transcription && <p className="text-muted mt-1" style={{ fontFamily: "monospace" }}>{card.transcription}</p>}
      </div>

      {checked ? (
        <div>
          <div className="card mb-4" style={{ background: checked === "correct" ? "rgba(16,185,129,0.1)" : "rgba(239,68,68,0.1)", borderColor: checked === "correct" ? "var(--success)" : "var(--danger)" }}>
            <div className="flex gap-2 mb-2">
              <Icon name={checked === "correct" ? "check" : "x"} size={20} style={{ color: checked === "correct" ? "var(--success)" : "var(--danger)" }} />
              <span style={{ fontWeight: 600, color: checked === "correct" ? "var(--success)" : "var(--danger)" }}>
                {checked === "correct" ? "Правильно!" : "Неправильно"}
              </span>
            </div>
            {checked === "wrong" && (
              <p>Правильна відповідь: <strong>{card.translation}</strong></p>
            )}
            {card.example && <p className="text-sm text-muted mt-2 italic">"{card.example}"</p>}
          </div>
          <button className="btn btn-primary" style={{ width: "100%" }} onClick={next}>
            Далі <Icon name="arrow-right" size={16} />
          </button>
        </div>
      ) : (
        <div className="flex gap-2">
          <input ref={inputRef} className="input" style={{ flex: 1, fontSize: 16 }} placeholder="Введи переклад..." value={input}
            onChange={e => setInput(e.target.value)}
            onKeyDown={e => { if (e.key === "Enter" && input.trim()) check(); }} />
          <button className="btn btn-primary" disabled={!input.trim()} onClick={check}>
            Перевірити
          </button>
        </div>
      )}
    </div>
  );
}

// ─── Sprint Mode ──────────────────────────────────────────────────────────────
function SprintMode({ dict, words, onWordStudied, onBack }) {
  const [idx, setIdx] = useState(0);
  const [results, setResults] = useState({ known: 0, unknown: 0 });
  const [done, setDone] = useState(false);
  const [queue] = useState(() => [...words].sort(() => Math.random() - 0.5));
  const [startTime] = useState(Date.now());

  const card = queue[idx];

  if (!card || done) {
    const elapsed = Math.round((Date.now() - startTime) / 1000);
    return <SessionResult known={results.known} unknown={results.unknown} total={queue.length} onBack={onBack} extra={`⏱ ${elapsed}с`}
      onRestart={() => { setIdx(0); setResults({ known: 0, unknown: 0 }); setDone(false); }} />;
  }

  function answer(known) {
    onWordStudied(card.id, known, dict.id);
    setResults(r => ({ ...r, known: r.known + (known ? 1 : 0), unknown: r.unknown + (known ? 0 : 1) }));
    if (idx + 1 >= queue.length) setDone(true);
    else setIdx(i => i + 1);
  }

  return (
    <div>
      <div className="flex gap-2 mb-4">
        <button className="btn-icon" onClick={onBack}><Icon name="arrow-left" size={18} /></button>
        <h2>{dict.emoji} Спринт • {idx + 1}/{queue.length}</h2>
      </div>
      <div className="progress-bar mb-6"><div className="progress-fill" style={{ width: `${(idx / queue.length) * 100}%` }} /></div>

      <div className="card" style={{ textAlign: "center", padding: "40px 24px", marginBottom: 24 }}>
        <p style={{ fontSize: 40, fontWeight: 700, marginBottom: 16 }}>{card.word}</p>
        <p style={{ fontSize: 24, color: "var(--text2)", fontWeight: 500 }}>{card.translation}</p>
        {card.transcription && <p className="text-muted mt-2" style={{ fontFamily: "monospace" }}>{card.transcription}</p>}
      </div>

      <div className="flex gap-4" style={{ justifyContent: "center" }}>
        <button className="btn" style={{ background: "rgba(239,68,68,0.1)", color: "var(--danger)", border: "1px solid rgba(239,68,68,0.3)", padding: "16px 40px", fontSize: 16 }} onClick={() => answer(false)}>
          <Icon name="x" size={20} /> Не знаю
        </button>
        <button className="btn" style={{ background: "rgba(16,185,129,0.1)", color: "var(--success)", border: "1px solid rgba(16,185,129,0.3)", padding: "16px 40px", fontSize: 16 }} onClick={() => answer(true)}>
          <Icon name="check" size={20} /> Знаю!
        </button>
      </div>

      <div className="flex gap-4 mt-6" style={{ justifyContent: "center" }}>
        <span style={{ color: "var(--success)", fontWeight: 600 }}>✓ {results.known}</span>
        <span style={{ color: "var(--danger)", fontWeight: 600 }}>✗ {results.unknown}</span>
      </div>
    </div>
  );
}

// ─── Session Result ───────────────────────────────────────────────────────────
function SessionResult({ known, unknown, total, onBack, onRestart, extra }) {
  const pct = total ? Math.round(known / total * 100) : 0;
  const emoji = pct >= 80 ? "🎉" : pct >= 50 ? "💪" : "📚";
  return (
    <div style={{ textAlign: "center", padding: "40px 20px" }}>
      <div style={{ fontSize: 64, marginBottom: 16 }}>{emoji}</div>
      <h1 className="mb-2">{pct}% правильно</h1>
      <p className="text-muted mb-6">{known} з {total} слів {extra ? `• ${extra}` : ""}</p>
      <div className="flex gap-3" style={{ justifyContent: "center", flexWrap: "wrap" }}>
        <div className="stat-card" style={{ minWidth: 120 }}>
          <div className="stat-value" style={{ color: "var(--success)" }}>{known}</div>
          <div className="stat-label">Знаю ✓</div>
        </div>
        <div className="stat-card" style={{ minWidth: 120 }}>
          <div className="stat-value" style={{ color: "var(--danger)" }}>{unknown}</div>
          <div className="stat-label">Не знаю ✗</div>
        </div>
      </div>
      <div className="flex gap-3 mt-8" style={{ justifyContent: "center" }}>
        <button className="btn btn-secondary" onClick={onBack}><Icon name="arrow-left" size={16} /> Назад</button>
        <button className="btn btn-primary" onClick={onRestart}><Icon name="refresh" size={16} /> Ще раз</button>
      </div>
    </div>
  );
}

// ─── Stats View ───────────────────────────────────────────────────────────────
function StatsView({ state }) {
  const totalWords = state.dictionaries.reduce((s, d) => s + d.words.length, 0);
  const learned = state.dictionaries.reduce((s, d) => s + d.words.filter(w => w.repetitions > 0).length, 0);
  const totalCorrect = state.dictionaries.reduce((s, d) => s + d.words.reduce((a, w) => a + w.correctCount, 0), 0);
  const totalAnswers = state.dictionaries.reduce((s, d) => s + d.words.reduce((a, w) => a + w.correctCount + w.incorrectCount, 0), 0);
  const accuracy = totalAnswers ? Math.round(totalCorrect / totalAnswers * 100) : 0;

  // Hard words across all dicts
  const hardWords = state.dictionaries.flatMap(d =>
    d.words.filter(w => w.incorrectCount > 0).map(w => ({ ...w, dictName: d.name, dictEmoji: d.emoji }))
  ).sort((a, b) => b.incorrectCount - a.incorrectCount).slice(0, 8);

  return (
    <div>
      <h1 className="mb-2">Статистика</h1>
      <p className="text-muted mb-6">Твій прогрес і аналітика</p>

      <div className="grid-4 mb-6">
        {[
          { label: "Всього слів", value: totalWords, color: "var(--accent)", icon: "book" },
          { label: "Вивчено", value: learned, color: "var(--success)", icon: "check" },
          { label: "Точність", value: `${accuracy}%`, color: "var(--warning)", icon: "target" },
          { label: "Серія днів", value: state.streak.count, color: "#f43f5e", icon: "flame" },
        ].map(({ label, value, color, icon }) => (
          <div key={label} className="stat-card">
            <Icon name={icon} size={20} style={{ color, marginBottom: 6 }} />
            <div className="stat-value" style={{ color }}>{value}</div>
            <div className="stat-label">{label}</div>
          </div>
        ))}
      </div>

      {/* Per dictionary */}
      <h2 className="mb-4">По словниках</h2>
      <div style={{ display: "grid", gap: 12, marginBottom: 32 }}>
        {state.dictionaries.map(d => {
          const learnedW = d.words.filter(w => w.repetitions > 0).length;
          const pct = d.words.length ? Math.round(learnedW / d.words.length * 100) : 0;
          const dCorrect = d.words.reduce((s, w) => s + w.correctCount, 0);
          const dTotal = d.words.reduce((s, w) => s + w.correctCount + w.incorrectCount, 0);
          const dAcc = dTotal ? Math.round(dCorrect / dTotal * 100) : 0;
          return (
            <div key={d.id} className="card">
              <div className="flex gap-2 mb-3">
                <span style={{ fontSize: 24 }}>{d.emoji}</span>
                <div>
                  <h3>{d.name}</h3>
                  <p className="text-sm text-muted">{d.words.length} слів</p>
                </div>
                <div className="ml-auto text-sm flex gap-4">
                  <span>{learnedW} вивчено</span>
                  <span style={{ color: "var(--success)" }}>{dAcc}% точність</span>
                </div>
              </div>
              <div className="progress-bar">
                <div className="progress-fill" style={{ width: `${pct}%` }} />
              </div>
              <p className="text-sm text-muted mt-1">{pct}% прогрес</p>
            </div>
          );
        })}
        {state.dictionaries.length === 0 && (
          <div className="card" style={{ textAlign: "center", padding: "32px", color: "var(--text2)" }}>
            Ще немає словників
          </div>
        )}
      </div>

      {/* Hard words */}
      {hardWords.length > 0 && (
        <>
          <h2 className="mb-4">Складні слова</h2>
          <div className="card" style={{ padding: "0 20px" }}>
            {hardWords.map(w => (
              <div key={w.id} className="word-item">
                <div style={{ flex: 1 }}>
                  <div className="flex gap-2">
                    <span style={{ fontWeight: 600 }}>{w.word}</span>
                    <span className="text-muted text-sm">{w.dictEmoji} {w.dictName}</span>
                  </div>
                  <p className="text-sm text-muted">{w.translation}</p>
                </div>
                <div className="flex gap-3 text-sm">
                  <span style={{ color: "var(--success)" }}>✓ {w.correctCount}</span>
                  <span style={{ color: "var(--danger)" }}>✗ {w.incorrectCount}</span>
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      {/* Streak card */}
      <div className="card mt-6" style={{ textAlign: "center", borderColor: "rgba(244,63,94,0.3)", background: "rgba(244,63,94,0.05)" }}>
        <div style={{ fontSize: 48 }}>🔥</div>
        <h2 className="mt-2">{state.streak.count} {state.streak.count === 1 ? "день" : "днів"} поспіль!</h2>
        <p className="text-muted mt-1">Продовжуй вчитися щодня</p>
      </div>
    </div>
  );
}

// ─── Settings View ────────────────────────────────────────────────────────────
function SettingsView({ state, update, showToast }) {
  function toggleTheme() {
    update(s => ({ theme: s.theme === "light" ? "dark" : "light" }));
  }
  function setGoal(n) { update(() => ({ dailyGoal: n })); }
  function resetProgress() {
    if (!confirm("Скинути весь прогрес навчання? Слова залишаться.")) return;
    update(s => ({
      dictionaries: s.dictionaries.map(d => ({
        ...d,
        words: d.words.map(w => ({ ...w, interval: 1, repetitions: 0, easeFactor: 2.5, nextReview: todayStr(), correctCount: 0, incorrectCount: 0 }))
      })),
      streak: { count: 0, lastDate: null },
      todayStudied: 0,
    }));
    showToast("Прогрес скинуто");
  }

  function exportAll() {
    const json = JSON.stringify(state, null, 2);
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([json], { type: "application/json" }));
    a.download = "lexiflow_backup.json";
    a.click();
    showToast("Резервна копія збережена");
  }

  function importAll(text) {
    try {
      const data = JSON.parse(text);
      if (!data.dictionaries) throw new Error();
      if (!confirm("Це замінить всі поточні дані. Продовжити?")) return;
      localStorage.setItem(STORAGE_KEY, text);
      window.location.reload();
    } catch {
      showToast("Помилка імпорту файлу", "error");
    }
  }

  return (
    <div>
      <h1 className="mb-2">Налаштування</h1>
      <p className="text-muted mb-6">Персоналізуй застосунок</p>

      <div className="card mb-4">
        <h3 className="mb-4">Зовнішній вигляд</h3>
        <div className="flex gap-3 mb-2">
          <Icon name={state.theme === "dark" ? "moon" : "sun"} size={20} style={{ color: "var(--accent)" }} />
          <div>
            <p style={{ fontWeight: 500 }}>Тема оформлення</p>
            <p className="text-sm text-muted">{state.theme === "dark" ? "Темна тема" : "Світла тема"}</p>
          </div>
          <button className="btn btn-secondary ml-auto" onClick={toggleTheme}>
            {state.theme === "dark" ? <><Icon name="sun" size={16} /> Світла</> : <><Icon name="moon" size={16} /> Темна</>}
          </button>
        </div>
      </div>

      <div className="card mb-4">
        <h3 className="mb-4">Навчання</h3>
        <div className="flex gap-3 mb-4">
          <Icon name="target" size={20} style={{ color: "var(--accent)" }} />
          <div style={{ flex: 1 }}>
            <p style={{ fontWeight: 500 }}>Денна ціль</p>
            <p className="text-sm text-muted">Скільки слів вивчати щодня</p>
          </div>
          <div className="flex gap-2">
            {[5, 10, 20, 30, 50].map(n => (
              <button key={n} className={`btn btn-sm ${state.dailyGoal === n ? "btn-primary" : "btn-secondary"}`} onClick={() => setGoal(n)}>{n}</button>
            ))}
          </div>
        </div>

        <div className="divider" />

        <div className="flex gap-3">
          <Icon name="volume" size={20} style={{ color: "var(--accent)" }} />
          <div>
            <p style={{ fontWeight: 500 }}>Озвучення (TTS)</p>
            <p className="text-sm text-muted">Вимовляти слова автоматично</p>
          </div>
          <button className={`btn btn-sm ml-auto ${state.settings?.tts ? "btn-primary" : "btn-secondary"}`}
            onClick={() => update(s => ({ settings: { ...s.settings, tts: !s.settings?.tts } }))}>
            {state.settings?.tts ? "Увімкнено" : "Вимкнено"}
          </button>
        </div>
      </div>

      <div className="card mb-4">
        <h3 className="mb-4">Дані</h3>
        <div className="flex gap-2" style={{ flexWrap: "wrap" }}>
          <button className="btn btn-secondary" onClick={exportAll}>
            <Icon name="download" size={16} /> Резервна копія
          </button>
          <label className="btn btn-secondary" style={{ cursor: "pointer" }}>
            <Icon name="upload" size={16} /> Відновити
            <input type="file" accept=".json" style={{ display: "none" }} onChange={e => {
              const f = e.target.files[0]; if (!f) return;
              const r = new FileReader();
              r.onload = ev => importAll(ev.target.result);
              r.readAsText(f);
              e.target.value = "";
            }} />
          </label>
          <button className="btn btn-danger btn-sm ml-auto" onClick={resetProgress}>
            <Icon name="refresh" size={16} /> Скинути прогрес
          </button>
        </div>
      </div>

      <div className="card" style={{ textAlign: "center", padding: "24px", background: "var(--accent-light)", borderColor: "var(--accent)" }}>
        <p style={{ fontWeight: 600, color: "var(--accent)", fontSize: 18 }}>OlesixWord</p>
        <p className="text-sm text-muted mt-1">Твій особистий застосунок для вивчення слів</p>
        <p className="text-sm text-muted">Алгоритм SM-2 · Offline · Безкоштовно</p>
      </div>
    </div>
  );
}
