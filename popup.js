// File: popup.js
// SmartPage popup with Quick Modifiers + Gemini integration
// - Settings panel to store API key (chrome.storage.local)
// - Prefill from selection or clipboard
// - Prompt built from your base instructions + user-selected modifiers
// - Auto-detects an available Gemini model via ListModels and caches it
// - Save/Load to chrome.storage.local
// - Quiz UI with instant feedback

/* ------------------------------ Element refs ------------------------------ */
const els = {
  // Core UI
  input: document.getElementById("inputText"),
  status: document.getElementById("status"),
  output: document.getElementById("output"),

  // Action buttons
  btnSummarize: document.getElementById("btnSummarize"),
  btnExplain: document.getElementById("btnExplain"),
  btnQuiz: document.getElementById("btnQuiz"),
  btnSave: document.getElementById("btnSave"),
  btnLoad: document.getElementById("btnLoad"),
  btnUseClipboard: document.getElementById("btnUseClipboard"),

  // Settings UI
  btnSettings: document.getElementById("btnSettings"),
  settingsPanel: document.getElementById("settingsPanel"),
  apiKeyInput: document.getElementById("apiKeyInput"),
  btnSaveKey: document.getElementById("btnSaveKey"),
  btnHideSettings: document.getElementById("btnHideSettings"),
  btnClearKey: document.getElementById("btnClearKey"),
  settingsStatus: document.getElementById("settingsStatus"),

  // Modifiers + toggle
  btnToggleMods: document.getElementById("btnToggleMods"),
  modifiersPanel: document.getElementById("modifiersPanel"),
  modTone: document.getElementById("modTone"),
  modDepth: document.getElementById("modDepth"),
  modFocus: document.getElementById("modFocus"),
  modAudience: document.getElementById("modAudience"),
  modFormat: document.getElementById("modFormat"),
};

let currentState = null; // { type: 'summary'|'explanation'|'quiz', inputText, outputHtml?, quizData? }

/* ---------------------------- Base prompt texts --------------------------- */
/* You provided the same base for both Summary and Explanation.
   If you want a different Summary base, send me the exact text and I’ll update BASE_SUMMARY_PROMPT. */
const BASE_SUMMARY_PROMPT = `
You are a knowledgeable and precise language model. Explain the following text clearly and accurately to help the reader fully understand its content and context.

Your explanation should:
- Break down complex concepts or dense information
- Clarify difficult terminology, ideas, or sentences
- Highlight the main themes, logic, or purpose of the text
- Maintain factual accuracy and stay faithful to the original content
- Use simple and accessible language, but without dumbing down the meaning
- Avoid hallucinations, fabricated details, or personal opinions`.trim();

const BASE_EXPLAIN_PROMPT = `
You are a knowledgeable and precise language model. Explain the following text clearly and accurately to help the reader fully understand its content and context.

Your explanation should:
- Break down complex concepts or dense information
- Clarify difficult terminology, ideas, or sentences
- Highlight the main themes, logic, or purpose of the text
- Maintain factual accuracy and stay faithful to the original content
- Use simple and accessible language, but without dumbing down the meaning
- Avoid hallucinations, fabricated details, or personal opinions`.trim();

/* --------------------------------- Init ---------------------------------- */
document.addEventListener("DOMContentLoaded", async () => {
  await prefillFromSelectionOrClipboard();
  await hydrateSettingsUI();
  wireButtons();
  wireModifiersToggle();
});

/* ---------------------- Prefill (selection or clipboard) ------------------ */
async function prefillFromSelectionOrClipboard() {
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
  try {
    const clip = await navigator.clipboard.readText();
    if (clip && clip.trim()) {
      els.input.value = clip.trim();
      setStatus("Auto-filled from clipboard.");
      return;
    }
  } catch {}
  setStatus("No selection found. Click “Use clipboard” or paste text here.");
}

