// File: popup.js
// Prefill selection, clipboard fallback, wire buttons, Save/Load, interactive quiz.

const els = {
  input: document.getElementById("inputText"),
  status: document.getElementById("status"),
  output: document.getElementById("output"),
  btnSummarize: document.getElementById("btnSummarize"),
  btnExplain: document.getElementById("btnExplain"),
  btnQuiz: document.getElementById("btnQuiz"),
  btnSave: document.getElementById("btnSave"),
  btnLoad: document.getElementById("btnLoad"),
  btnUseClipboard: document.getElementById("btnUseClipboard"),
};

let currentState = null;   // { type, inputText, outputHtml?, quizData? }
let viewingSaved = false;

document.addEventListener("DOMContentLoaded", async () => {
  await prefillFromSelectionOrClipboard();
  wireButtons();
});

async function prefillFromSelectionOrClipboard() {
  // Try selected text from active tab
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (tab?.id) {
      const res = await chrome.tabs.sendMessage(tab.id, { type: "GET_SELECTION" });
      if (res?.ok && res.text?.trim()) {
        els.input.value = res.text.trim();
        setStatus("Auto-filled from your current selection.");
        return;
      }
    }
  } catch {}

  // Fallback: try clipboard (needs permission/gesture on some setups)
  try {
    const clip = await navigator.clipboard.readText();
    if (clip && clip.trim()) {
      els.input.value = clip.trim();
      setStatus("Auto-filled from clipboard.");
      return;
    }
  } catch {
    setStatus("No selection found. Click “Use clipboard” or paste text here.");
  }
}

function wireButtons() {
  // Manual clipboard import
  els.btnUseClipboard?.addEventListener("click", async () => {
    try {
      const clip = await navigator.clipboard.readText();
      if (clip && clip.trim()) {
        els.input.value = clip.trim();
        flashStatus("Filled from clipboard.", false);
      } else {
        flashStatus("Clipboard is empty.", true);
      }
    } catch (e) {
      flashStatus("Clipboard read blocked. Paste manually.", true);
      console.debug("Clipboard error:", e);
    }
  });

  els.btnSummarize.addEventListener("click", async () => {
    const text = getInput(); if (!text) return;
    viewingSaved = false; setStatus("Summarizing...");
    try {
      const summary = await mockSummarize(text);
      const html = `
        <div class="space-y-2">
          <div class="text-xs text-emerald-700 bg-emerald-100 inline-block px-2 py-0.5 rounded">Summary</div>
          <p class="leading-relaxed">${escapeHtml(summary)}</p>
        </div>`;
      setOutputHtml(html);
      currentState = { type: "summary", inputText: text, outputHtml: html };
    } catch (e) {
      setOutputHtml(`<div class="text-red-600">Error: ${escapeHtml(String(e))}</div>`);
    } finally { clearStatus(); }
  });

  els.btnExplain.addEventListener("click", async () => {
    const text = getInput(); if (!text) return;
    viewingSaved = false; setStatus("Explaining...");
    try {
      const explanation = await mockExplain(text);
      const html = `
        <div class="space-y-2">
          <div class="text-xs text-emerald-700 bg-emerald-100 inline-block px-2 py-0.5 rounded">Explanation</div>
          <p class="leading-relaxed">${escapeHtml(explanation)}</p>
        </div>`;
      setOutputHtml(html);
      currentState = { type: "explanation", inputText: text, outputHtml: html };
    } catch (e) {
      setOutputHtml(`<div class="text-red-600">Error: ${escapeHtml(String(e))}</div>`);
    } finally { clearStatus(); }
  });

  els.btnQuiz.addEventListener("click", async () => {
    const text = getInput(); if (!text) return;
    viewingSaved = false; setStatus("Generating quiz...");
    try {
      const quiz = await mockQuiz(text);
      const html = renderQuizHtml(quiz);
      setOutputHtml(html); attachQuizHandlers(quiz);
      currentState = { type: "quiz", inputText: text, quizData: quiz };
    } catch (e) {
      setOutputHtml(`<div class="text-red-600">Error: ${escapeHtml(String(e))}</div>`);
    } finally { clearStatus(); }
  });

  els.btnSave.addEventListener("click", async () => {
    if (!currentState) return flashStatus("Nothing to save yet.", true);
    const notes = await getNotes();
    const item = { id: Date.now(), ts: new Date().toISOString(), ...currentState };
    notes.unshift(item);
    await chrome.storage.local.set({ notes });
    flashStatus("Saved.", false);
  });

  els.btnLoad.addEventListener("click", showSavedList);
}

