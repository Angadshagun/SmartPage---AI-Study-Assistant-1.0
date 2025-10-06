// logic for buttons & API calls
document.getElementById("summarizeBtn").addEventListener("click", summarizeText);
document.getElementById("explainBtn").addEventListener("click", explainText);
document.getElementById("quizBtn").addEventListener("click", quizText);

async function summarizeText() {
  const input = document.getElementById("inputText").value;
  const response = await fetch("https://chromeai.googleapis.com/summarizer", {
    method: "POST",
    headers: {"Content-Type": "application/json"},
    body: JSON.stringify({text: input})
  });
  const data = await response.json();
  document.getElementById("output").innerText = data.summary;
}

async function explainText() {
  const input = document.getElementById("inputText").value;
  const prompt = `Explain the following text in simple words:\n"${input}"`;
  const response = await fetch("https://chromeai.googleapis.com/prompt", {
    method: "POST",
    headers: {"Content-Type": "application/json"},
    body: JSON.stringify({prompt})
  });
  const data = await response.json();
  document.getElementById("output").innerText = data.output;
}

async function quizText() {
  const input = document.getElementById("inputText").value;
  const prompt = `Create 3 quiz questions based on:\n"${input}"`;
  const response = await fetch("https://chromeai.googleapis.com/prompt", {
    method: "POST",
    headers: {"Content-Type": "application/json"},
    body: JSON.stringify({prompt})
  });
  const data = await response.json();
  document.getElementById("output").innerText = data.output;
}