/* --------------------------- Settings (Gemini key) ------------------------ */
async function hydrateSettingsUI() {
  const key = await getGeminiKey();
  if (!els.settingsStatus) return;
  els.settingsStatus.textContent = key ? "Key is saved locally." : "No key saved yet. You can still use mock responses.";
}
function wireSettings() {
  els.btnSettings?.addEventListener("click", () => showSettings(true));
  els.btnHideSettings?.addEventListener("click", () => showSettings(false));

  els.btnSaveKey?.addEventListener("click", async () => {
    const val = (els.apiKeyInput.value || "").trim();
    if (!val) return flashSettings("Please paste your Gemini API key.", true);
    await chrome.storage.local.set({ geminiKey: val });
    els.apiKeyInput.value = "";
    await chrome.storage.local.remove("geminiResolved"); // clear cache on key change
    flashSettings("Key saved.", false);
  });

  els.btnClearKey?.addEventListener("click", async () => {
    await chrome.storage.local.remove(["geminiKey", "geminiResolved"]);
    els.apiKeyInput.value = "";
    flashSettings("Key cleared.", false);
  });
}
function showSettings(show) { els.settingsPanel?.classList.toggle("hidden", !show); }
function flashSettings(msg, isError = false) {
  els.settingsStatus.textContent = msg;
  els.settingsStatus.className = isError ? "text-xs text-red-600" : "text-xs text-emerald-700";
  setTimeout(async () => {
    els.settingsStatus.textContent = (await getGeminiKey()) ? "Key is saved locally." : "No key saved yet. You can still use mock responses.";
    els.settingsStatus.className = "text-xs text-slate-500";
  }, 1200);
}
function getGeminiKey() {
  return new Promise((resolve) => { chrome.storage.local.get({ geminiKey: "" }, (d) => resolve(d.geminiKey || "")); });
}

/* ------------------------------ Wire buttons ----------------------------- */
function wireButtons() {
  wireSettings();

  els.btnUseClipboard?.addEventListener("click", async () => {
    try {
      const clip = await navigator.clipboard.readText();
      if (clip && clip.trim()) { els.input.value = clip.trim(); flashStatus("Filled from clipboard.", false); }
      else { flashStatus("Clipboard is empty.", true); }
    } catch { flashStatus("Clipboard read blocked. Paste manually.", true); }
  });

  els.btnSummarize.addEventListener("click", async () => {
    const text = getInput(); if (!text) return;
    setStatus("Summarizing...");
    try {
      const mods = getModifiers();
      const summary = await summarizeText(text, mods);
      const cleaned = removeLeadingPreface(summary);
      const html = `
        <div class="space-y-2">
          <div class="text-xs text-emerald-700 bg-emerald-100 inline-block px-2 py-0.5 rounded">Summary</div>
          <p class="leading-relaxed whitespace-pre-wrap">${escapeHtml(cleaned)}</p>
        </div>`;
      setOutputHtml(html);
      currentState = { type: "summary", inputText: text, outputHtml: html };
    } catch (e) {
      setOutputHtml(`<div class="text-red-600">${escapeHtml(String(e))}</div>`);
    } finally { clearStatus(); }
  });

  els.btnExplain.addEventListener("click", async () => {
    const text = getInput(); if (!text) return;
    setStatus("Explaining...");
    try {
      const mods = getModifiers();
      const explanation = await explainText(text, mods);
      const cleaned = removeLeadingPreface(explanation);
      const html = `
        <div class="space-y-2">
          <div class="text-xs text-emerald-700 bg-emerald-100 inline-block px-2 py-0.5 rounded">Explanation</div>
          <p class="leading-relaxed whitespace-pre-wrap">${escapeHtml(cleaned)}</p>
        </div>`;
      setOutputHtml(html);
      currentState = { type: "explanation", inputText: text, outputHtml: html };
    } catch (e) {
      setOutputHtml(`<div class="text-red-600">${escapeHtml(String(e))}</div>`);
    } finally { clearStatus(); }
  });

  els.btnQuiz.addEventListener("click", async () => {
    const text = getInput(); if (!text) return;
    setStatus("Generating quiz...");
    try {
      const quiz = await quizText(text);
      const html = renderQuizHtml(quiz);
      setOutputHtml(html); attachQuizHandlers(quiz);
      currentState = { type: "quiz", inputText: text, quizData: quiz };
    } catch (e) {
      setOutputHtml(`<div class="text-red-600">${escapeHtml(String(e))}</div>`);
    } finally { clearStatus(); }
  });

  els.btnSave.addEventListener("click", async () => {
    if (!currentState) return flashStatus("Nothing to save yet.", true);
    const notes = await getNotes();
    notes.unshift({ id: Date.now(), ts: new Date().toISOString(), ...currentState });
    await chrome.storage.local.set({ notes });
    flashStatus("Saved.", false);
  });

  els.btnLoad.addEventListener("click", showSavedList);
}