async function showSavedList() {
  const notes = await getNotes();
  if (!notes.length) { setOutputHtml(`<p class="text-slate-500">No saved items yet.</p>`); viewingSaved = false; return; }
  const items = notes.map(n => {
    const label = n.type === "quiz" ? "Quiz" : n.type === "summary" ? "Summary" : "Explanation";
    const when = new Date(n.id).toLocaleString();
    return `
      <li class="border border-slate-200 rounded p-2 mb-2">
        <div class="flex items-center justify-between">
          <div class="text-xs text-slate-500">${escapeHtml(when)}</div>
          <span class="text-[10px] px-2 py-0.5 rounded bg-emerald-100 text-emerald-700">${label}</span>
        </div>
        <div class="mt-1 text-sm text-slate-700">${escapeHtml((n.inputText || "").slice(0, 140))}${(n.inputText || "").length > 140 ? "..." : ""}</div>
        <div class="mt-2 flex gap-2">
          <button class="px-2 py-1 rounded text-xs bg-slate-200 hover:bg-slate-300" data-action="view" data-id="${n.id}">View</button>
          <button class="px-2 py-1 rounded text-xs bg-red-600 hover:bg-red-700 text-white" data-action="delete" data-id="${n.id}">Delete</button>
        </div>
      </li>`;
  }).join("");
  setOutputHtml(`<ul>${items}</ul>`);
  viewingSaved = true;

  els.output.querySelectorAll("button[data-action]").forEach(btn => {
    btn.addEventListener("click", async () => {
      const id = Number(btn.getAttribute("data-id"));
      const action = btn.getAttribute("data-action");
      const notes = await getNotes();
      const item = notes.find(n => n.id === id);
      if (!item) return;

      if (action === "view") {
        if (item.type === "quiz") {
          const html = renderQuizHtml(item.quizData);
          setOutputHtml(withBackBar(html));
          attachQuizHandlers(item.quizData);
          currentState = item;
        } else {
          setOutputHtml(withBackBar(item.outputHtml || "<p>Empty</p>"));
          currentState = item;
        }
        attachBackHandler();
      } else if (action === "delete") {
        const updated = notes.filter(n => n.id !== id);
        await chrome.storage.local.set({ notes: updated });
        flashStatus("Deleted.", false);
        showSavedList();
      }
    });
  });
}

function withBackBar(innerHtml) {
  return `
    <div class="mb-2">
      <button id="btnBackToList" class="text-xs text-blue-600 hover:underline" type="button">&larr; Back to saved list</button>
    </div>
    ${innerHtml}`;
}
function attachBackHandler() {
  const backBtn = document.getElementById("btnBackToList");
  if (backBtn) backBtn.addEventListener("click", showSavedList);
}

// Helpers
function getInput() {
  const t = (els.input.value || "").trim();
  if (!t) flashStatus("Please select/paste text or use the clipboard.", true);
  return t;
}
function setStatus(msg) { els.status.textContent = msg; }
function clearStatus() { els.status.textContent = ""; }
function flashStatus(msg, isError = false) {
  els.status.textContent = msg;
  els.status.className = isError ? "text-xs text-red-600" : "text-xs text-emerald-700";
  setTimeout(() => {
    els.status.textContent = "";
    els.status.className = "text-xs text-slate-500";
  }, 1200);
}
function setOutputHtml(html) { els.output.innerHTML = html; }
function escapeHtml(s) { return String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }

// Mock API calls — replace later
async function mockSummarize(text) { await delay(300); return `[Mock] Summary of ${text.length} characters: ${text.slice(0, 200)}${text.length > 200 ? "..." : ""}`; }
async function mockExplain(text)   { await delay(320); return `[Mock] Simple explanation: The text mainly discusses "${text.slice(0, 70)}${text.length > 70 ? "..." : ""}".`; }
async function mockQuiz(text)      { await delay(350); return Array.from({ length: 5 }, (_, i) => ({ question: `Based on the text, question ${i + 1}?`, options: ["Option A","Option B","Option C","Option D"], answerIndex: i % 4 })); }
function delay(ms) { return new Promise(r => setTimeout(r, ms)); }

// Quiz UI
function renderQuizHtml(quiz) {
  const items = quiz.map((q, i) => {
    const options = q.options.map((opt, j) => {
      const name = `q${i}`;
      return `
        <li>
          <label class="flex items-center gap-2 cursor-pointer">
            <input type="radio" name="${name}" value="${j}" data-q="${i}" class="h-4 w-4">
            <span>${escapeHtml(opt)}</span>
          </label>
        </li>`;
    }).join("");
    return `
      <div class="mb-3 border-b border-slate-200 pb-3">
        <div class="font-medium mb-1">${i + 1}. ${escapeHtml(q.question)}</div>
        <ul class="space-y-1">${options}</ul>
        <div class="mt-2 text-xs hidden" id="ans-${i}"></div>
      </div>`;
  }).join("");
  return `<div>
    <div class="text-xs text-emerald-700 bg-emerald-100 inline-block px-2 py-0.5 rounded mb-2">Quiz (5)</div>
    ${items}
  </div>`;
}

function attachQuizHandlers(quiz) {
  els.output.querySelectorAll('input[type="radio"][name^="q"]').forEach(input => {
    input.addEventListener("change", (e) => {
      const i = Number(e.target.getAttribute("data-q"));
      const selected = Number(e.target.value);
      const correct = quiz[i].answerIndex;
      const ansEl = els.output.querySelector(`#ans-${i}`);
      if (!ansEl) return;
      const isCorrect = selected === correct;
      ansEl.classList.remove("hidden");
      ansEl.className = `mt-2 text-xs ${isCorrect ? "text-emerald-700" : "text-red-600"}`;
      ansEl.textContent = isCorrect ? "Correct!" : `Correct answer: ${String.fromCharCode(65 + correct)} (${quiz[i].options[correct]})`;
      els.output.querySelectorAll(`input[name="q${i}"]`).forEach(r => r.disabled = true);
    });
  });
}

// Storage
function getNotes() {
  return new Promise(resolve => {
    chrome.storage.local.get({ notes: [] }, data => resolve(data.notes));
  });
}