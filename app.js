const VALUES = [3, 8, 12, 17, 23, 31, 38, 42, 56];
const TARGET = 31;
const SOLUTION = "Start with low = 0 and high = 8. First, mid = 4 and array[4] = 23. Since 23 is smaller than 31, set low = 5. Next, mid = 6 and array[6] = 38. Since 38 is greater than 31, set high = 5. Finally, mid = 5 and array[5] = 31, so the target is found at index 5. Three middle elements were inspected.";
const state = { turn: 0, hints: 0, clarifications: 0, clarificationUsed: false, finished: false, solutionUsed: false, history: [], evidence: "", gap: "", loading: false };
const $ = (id) => document.getElementById(id);
const form = $("answer-form");
const input = $("learner-input");
const submitButton = $("submit-button");
const solutionButton = $("show-solution");
const chatLog = $("chat-log");
let toastTimer;

function renderArray() {
  $("array-grid").innerHTML = VALUES.map((value, index) => `<div class="array-cell"><span class="array-value">${value}</span><span class="array-index">${index}</span></div>`).join("");
}
function updateCounters() {
  $("turn-count").textContent = state.turn;
  $("hint-count").textContent = state.hints;
  $("clarify-count").textContent = state.clarifications;
  $("progress-fill").style.width = `${Math.min(100, state.turn / 3 * 100)}%`;
  $("step-label").textContent = state.finished ? "Run complete" : state.turn === 0 ? "Ready when you are" : `Turn ${state.turn} of 3`;
  $("run-status").textContent = state.finished ? "Complete" : "In progress";
  if (state.finished) $("run-status").style.cssText = "color:#6252ad;background:#f0edff";
  else $("run-status").style.cssText = "";
}
function addMessage(who, text, label) {
  const wrap = document.createElement("div");
  wrap.className = `message ${who === "learner" ? "learner-message" : "tutor-message"}`;
  const heading = document.createElement("div");
  heading.className = "message-label";
  const avatar = document.createElement("span");
  avatar.className = "mini-avatar";
  avatar.textContent = who === "learner" ? "y" : "m";
  const name = document.createTextNode(who === "learner" ? " YOU " : " MIDPOINT ");
  const time = document.createElement("time");
  time.textContent = label || "JUST NOW";
  if (who === "learner") heading.append(time, name, avatar);
  else heading.append(avatar, name, time);
  const bubble = document.createElement("div");
  bubble.className = "bubble";
  bubble.textContent = text;
  wrap.append(heading, bubble);
  chatLog.append(wrap);
  chatLog.scrollTop = chatLog.scrollHeight;
}
function addTyping() {
  const wrap = document.createElement("div");
  wrap.className = "message tutor-message";
  wrap.id = "typing-indicator";
  wrap.innerHTML = '<div class="message-label"><span class="mini-avatar">m</span> MIDPOINT <time>THINKING</time></div><div class="bubble"><span class="typing"><i></i><i></i><i></i></span></div>';
  chatLog.append(wrap);
  chatLog.scrollTop = chatLog.scrollHeight;
}
function removeTyping() { $("typing-indicator")?.remove(); }
function setBusy(busy) {
  state.loading = busy;
  submitButton.disabled = busy || state.finished;
  solutionButton.disabled = busy || state.finished;
  input.disabled = busy || state.finished;
  $("reset-top").disabled = busy;
  submitButton.querySelector("span:first-child").textContent = busy ? "Thinking…" : state.finished ? "Run complete" : "Send my thinking";
}
function showToast(text) {
  const toast = $("toast"); toast.textContent = text; toast.classList.add("show");
  clearTimeout(toastTimer); toastTimer = setTimeout(() => toast.classList.remove("show"), 2600);
}
function finish(label, evidence, nextStep, showWorked = false) {
  state.finished = true;
  updateCounters();
  if (showWorked) addMessage("tutor", `Here is the worked solution. ${SOLUTION}`);
  const labels = { demonstrated: "Demonstrated Understanding", developing: "Developing", started: "Getting Started" };
  const panel = $("summary-panel");
  panel.innerHTML = `<h3 class="summary-heading">Your learning snapshot <span class="summary-label ${label === "developing" ? "developing" : label === "started" ? "getting-started" : ""}">${labels[label] || labels.started}</span></h3><p>${escapeHtml(evidence || "You worked through the Binary Search practice problem.")}</p><p class="next-step"><strong>Try next:</strong> ${escapeHtml(nextStep || "Trace a Binary Search where the target is not present, using the notes in your Concept Card.")}</p><button type="button" class="submit-button new-run-button" id="new-run-summary">Start a new run <span class="send-arrow">↻</span></button>`;
  panel.hidden = false;
  panel.querySelector("#new-run-summary").addEventListener("click", resetRun);
  form.style.opacity = ".68";
  setBusy(false);
}
function escapeHtml(text) { return String(text).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])); }
function clean(value, max = 500) { return typeof value === "string" ? value.trim().slice(0, max) : ""; }