/* --------------------------- Modifiers and toggle ------------------------- */
function wireModifiersToggle() {
  els.btnToggleMods?.addEventListener("click", () => {
    const isHidden = els.modifiersPanel?.classList.contains("hidden");
    els.modifiersPanel?.classList.toggle("hidden", !isHidden);
    if (els.btnToggleMods) els.btnToggleMods.textContent = isHidden ? "Hide" : "Show";
  });
}
function getModifiers() {
  return {
    tone: els.modTone?.value || "Neutral",
    depth: els.modDepth?.value || "Standard",
    focus: els.modFocus?.value || "Facts",
    audience: els.modAudience?.value || "General",
    format: els.modFormat?.value || "Bullets",
  };
}

/* ---------------- Prompt build + preface removal for clean outputs -------- */
function buildPrompt(base, taskVerb, userText, mods) {
  const constraints =
`Follow these constraints exactly:
- Tone: ${mods.tone}
- Depth: ${mods.depth}
- Focus: ${mods.focus}
- Audience: ${mods.audience}
- Format: ${mods.format}
Hard rules:
- Do NOT include any preface/meta lines like "Here’s a breakdown", "In summary", "The following", "Overview:".
- Output only the requested content in the chosen format (no intro/outro sentences).
- Keep factual accuracy; no hallucinations or added facts.`;

  return `${base}

Now ${taskVerb} the text according to the constraints below.
${constraints}

TEXT:
${userText}`;
}
function removeLeadingPreface(text) {
  // Remove up to two leading meta lines commonly produced by models
  const pattern = /^(?:\s*(?:here(?:'|’)s|here is|in summary|summary:|the following|overview:).*\n){0,2}/i;
  return text.replace(pattern, "");
}

/* --------------------------------- Helpers -------------------------------- */
function getInput(){ const t=(els.input.value||"").trim(); if(!t) flashStatus("Please select/paste text or use the clipboard.", true); return t; }
function setStatus(msg){ els.status.textContent = msg; }
function clearStatus(){ els.status.textContent = ""; }
function flashStatus(msg,isError=false){ els.status.textContent=msg; els.status.className=isError?"text-xs text-red-600":"text-xs text-emerald-700"; setTimeout(()=>{ els.status.textContent=""; els.status.className="text-xs text-slate-500"; },1200); }
function setOutputHtml(html){ els.output.innerHTML = html; }
function escapeHtml(s){ return String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }

/* ----------------------------- Gemini integration ------------------------- */
// Auto-detect and cache a compatible model for your key via ListModels
const PREFERRED_MODEL_IDS = ["gemini-1.5-flash","gemini-1.5-flash-8b","gemini-2.0-flash","gemini-1.5-pro"];
const API_VERSIONS = ["v1","v1beta"];

function loadResolvedModel(){ return new Promise(r=>chrome.storage.local.get({geminiResolved:null},d=>r(d.geminiResolved))); }
function saveResolvedModel(o){ return new Promise(r=>chrome.storage.local.set({geminiResolved:o},()=>r())); }
function clearResolvedModel(){ return new Promise(r=>chrome.storage.local.remove("geminiResolved",()=>r())); }

async function ensureGeminiKeyOrAsk(){
  const key = await getGeminiKey();
  if(!key){ showSettings(true); throw new Error("Please open Settings and save your Gemini API key."); }
  return key;
}

async function listModels(apiKey, ver){
  const url=`https://generativelanguage.googleapis.com/${ver}/models?key=${encodeURIComponent(apiKey)}`;
  const res=await fetch(url);
  if(!res.ok) throw new Error(`ListModels HTTP ${res.status}`);
  const data=await res.json();
  return data?.models??[];
}

function chooseBestModel(models){
  const supported=models
    .filter(m=>Array.isArray(m?.supportedGenerationMethods)&&m.supportedGenerationMethods.includes("generateContent"))
    .map(m=>(m.name||"").split("/").pop())
    .filter(Boolean);
  for(const pref of PREFERRED_MODEL_IDS){
    const hit=supported.find(id=>id.startsWith(pref));
    if(hit) return hit;
  }
  return supported[0]||null;
}

async function discoverModelAndVersion(apiKey){
  for(const ver of API_VERSIONS){
    try{
      const models=await listModels(apiKey, ver);
      const chosen=chooseBestModel(models);
      if(chosen){
        const resolved={version:ver, modelId:chosen, ts:Date.now()};
        await saveResolvedModel(resolved);
        return resolved;
      }
    }catch{}
  }
  throw new Error("Could not discover a compatible Gemini model for your key. Check AI Studio model access.");
}

async function geminiCall(apiKey, promptText){
  let resolved=await loadResolvedModel();
  if(!resolved) resolved=await discoverModelAndVersion(apiKey);

  for(let attempt=0; attempt<2; attempt++){
    const {version, modelId}=resolved;
    const url=`https://generativelanguage.googleapis.com/${version}/models/${encodeURIComponent(modelId)}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const res=await fetch(url,{
      method:"POST",
      headers:{"Content-Type":"application/json"},
      body:JSON.stringify({ contents:[{ role:"user", parts:[{ text: promptText }]}] })
    });

    if(res.ok){
      const data=await res.json();
      const text=data?.candidates?.[0]?.content?.parts?.[0]?.text ?? "";
      if(!text) throw new Error("Empty response from Gemini");
      return text;
    }

    let detail=""; try{ const e=await res.json(); detail=e?.error?.message||""; }catch{}
    if(res.status===404){
      await clearResolvedModel(); // rediscover once
      resolved=await discoverModelAndVersion(apiKey);
      continue;
    }
    throw new Error(`Gemini HTTP ${res.status}${detail? " — "+detail:""}`);
  }
  throw new Error("No compatible Gemini model found for your key. Verify access in AI Studio and try again.");
}

/* ----------------------- Task-specific prompt builders -------------------- */
async function summarizeText(userText, mods){
  const key=await ensureGeminiKeyOrAsk();
  const prompt=buildPrompt(BASE_SUMMARY_PROMPT, "summarize", userText, mods);
  return await geminiCall(key, prompt);
}
async function explainText(userText, mods){
  const key=await ensureGeminiKeyOrAsk();
  const prompt=buildPrompt(BASE_EXPLAIN_PROMPT, "explain", userText, mods);
  return await geminiCall(key, prompt);
}

// Quiz helpers
function extractJsonArray(text){
  const fenced=text.match(/```json\s*([\s\S]*?)```/i);
  if(fenced?.[1]) return JSON.parse(fenced[1]);
  const s=text.indexOf("["); const e=text.lastIndexOf("]");
  if(s!==-1 && e!==-1 && e>s) return JSON.parse(text.slice(s,e+1));
  return JSON.parse(text);
}
async function quizText(userText){
  const key=await ensureGeminiKeyOrAsk();
  const prompt =
    "Create 5 multiple-choice questions (A–D) based on the text. " +
    "Return ONLY valid JSON array (no extra text) in this exact shape:\n" +
    '[{"question":"...", "options":["A","B","C","D"], "answerIndex":0}, ...]\n' +
    "TEXT:\n" + userText;

  const raw=await geminiCall(key, prompt);
  const arr=extractJsonArray(raw);
  if(!Array.isArray(arr)||arr.length<1) throw new Error("Quiz: invalid JSON array.");
  return arr.map((q,i)=>{
    if(typeof q?.question!=="string") throw new Error(`Quiz item ${i+1}: missing question.`);
    if(!Array.isArray(q?.options)||q.options.length!==4) throw new Error(`Quiz item ${i+1}: options must have 4 items.`);
    if(typeof q?.answerIndex!=="number"||q.answerIndex<0||q.answerIndex>3) throw new Error(`Quiz item ${i+1}: invalid answerIndex.`);
    return q;
  });
}

/* --------------------------------- Quiz UI -------------------------------- */
function renderQuizHtml(quiz){
  const items=quiz.map((q,i)=>{
    const opts=q.options.map((opt,j)=>{
      const name=`q${i}`;
      return `<li><label class="flex items-center gap-2 cursor-pointer">
        <input type="radio" name="${name}" value="${j}" data-q="${i}" class="h-4 w-4">
        <span>${escapeHtml(String(opt))}</span>
      </label></li>`;
    }).join("");
    return `<div class="mb-3 border-b border-slate-200 pb-3">
      <div class="font-medium mb-1">${i+1}. ${escapeHtml(q.question)}</div>
      <ul class="space-y-1">${opts}</ul>
      <div class="mt-2 text-xs hidden" id="ans-${i}"></div>
    </div>`;
  }).join("");
  return `<div>
    <div class="text-xs text-emerald-700 bg-emerald-100 inline-block px-2 py-0.5 rounded mb-2">Quiz (5)</div>
    ${items}
  </div>`;
}
function attachQuizHandlers(quiz){
  els.output.querySelectorAll('input[type="radio"][name^="q"]').forEach(input=>{
    input.addEventListener("change",(e)=>{
      const i=Number(e.target.getAttribute("data-q"));
      const selected=Number(e.target.value);
      const correct=quiz[i].answerIndex;
      const ansEl=els.output.querySelector(`#ans-${i}`);
      if(!ansEl) return;
      const ok=selected===correct;
      ansEl.classList.remove("hidden");
      ansEl.className=`mt-2 text-xs ${ok? "text-emerald-700":"text-red-600"}`;
      ansEl.textContent= ok ? "Correct!" : `Correct answer: ${String.fromCharCode(65+correct)} (${quiz[i].options[correct]})`;
      els.output.querySelectorAll(`input[name="q${i}"]`).forEach(r=>r.disabled=true);
    });
  });
}

