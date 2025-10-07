// File: content.js
// Runs in the context of every webpage (except restricted pages).
// Listens for a request from the popup and returns the user's selected text.
chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg && msg.type === "GET_SELECTION") {
    try {
      const text = window.getSelection ? window.getSelection().toString() : "";
      sendResponse({ ok: true, text: (text || "").trim() });
    } catch (err) {
      sendResponse({ ok: false, error: String(err) });
    }
  }
  // We respond synchronously, so return false.
  return false;
});