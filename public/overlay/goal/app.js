import { vlrConnect, vlrPreview, vlrFormat } from "/shared/ws.js";

vlrPreview();

const goalEl   = document.getElementById("goal");
const labelEl  = document.getElementById("goal-label");
const curEl    = document.getElementById("goal-current");
const tgtEl    = document.getElementById("goal-target");
const unitEl   = document.getElementById("goal-unit");
const fillEl   = document.getElementById("goal-fill");
const pctEl    = document.getElementById("goal-pct");
const statusEl = document.getElementById("goal-status");

vlrConnect({
  onEvent: (msg) => {
    if (msg.goal) applyGoal(msg.goal);
    else if (msg.type === "goal_config") applyGoal(msg.goal);
  },
});

function applyGoal(goal) {
  if (!goal) return;
  labelEl.textContent = goal.label || "STREAM GOAL";
  curEl.textContent   = vlrFormat(goal.current);
  tgtEl.textContent   = vlrFormat(goal.target);
  unitEl.textContent  = goal.type === "likes" ? "♥" : "💎";

  const pct = Math.round((goal.ratio || 0) * 100);
  fillEl.style.width = pct + "%";
  pctEl.textContent  = pct + "%";

  if (goal.complete) {
    goalEl.classList.add("complete");
    statusEl.textContent = "Goal complete";
  } else {
    goalEl.classList.remove("complete");
    statusEl.textContent = goal.target > 0 ? "Locked in" : "No goal set";
  }
}