/* --------------------------------- Storage -------------------------------- */
function getNotes(){ return new Promise(resolve=>chrome.storage.local.get({notes:[]},d=>resolve(d.notes))); }

/* ------------------------------ Saved list UI ----------------------------- */
async function showSavedList(){
  const notes=await getNotes();
  if(!notes.length){ setOutputHtml(`<p class="text-slate-500">No saved items yet.</p>`); return; }
  const items=notes.map(n=>{
    const label=n.type==="quiz"?"Quiz":n.type==="summary"?"Summary":"Explanation";
    const when=new Date(n.id).toLocaleString();
    return `<li class="border border-slate-200 rounded p-2 mb-2">
      <div class="flex items-center justify-between">
        <div class="text-xs text-slate-500">${escapeHtml(when)}</div>
        <span class="text-[10px] px-2 py-0.5 rounded bg-emerald-100 text-emerald-700">${label}</span>
      </div>
      <div class="mt-1 text-sm text-slate-700">${escapeHtml((n.inputText||"").slice(0,140))}${(n.inputText||"").length>140?"...":""}</div>
      <div class="mt-2 flex gap-2">
        <button class="px-2 py-1 rounded text-xs bg-slate-200 hover:bg-slate-300" data-action="view" data-id="${n.id}">View</button>
        <button class="px-2 py-1 rounded text-xs bg-red-600 hover:bg-red-700 text-white" data-action="delete" data-id="${n.id}">Delete</button>
      </div>
    </li>`;
  }).join("");
  setOutputHtml(`<ul>${items}</ul>`);
  els.output.querySelectorAll("button[data-action]").forEach(btn=>{
    btn.addEventListener("click", async ()=>{
      const id=Number(btn.getAttribute("data-id"));
      const action=btn.getAttribute("data-action");
      const notes=await getNotes();
      const item=notes.find(n=>n.id===id);
      if(!item) return;
      if(action==="view"){
        if(item.type==="quiz"){
          const html=renderQuizHtml(item.quizData);
          setOutputHtml(withBackBar(html)); attachQuizHandlers(item.quizData);
        }else{
          setOutputHtml(withBackBar(item.outputHtml || "<p>Empty</p>"));
        }
        attachBackHandler();
      }else if(action==="delete"){
        const updated=notes.filter(n=>n.id!==id);
        await chrome.storage.local.set({notes:updated});
        flashStatus("Deleted.", false);
        showSavedList();
      }
    });
  });
}
function withBackBar(innerHtml){
  return `<div class="mb-2">
    <button id="btnBackToList" class="text-xs text-blue-600 hover:underline" type="button">&larr; Back to saved list</button>
  </div>${innerHtml}`;
}
function attachBackHandler(){
  const backBtn=document.getElementById("btnBackToList");
  if(backBtn) backBtn.addEventListener("click", showSavedList);
}