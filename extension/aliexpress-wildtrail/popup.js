const $ = (id) => document.getElementById(id);
const PROGRESS = "wt_progress";

function show(p) {
  const box = $("status");
  box.className = p?.state === "error" ? "error" : p?.state === "done" ? "done" : "";
  box.textContent = p?.message || "Prêt.";
  const running = p?.state === "running";
  $("start").disabled = running;
  $("force").disabled = running;
}

async function load() {
  const cfg = await chrome.storage.local.get(["site", "key", PROGRESS]);
  if (cfg.site) $("site").value = cfg.site;
  if (cfg.key) $("key").value = cfg.key;
  show(cfg[PROGRESS]);
}

function cleanSite() {
  const raw = $("site").value.trim().replace(/\/+$/, "");
  const url = new URL(raw); // lève une erreur si l'adresse est invalide
  if (url.protocol !== "https:" && url.hostname !== "localhost") throw new Error("L'adresse doit commencer par https://");
  return url.origin;
}

$("save").addEventListener("click", async () => {
  try {
    await chrome.storage.local.set({ site: cleanSite(), key: $("key").value.trim() });
    $("status").className = "done";
    $("status").textContent = "Enregistré.";
  } catch (err) {
    $("status").className = "error";
    $("status").textContent = err.message;
  }
});

function start(force) {
  $("save").click();
  setTimeout(() => chrome.runtime.sendMessage({ type: "startImport", limit: Number($("limit").value), force }), 150);
}
$("start").addEventListener("click", () => start(false));
$("force").addEventListener("click", () => start(true));

chrome.storage.onChanged.addListener((changes) => changes[PROGRESS] && show(changes[PROGRESS].newValue));
load();
