import { useState, useEffect, useRef, useCallback } from "react";

// ── CONFIG — fill these in ────────────────────────────────────
const APPS_SCRIPT_URL = "https://script.google.com/macros/s/AKfycbyKvD1YeDUcbbw1jpVdWT8qPUyJBmhcgztH7uFhHhgb0uOtA7E254AgO-t1rLKhdjxiew/exec";

// ─────────────────────────────────────────────────────────────

const CATEGORIES = [
  "Food",
  "Gifts",
  "Health/Medical",
  "Home",
  "Transportation",
  "Personal",
  "School",
  "Utilities",
  "Travel",
  "Debt",
  "Other",
  "Groceries",
  "Clothing",
  "Investment",
  "Vacation"
];

const MONTHS = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];

// ── API helpers ───────────────────────────────────────────────
const api = {
  get: (action, params = {}) => {
    const url = new URL(APPS_SCRIPT_URL);
    url.searchParams.set("action", action);
    Object.entries(params).forEach(([k,v]) => url.searchParams.set(k, v));
    return fetch(url).then(r => r.json());
  },
  post: (body) =>
    fetch(APPS_SCRIPT_URL, {
      method: "POST",
      body: JSON.stringify(body),
    }).then(r => r.json()),
};

// ── Keyword-based category detection (free, instant, no API) ──
const CATEGORY_KEYWORDS = {
  "Food":           ["food","restaurant","lunch","dinner","breakfast","eat","meal","snack","pizza","burger","coffee","tea","juice","hotel","cafe","biryani","dosa","idli","swiggy","zomato"],
  "Groceries":      ["grocery","groceries","vegetable","vegetables","fruit","fruits","milk","bread","rice","dal","sabzi","supermarket","bigbasket","blinkit","zepto","market","eggs","sugar","oil","flour","atta"],
  "Transportation": ["transport","transportation","bus","auto","cab","ola","uber","taxi","fuel","petrol","diesel","metro","train","ticket","toll","parking","rickshaw","bike","ride"],
  "Health/Medical": ["health","medical","medicine","doctor","hospital","clinic","pharmacy","chemist","tablet","injection","test","lab","dentist","eye","checkup","treatment","apollo","wellness"],
  "Utilities":      ["utility","utilities","electricity","water","bill","internet","wifi","broadband","mobile","recharge","phone","gas","lpg","maintenance","society","rent"],
  "Personal":       ["personal","salon","haircut","grooming","spa","parlour","cosmetics","perfume","deodorant","watch","accessories","barber","self"],
  "Home":           ["home","house","furniture","appliance","repair","renovation","decor","kitchen","sofa","bed","curtain","cleaning","maid","plumber","electrician","carpenter"],
  "School":         ["school","college","education","fees","tuition","course","book","stationery","pen","notebook","exam","coaching","class","university","study"],
  "Clothing":       ["cloth","clothing","shirt","pant","jeans","dress","shoes","footwear","sandal","saree","kurti","fashion","zara","myntra","amazon fashion","garment","wear","jacket","hoodie"],
  "Gifts":          ["gift","gifts","present","birthday","wedding","anniversary","bouquet","flower","card","hamper","wrap","donation","charity"],
  "Travel":         ["travel","trip","flight","hotel","resort","holiday","tour","airbnb","booking","irctc","bus ticket","train ticket","luggage","visa","passport","oyo","vacation trip"],
  "Vacation":       ["vacation","holiday","leisure","beach","hill","getaway","staycation","sightseeing","tour package"],
  "Investment":     ["investment","invest","sip","mutual fund","stock","share","fd","fixed deposit","rd","gold","crypto","insurance","lic","premium","savings"],
  "Debt":           ["debt","loan","emi","repay","credit card","interest","borrow","lend","dues","overdue"],
  "Other":          []
};

// ── Learned keywords (persisted in localStorage) ──────────────
function getLearnedKeywords() {
  try { return JSON.parse(localStorage.getItem("learnedKeywords") || "{}"); }
  catch { return {}; }
}
function saveLearnedKeyword(word, category) {
  const learned = getLearnedKeywords();
  if (!learned[category]) learned[category] = [];
  if (!learned[category].includes(word)) learned[category].push(word);
  localStorage.setItem("learnedKeywords", JSON.stringify(learned));
}

