// Orchestration de l'import : liste des commandes → une page de détail par commande → envoi au site.
const PROGRESS = "wt_progress";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const store = chrome.storage.local;

async function setProgress(patch) {
  const current = (await store.get(PROGRESS))[PROGRESS] || {};
  await store.set({ [PROGRESS]: { ...current, ...patch, at: Date.now() } });
}

function waitComplete(tabId, timeout = 30000) {
  return new Promise((resolve) => {
    const timer = setTimeout(() => done(false), timeout);
    function done(ok) {
      clearTimeout(timer);
      chrome.tabs.onUpdated.removeListener(listener);
      resolve(ok);
    }
    function listener(id, info) {
      if (id === tabId && info.status === "complete") done(true);
    }
    chrome.tabs.onUpdated.addListener(listener);
    chrome.tabs.get(tabId).then((t) => t.status === "complete" && done(true));
  });
}

async function run(tabId, func, args = []) {
  await chrome.scripting.executeScript({ target: { tabId }, files: ["extract.js"] });
  const [res] = await chrome.scripting.executeScript({ target: { tabId }, func, args });
  return res?.result;
}

const scrollAll = (limit) => window.__wtExtract.scrollAll(limit);
const readDetail = () => window.__wtExtract.detail();

async function readOrder(origin, id) {
  const tab = await chrome.tabs.create({ url: `${origin}/p/order/detail.html?orderId=${id}`, active: false });
  try {
    await waitComplete(tab.id);
    return await run(tab.id, readDetail);
  } finally {
    await chrome.tabs.remove(tab.id).catch(() => {});
  }
}

async function post(site, key, body) {
  const res = await fetch(`${site}/api/profit/import`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-import-key": key },
    body: JSON.stringify(body),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(res.status === 401 ? "Clé refusée : recrée-la dans Admin → Rentabilité." : json.error || `Erreur ${res.status}`);
  return json;
}

const send = (site, key, orders) => post(site, key, { orders });
// Le site (et non cet appareil) sait quelles commandes sont déjà importées et terminées.
const alreadyDone = async (site, key, ids) => (await post(site, key, { check: ids })).skip || [];

let running = false;

async function startImport({ limit = 30, force = false }) {
  if (running) return;
  running = true;
  try {
    const cfg = await store.get(["site", "key"]);
    if (!cfg.key || !cfg.site) throw new Error("Renseigne l'adresse du site et la clé, puis enregistre.");
    await setProgress({ state: "running", message: "Lecture de la liste des commandes…", done: 0, total: 0, sent: 0, linked: 0, errors: [] });

    const [listTab] = await chrome.tabs.query({ url: ["https://*.aliexpress.com/p/order/index.html*"] });
    if (!listTab) throw new Error("Ouvre d'abord la page « Mes commandes » d'AliExpress (connecté), puis relance.");
    const origin = new URL(listTab.url).origin;

    const all = await run(listTab.id, scrollAll, [Math.min(Number(limit) || 30, 200)]);
    const skip = force ? new Set() : new Set(await alreadyDone(cfg.site, cfg.key, all));
    const ids = all.filter((id) => !skip.has(id));
    await setProgress({ total: ids.length, message: ids.length ? `Lecture de ${ids.length} commande(s)…` : "Rien de nouveau : toutes les commandes terminées sont déjà importées." });

    const batch = [];
    const errors = [];
    let sent = 0;
    let linked = 0;
    const flush = async () => {
      if (!batch.length) return;
      const res = await send(cfg.site, cfg.key, batch);
      sent += res.imported || 0;
      linked += res.linked || 0;
      batch.length = 0;
    };

    for (let i = 0; i < ids.length; i++) {
      await setProgress({ done: i, message: `Commande ${i + 1} sur ${ids.length}…` });
      try {
        const order = await readOrder(origin, ids[i]);
        if (!order || order.error || !order.total) errors.push(`${ids[i]} : page non lue`);
        else batch.push(order);
      } catch (err) {
        errors.push(`${ids[i]} : ${err.message}`);
      }
      if (batch.length >= 10) await flush();
      await sleep(1500 + Math.random() * 1500); // rythme humain : pas de rafale vers AliExpress
    }
    await flush();
    await setProgress({
      state: "done",
      done: ids.length,
      sent,
      linked,
      errors,
      message: `Terminé : ${sent} commande(s) envoyée(s), ${linked} rapprochée(s) d'une vente.${errors.length ? ` ${errors.length} non lue(s).` : ""}`,
    });
  } catch (err) {
    await setProgress({ state: "error", message: err.message });
  } finally {
    running = false;
  }
}

chrome.runtime.onMessage.addListener((msg) => {
  if (msg?.type === "startImport") startImport(msg);
});
