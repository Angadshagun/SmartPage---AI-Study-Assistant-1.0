// File: background.js
// Minimal background service worker for MV3.
// We keep it simple now; expand later if needed.
chrome.runtime.onInstalled.addListener(() => {
  console.log("SmartPage installed and background ready.");
});