function detectCategory(text) {
  const lower = text.toLowerCase();
  // Check built-in keywords
  for (const [category, keywords] of Object.entries(CATEGORY_KEYWORDS)) {
    if (category === "Other") continue;
    if (keywords.some(kw => lower.includes(kw))) return category;
  }
  // Check learned keywords
  const learned = getLearnedKeywords();
  for (const [category, keywords] of Object.entries(learned)) {
    if (keywords.some(kw => lower.includes(kw))) return category;
  }
  return "Other";
}

function parseVoiceInput(text) {
  // Extract amount — supports "50", "50 rupees", "₹50", "fifty" etc.
  const amountMatch = text.match(/₹?\s*(\d+(\.\d+)?)/);
  const amount = amountMatch ? parseFloat(amountMatch[1]) : null;

  // Extract description — remove amount + currency words to get the item
  const description = text
    .replace(/₹?\s*\d+(\.\d+)?/g, "")
    .replace(/\b(rupees?|rs|bucks?|for|spent|paid|on|the|a|an)\b/gi, "")
    .trim()
    .replace(/\s+/g, " ");

  const category = detectCategory(text);

  return { amount, category, description, date: null };
}

// ── Components ────────────────────────────────────────────────
function VoiceButton({ onResult }) {
  const [listening, setListening] = useState(false);
  const [transcript, setTranscript] = useState("");
  const recogRef = useRef(null);
  const finalRef = useRef("");

  const start = () => {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) return alert("Speech recognition not supported in this browser.");
    const r = new SR();
    r.lang = "en-IN";
    r.interimResults = true;
    r.continuous = false;
    finalRef.current = "";

    r.onresult = e => {
      let interim = "";
      let final = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const t = e.results[i][0].transcript;
        if (e.results[i].isFinal) final += t;
        else interim += t;
      }
      if (final) finalRef.current += final;
      setTranscript(finalRef.current || interim);
    };

    r.onend = () => {
      setListening(false);
      const result = finalRef.current.trim();
      if (result) {
        onResult(result);
        setTranscript("");
      }
    };

    r.onerror = e => {
      console.error("Speech error:", e.error);
      setListening(false);
    };

    recogRef.current = r;
    r.start();
    setListening(true);
  };

  const stop = () => {
    recogRef.current?.stop();
  };

  return (
    <div className="voice-section">
      <button className={`voice-btn ${listening ? "active" : ""}`} onClick={listening ? stop : start}>
        {listening ? "🔴 Stop" : "🎤 Voice"}
      </button>
      {transcript && <p className="transcript">"{transcript}"</p>}
    </div>
  );
}

function ExpenseForm({ initial = {}, onSave, onCancel }) {
  const [form, setForm] = useState({
    amount: initial.amount || "",
    category: initial.category || CATEGORIES[0],
    description: initial.description || "",
    date: initial.date ? initial.date.slice(0,10) : new Date().toISOString().slice(0,10),
  });

  const set = (k, v) => setForm(f => ({ ...f, [k]: v }));

  return (
    <div className="form-card">
      <div className="form-row">
        <label>Amount (₹)</label>
        <input type="number" value={form.amount} onChange={e => set("amount", e.target.value)} placeholder="0" />
      </div>
      <div className="form-row">
        <label>Category</label>
        <select value={form.category} onChange={e => set("category", e.target.value)}>
          {CATEGORIES.map(c => <option key={c}>{c}</option>)}
        </select>
      </div>
      <div className="form-row">
        <label>Description</label>
        <input value={form.description} onChange={e => set("description", e.target.value)} placeholder="e.g. Ice cream" />
      </div>
      <div className="form-row">
        <label>Date</label>
        <input type="date" value={form.date} onChange={e => set("date", e.target.value)} />
      </div>
      <div className="form-actions">
        <button className="btn-primary" onClick={() => onSave(form)}>
          {initial.ID ? "Update" : "Add Expense"}
        </button>
        {onCancel && <button className="btn-ghost" onClick={onCancel}>Cancel</button>}
      </div>
    </div>
  );
}

function TeachCategoryModal({ keyword, onSave, onSkip }) {
  const [selected, setSelected] = useState(CATEGORIES[0]);
  return (
    <div className="modal-overlay">
      <div className="modal">
        <p className="modal-title">🤔 Unknown keyword</p>
        <p className="modal-sub">
          We didn't recognize <strong>"{keyword}"</strong>.<br />
          Which category should it belong to?
        </p>
        <select value={selected} onChange={e => setSelected(e.target.value)}>
          {CATEGORIES.filter(c => c !== "Other").map(c => (
            <option key={c}>{c}</option>
          ))}
        </select>
        <div className="modal-actions">
          <button className="btn-primary" onClick={() => onSave(keyword, selected)}>
            Save & Remember
          </button>
          <button className="btn-ghost" onClick={onSkip}>Skip</button>
        </div>
      </div>
    </div>
  );
}

