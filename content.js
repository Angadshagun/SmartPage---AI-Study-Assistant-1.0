// File: content.js
// Responds with the user's current text selection.
chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg && msg.type === "GET_SELECTION") {
    try {
      const text = window.getSelection ? window.getSelection().toString() : "";
      sendResponse({ ok: true, text: (text || "").trim() });
    } catch (err) {
      sendResponse({ ok: false, error: String(err) });
    }
  }
  return false;
});