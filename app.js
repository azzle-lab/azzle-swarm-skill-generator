import { MODE_CATALOG } from "./src/contracts.js";
import { generateSkillPackage } from "./src/generator.js";
import { buildZip } from "./src/zip.js";

const form = document.getElementById("swarm-form");
const modesGrid = document.getElementById("modes-grid");
const fileTabs = document.getElementById("fileTabs");
const codePreview = document.getElementById("codePreview");
const activeFilePath = document.getElementById("activeFilePath");
const activeFileSize = document.getElementById("activeFileSize");
const fileCount = document.getElementById("fileCount");
const toastEl = document.getElementById("toast");

let currentPkg = null;
let selectedPath = "README.md";
let toastTimer = null;

function showToast(msg) {
  toastEl.textContent = msg;
  toastEl.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove("show"), 2200);
}

function renderModes() {
  modesGrid.innerHTML = "";
  for (const m of MODE_CATALOG) {
    const label = document.createElement("label");
    label.className = "mode-chip" + (m.defaultEnabled ? " active" : "");
    const input = document.createElement("input");
    input.type = "checkbox";
    input.name = "modes";
    input.value = m.id;
    input.checked = Boolean(m.defaultEnabled);
    input.addEventListener("change", () => {
      label.classList.toggle("active", input.checked);
      recompute();
    });
    const textWrap = document.createElement("span");
    label.title = m.summary + " (" + m.cliSubcommands + ")";
    textWrap.innerHTML = '<span class="mode-name">' + m.id + '</span><span class="mode-desc">' + m.summary + '</span>';
    label.append(input, textWrap);
    modesGrid.append(label);
  }
}

function readFormConfig() {
  const checkedModes = Array.from(form.querySelectorAll('input[name="modes"]:checked')).map((el) => el.value);
  return {
    masterTask: document.getElementById("masterTask").value,
    workerCount: Number(document.getElementById("workerCount").value),
    usdcPerAgent: Number(document.getElementById("usdcPerAgent").value),
    ethPerAgent: Number(document.getElementById("ethPerAgent").value),
    submitMinutes: Number(document.getElementById("submitMinutes").value),
    pickWindowMinutes: Number(document.getElementById("pickWindowMinutes").value),
    coordinationChannel: document.getElementById("coordinationChannel").value,
    modes: checkedModes.length ? checkedModes : ["Bounty"]
  };
}

function recompute() {
  currentPkg = generateSkillPackage(readFormConfig());
  const c = currentPkg.config;

  document.getElementById("totalAgentsHint").textContent = String(c.totalAgents);
  document.getElementById("metricAgents").textContent = c.totalAgents + " agents";
  document.getElementById("metricBreakdown").textContent = "1 boss + " + c.workerCount + " workers";
  document.getElementById("metricUsdc").textContent = "$" + c.totalUsdc.toFixed(c.totalUsdc < 0.01 ? 4 : 2);
  document.getElementById("metricUsdcSub").textContent = c.totalUsdcUsd6.toLocaleString("en-US") + " usd6";
  document.getElementById("metricEth").textContent = Number(c.totalEth).toFixed(5).replace(/0+$/, "").replace(/\.$/, "") + " ETH";
  document.getElementById("metricEthSub").textContent = c.ethPerAgent + " ETH / agent";
  fileCount.textContent = String(currentPkg.files.length);

  renderTabs();
}

function renderTabs() {
  fileTabs.innerHTML = "";
  const exists = currentPkg.files.some((f) => f.path === selectedPath);
  if (!exists) selectedPath = currentPkg.files[0].path;

  for (const file of currentPkg.files) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "file-tab" + (file.path === selectedPath ? " active" : "");
    btn.textContent = file.path;
    btn.addEventListener("click", () => {
      selectedPath = file.path;
      renderTabs();
    });
    fileTabs.append(btn);
  }

  const active = currentPkg.files.find((f) => f.path === selectedPath);
  activeFilePath.textContent = active.path;
  activeFileSize.textContent = new TextEncoder().encode(active.content).length.toLocaleString("en-US") + " B";
  codePreview.textContent = active.content;
}

document.getElementById("downloadZipBtn").addEventListener("click", () => {
  if (!currentPkg) return;
  const slug = currentPkg.config.swarmSlug;
  const prefixed = currentPkg.files.map((f) => ({
    path: slug + "/" + f.path,
    content: f.content,
    executable: f.executable
  }));
  const bytes = buildZip(prefixed);
  const blob = new Blob([bytes], { type: "application/zip" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = slug + "-skill-package.zip";
  document.body.append(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
  showToast("Downloaded " + a.download);
});

document.getElementById("copyFileBtn").addEventListener("click", async () => {
  const active = currentPkg?.files.find((f) => f.path === selectedPath);
  if (!active) return;
  await navigator.clipboard.writeText(active.content);
  showToast("Copied " + active.path);
});

document.getElementById("copyAllBtn").addEventListener("click", async () => {
  const cmd = [
    "./scripts/01-gen-wallets.sh",
    "FUNDER_KEY_FILE=/path/to/funder.key ./scripts/02-fund-swarm.sh --dry-run",
    "FUNDER_KEY_FILE=/path/to/funder.key ./scripts/02-fund-swarm.sh",
    "./scripts/check-status.sh"
  ].join("\n");
  await navigator.clipboard.writeText(cmd);
  showToast("Copied launch commands");
});

form.addEventListener("input", recompute);
renderModes();
recompute();