function ConfirmToast({ expense, onEdit, onDismiss }) {
  return (
    <div className="toast">
      <span>✅ Added <strong>₹{expense.amount}</strong> for <strong>{expense.description}</strong> → {expense.category}</span>
      <div className="toast-actions">
        <button onClick={onEdit}>✏️ Edit</button>
        <button onClick={onDismiss}>✕</button>
      </div>
    </div>
  );
}

// ── Main App ──────────────────────────────────────────────────
export default function App() {
  const [view, setView] = useState("dashboard"); // dashboard | add | history | category
  const [selectedCategory, setSelectedCategory] = useState(null);
  const [selectedMonth, setSelectedMonth] = useState(new Date().getMonth());
  const [expenses, setExpenses] = useState([]);
  const [summary, setSummary] = useState([]);
  const [loading, setLoading] = useState(false);
  const [toast, setToast] = useState(null);
  const [editingExpense, setEditingExpense] = useState(null);
  const [prefill, setPrefill] = useState(null);
  const [teachModal, setTeachModal] = useState(null); // { keyword, parsed }

  // Build summary directly from expenses — no dependency on Summary sheet formulas
  const buildSummary = useCallback((exps) => {
    const curYear = new Date().getFullYear();
    const map = {};
    CATEGORIES.forEach(c => map[c] = 0);
    exps.forEach(e => {
      const yr = new Date(e.Date).getFullYear();
      if (yr === curYear && map[e.Category] !== undefined) {
        map[e.Category] += Number(e.Amount) || 0;
      }
    });
    return CATEGORIES.map(c => ({ Category: c, Total: map[c] }));
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const expRes = await api.get("getExpenses");
      if (expRes.ok) {
        const exps = expRes.data.reverse();
        setExpenses(exps);
        setSummary(buildSummary(exps));
      }
    } finally {
      setLoading(false);
    }
  }, [buildSummary]);

  useEffect(() => { load(); }, [load]);

  const handleVoice = (text) => {
    const parsed = parseVoiceInput(text);
    if (parsed.category === "Other" && parsed.description) {
      // Extract the most meaningful word from description as the keyword
      const keyword = parsed.description.trim().split(" ").pop().toLowerCase();
      setTeachModal({ keyword, parsed });
    } else {
      setPrefill(parsed);
      setView("add");
    }
  };

  const handleTeachSave = (keyword, category) => {
    saveLearnedKeyword(keyword, category);
    const updated = { ...teachModal.parsed, category };
    setTeachModal(null);
    setPrefill(updated);
    setView("add");
  };

  const handleSave = async (form) => {
    setLoading(true);
    try {
      if (editingExpense) {
        await api.post({ action: "updateExpense", id: editingExpense.ID, ...form });
        setEditingExpense(null);
      } else {
        const res = await api.post({ action: "addExpense", ...form });
        if (res.ok) setToast(res.data);
      }
      await load();
      setView("dashboard");
      setPrefill(null);
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async (id) => {
    if (!confirm("Delete this expense?")) return;
    await api.post({ action: "deleteExpense", id });
    load();
  };

  const openCategory = (cat) => {
    setSelectedCategory(cat);
    setSelectedMonth(new Date().getMonth());
    setView("category");
  };

  const curMonth = new Date().getMonth();
  const monthTotal = expenses
    .filter(e => new Date(e.Date).getMonth() === curMonth)
    .reduce((s, e) => s + Number(e.Amount), 0);

  return (
    <div className="app">
      <header>
        <h1>💰 Expense Tracker</h1>
        <nav>
          {["dashboard","add","history"].map(v => (
            <button key={v} className={view === v ? "active" : ""} onClick={() => { setView(v); setPrefill(null); setEditingExpense(null); }}>
              {v === "dashboard" ? "📊 Dashboard" : v === "add" ? "➕ Add" : "📋 History"}
            </button>
          ))}
        </nav>
      </header>

      {teachModal && (
        <TeachCategoryModal
          keyword={teachModal.keyword}
          onSave={handleTeachSave}
          onSkip={() => { setTeachModal(null); setPrefill(teachModal.parsed); setView("add"); }}
        />
      )}

      {toast && (
        <ConfirmToast
          expense={toast}
          onEdit={() => { setEditingExpense({ ...toast, ID: toast.id }); setView("add"); setToast(null); }}
          onDismiss={() => setToast(null)}
        />
      )}

      <main>
        {loading && <div className="loader">Loading…</div>}

        {/* DASHBOARD */}
        {view === "dashboard" && (
          <>
            <div className="stat-card">
              <span>This Month</span>
              <strong>₹{monthTotal.toLocaleString("en-IN")}</strong>
            </div>
            <VoiceButton onResult={handleVoice} />
            <h3>Category Summary — tap to see details</h3>
            <div className="summary-grid">
              {summary.map(row => (
                <div key={row.Category} className="summary-row tappable" onClick={() => openCategory(row.Category)}>
                  <span>{row.Category}</span>
                  <div style={{display:"flex", alignItems:"center", gap:"8px"}}>
                    <span>₹{row.Total.toLocaleString("en-IN")}</span>
                    <span className="chevron">›</span>
                  </div>
                </div>
              ))}
            </div>
          </>
        )}

        {/* ADD / EDIT */}
        {view === "add" && (
          <>
            <h2>{editingExpense ? "Edit Expense" : "Add Expense"}</h2>
            <VoiceButton onResult={handleVoice} />
            <ExpenseForm
              initial={editingExpense || prefill || {}}
              onSave={handleSave}
              onCancel={() => { setView("dashboard"); setEditingExpense(null); setPrefill(null); }}
            />
          </>
        )}

        {/* HISTORY */}
        {view === "history" && (
          <>
            <h2>Expense History</h2>
            <div className="history-list">
              {expenses.map(e => (
                <div key={e.ID} className="history-item">
                  <div>
                    <strong>{e.Description || "—"}</strong>
                    <span className="cat-badge">{e.Category}</span>
                  </div>
                  <div className="history-right">
                    <span>₹{Number(e.Amount).toLocaleString("en-IN")}</span>
                    <span className="date">{new Date(e.Date).toLocaleDateString("en-IN")}</span>
                    <button onClick={() => { setEditingExpense(e); setView("add"); }}>✏️</button>
                    <button onClick={() => handleDelete(e.ID)}>🗑️</button>
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
        {/* CATEGORY DETAIL */}
        {view === "category" && (() => {
          const catExpenses = expenses.filter(e => e.Category === selectedCategory);
          const monthExpenses = catExpenses.filter(e => new Date(e.Date).getMonth() === selectedMonth);
          const monthTotal = monthExpenses.reduce((s, e) => s + Number(e.Amount), 0);
          const avg = monthExpenses.length ? Math.round(monthTotal / monthExpenses.length) : 0;
          const curYear = new Date().getFullYear();
          return (
            <>
              <button className="back-btn" onClick={() => setView("dashboard")}>‹ Back</button>
              <div className="detail-hero">
                <h2>{selectedCategory}</h2>
                <div className="detail-stats">
                  <div className="dstat"><span>This month</span><strong>₹{monthTotal.toLocaleString("en-IN")}</strong></div>
                  <div className="dstat"><span>Transactions</span><strong>{monthExpenses.length}</strong></div>
                  <div className="dstat"><span>Avg / item</span><strong>₹{avg.toLocaleString("en-IN")}</strong></div>
                </div>
              </div>
              <div className="month-filter">
                {MONTHS.map((m, i) => (
                  <button
                    key={m}
                    className={`month-chip ${selectedMonth === i ? "active" : ""}`}
                    onClick={() => setSelectedMonth(i)}
                  >{m}</button>
                ))}
              </div>
              <h3>{MONTHS[selectedMonth]} {curYear} — {monthExpenses.length} item{monthExpenses.length !== 1 ? "s" : ""}</h3>
              {monthExpenses.length === 0
                ? <p className="empty">No expenses in {MONTHS[selectedMonth]}.</p>
                : <div className="history-list">
                    {monthExpenses.map(e => (
                      <div key={e.ID} className="history-item">
                        <div>
                          <strong>{e.Description || "—"}</strong>
                          <span className="date">{new Date(e.Date).toLocaleDateString("en-IN")}</span>
                        </div>
                        <div className="history-right">
                          <span>₹{Number(e.Amount).toLocaleString("en-IN")}</span>
                          <button onClick={() => { setEditingExpense(e); setView("add"); }}>✏️</button>
                          <button onClick={() => handleDelete(e.ID)}>🗑️</button>
                        </div>
                      </div>
                    ))}
                  </div>
              }
            </>
          );
        })()}

      </main>
    </div>
  );
}