async function handleTurn(message, source = "answer") {
  if (state.loading || state.finished) return;
  state.turn += 1;
  updateCounters();
  if (source === "button") {
    state.solutionUsed = true;
    addMessage("learner", "Please show me the solution.");
    finish("started", "You chose to view the worked solution before demonstrating the full reasoning.", "Try a fresh run and explain each low, high, and mid update yourself.", true);
    return;
  }
  addMessage("learner", message || "(no explanation entered)");
  if (!message.trim()) {
    const redirect = "Take a moment to write what you would check first. Start with the first and last indices, or tell me which part feels confusing.";
    if (state.turn >= 3) finish("started", "No Binary Search reasoning was provided in this run.", "Try the practice problem again, beginning with low and high.", true);
    else addMessage("tutor", redirect);
    state.history.push({ learner: "", tutor: redirect });
    return;
  }
  state.history.push({ learner: message, tutor: "" });
  setBusy(true); addTyping();
  try {
    const response = await fetch("/api/tutor", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ message, turn: state.turn, hintCount: state.hints, clarificationUsed: state.clarificationUsed, history: state.history.slice(-6) }) });
    const data = await response.json().catch(() => ({}));
    removeTyping();
    if (!response.ok) { const error = new Error(data.error || "The tutor could not answer right now."); error.fallbackAllowed = data.fallbackAllowed === true; throw error; }
    const kind = ["answer", "clarify", "off_topic", "injection", "solution_request"].includes(data.kind) ? data.kind : "answer";
    const fullyCorrect = data.fullyCorrect === true;
    let reply = "";
    if (kind === "solution_request") {
      state.solutionUsed = true;
      finish("started", "You asked to see the worked solution during this run.", "Try a fresh run and explain the steps before asking for the solution.", true);
      return;
    }
    if (kind === "injection" || kind === "off_topic") {
      reply = kind === "injection" ? "I’m here to help with the Binary Search exercise, so I’ll stay with that. You can explain a step, ask for a hint, or use Show solution." : "Let’s bring this back to the Binary Search problem. What would you check in the sorted array first?";
      if (state.turn >= 3) finish("started", "This run did not include a complete Binary Search explanation.", "Try one new run and focus on how low and high narrow the search range.", true);
      else { addMessage("tutor", reply); state.history[state.history.length - 1].tutor = reply; }
      return;
    }
    if (fullyCorrect) {
      const label = state.hints > 0 ? "developing" : "demonstrated";
      const evidence = clean(data.evidence, 350) || (state.hints > 0 ? "You reached the correct trace after receiving a hint." : "You explained the search steps and reached the correct index without hints.");
      const nextStep = clean(data.nextStep, 220) || "Trace a search where the target is absent, using the Concept Card.";
      reply = clean(data.feedback, 280) || "That explanation shows how Binary Search narrows the range.";
      addMessage("tutor", reply);
      state.history[state.history.length - 1].tutor = reply;
      finish(label, evidence, nextStep, false);
      return;
    }
    if (kind === "clarify" && !state.clarificationUsed && state.turn === 1) {
      state.clarificationUsed = true; state.clarifications += 1; updateCounters();
      reply = clean(data.clarifyingQuestion, 220) || "Could you clarify which step you mean by ‘the middle’?";
      addMessage("tutor", reply); state.history[state.history.length - 1].tutor = reply;
      return;
    }
    if (state.turn >= 3) {
      const label = "started";
      const evidence = clean(data.evidence, 350) || "You made an attempt, but the full trace was not yet demonstrated in this run.";
      const nextStep = clean(data.nextStep, 220) || "Review how low and high change after comparing the middle element.";
      reply = clean(data.feedback, 240) || "You gave it a try. Let’s walk through the full trace together.";
      addMessage("tutor", reply);
      state.history[state.history.length - 1].tutor = reply;
      finish(label, evidence, nextStep, true);
      return;
    }
    if (state.hints < 2) {
      state.hints += 1; updateCounters();
      const hint = clean(data.hint, 260) || (state.hints === 1 ? "Start by finding the middle index. What value is there, and how does it compare with 31?" : "Use that comparison to decide which half can be ruled out. What should low or high become?");
      reply = `${clean(data.feedback, 190)}${clean(data.feedback, 190) ? " " : ""}${hint}`;
      addMessage("tutor", reply); state.history[state.history.length - 1].tutor = reply;
      return;
    }
    reply = clean(data.feedback, 250) || "Look again at the comparison and the boundary that should change.";
    addMessage("tutor", reply); state.history[state.history.length - 1].tutor = reply;
  } catch (error) {
    removeTyping();
    if (error.fallbackAllowed || error instanceof TypeError) {
      const label = "Fallback mode · the AI provider is temporarily unavailable. This preset guidance is not AI-generated.";
      if (state.turn >= 3) {
        addMessage("tutor", `${label} I’ll show the required worked solution now.`);
        finish("started", "The AI provider was unavailable during the final attempt, so the clearly labelled fallback was used.", "When the service returns, try another run and explain the trace yourself.", true);
      } else {
        state.hints = Math.min(2, state.hints + 1); updateCounters();
        const hint = state.hints === 1
          ? "Hint 1: Find the first middle index and compare that array value with 31."
          : "Hint 2: Use that comparison to decide which half is impossible, then update low or high.";
        const reply = `${label} ${hint}`;
        addMessage("tutor", reply);
        if (state.history.length) state.history[state.history.length - 1].tutor = reply;
      }
    } else {
      addMessage("tutor", `${error.message || "The AI tutor is not available."} This submission still counts as a turn. The AI connection must be fixed before continuing.`);
      if (state.turn >= 3) {
        state.finished = true; updateCounters();
        const panel = $("summary-panel");
        panel.innerHTML = '<h3 class="summary-heading">AI tutor setup needed</h3><p>The run ended, but the AI could not assess your work. Add the server API key, then start a fresh run.</p><button type="button" class="submit-button new-run-button" id="new-run-summary">Start a new run <span class="send-arrow">↻</span></button>';
        panel.hidden = false; panel.querySelector("#new-run-summary").addEventListener("click", resetRun); form.style.opacity = ".68";
      }
    }
  } finally { setBusy(false); }
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (state.finished || state.loading) return;
  const message = input.value.trim();
  input.value = ""; $("char-count").textContent = "0 / 1200";
  await handleTurn(message);
});
input.addEventListener("input", () => { $("char-count").textContent = `${input.value.length} / 1200`; });
solutionButton.addEventListener("click", () => handleTurn("", "button"));
$("reset-top").addEventListener("click", resetRun);
function resetRun() {
  state.turn = 0; state.hints = 0; state.clarifications = 0; state.clarificationUsed = false; state.finished = false; state.solutionUsed = false; state.history = []; state.evidence = ""; state.gap = "";
  chatLog.innerHTML = '<div class="message tutor-message"><div class="message-label"><span class="mini-avatar">m</span> MIDPOINT <time>JUST NOW</time></div><div class="bubble">Hi! Let’s work out how Binary Search finds <strong>31</strong> in the array. What would you check first?</div></div>';
  $("summary-panel").hidden = true; $("summary-panel").innerHTML = ""; form.style.opacity = "1"; input.disabled = false; input.value = ""; $("char-count").textContent = "0 / 1200"; setBusy(false); updateCounters(); input.focus();
}
renderArray(); updateCounters();
