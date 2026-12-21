// Lecture des pages AliExpress (injecté dans la page par l'extension).
// Définit window.__wtExtract = { scrollAll, detail }. Rien n'est envoyé d'ici : le résultat est
// renvoyé à l'extension, qui le transmet à ton site.
(() => {
  if (window.__wtExtract) return;

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const clean = (s) => String(s || "").replace(/ /g, " ").replace(/\s+/g, " ").trim();
  const text = (el) => clean(el && el.innerText);

  /* ------------------------------ montants ------------------------------ */

  function money(raw) {
    const s = clean(raw);
    if (!s || /free|gratuit/i.test(s)) return 0;
    const m = s.match(/[\d][\d\s.,]*/);
    if (!m) return 0;
    let n = m[0].replace(/\s/g, "");
    const lastDot = n.lastIndexOf(".");
    const lastComma = n.lastIndexOf(",");
    if (lastDot >= 0 && lastComma >= 0) {
      // Les deux présents : le dernier est la virgule décimale, l'autre sépare les milliers.
      n = lastComma > lastDot ? n.replace(/\./g, "").replace(",", ".") : n.replace(/,/g, "");
    } else if (lastComma >= 0) {
      n = /,\d{1,2}$/.test(n) ? n.replace(",", ".") : n.replace(/,/g, "");
    }
    const value = Number(n);
    if (!Number.isFinite(value)) return 0;
    return /^[-−–]|[-−–]\s*[€$£]/.test(s) ? -value : value;
  }

  const currencyOf = (raw) => (/€|EUR/.test(raw) ? "EUR" : /US\s?\$|USD|\$/.test(raw) ? "USD" : /£|GBP/.test(raw) ? "GBP" : /CHF/.test(raw) ? "CHF" : "");

  /* -------------------------------- dates -------------------------------- */

  const MONTHS = {
    jan: 0, janv: 0, feb: 1, fev: 1, fevr: 1, mar: 2, mars: 2, apr: 3, avr: 3, may: 4, mai: 4, jun: 5, juin: 5,
    jul: 6, juil: 6, aug: 7, aou: 7, aout: 7, sep: 8, sept: 8, oct: 9, nov: 10, dec: 11,
  };
  const monthIndex = (name) => MONTHS[name.toLowerCase().normalize("NFD").replace(/[̀-ͯ.]/g, "")];

  function parseDate(raw) {
    const s = clean(raw);
    let m = s.match(/([A-Za-zÀ-ÿ.]+)\s+(\d{1,2}),?\s+(\d{4})/); // Dec 17, 2026
    if (m && monthIndex(m[1]) !== undefined) return Date.UTC(+m[3], monthIndex(m[1]), +m[2], 12);
    m = s.match(/(\d{1,2})\s+([A-Za-zÀ-ÿ.]+)\s+(\d{4})/); // 17 déc. 2026
    if (m && monthIndex(m[2]) !== undefined) return Date.UTC(+m[3], monthIndex(m[2]), +m[1], 12);
    m = s.match(/(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
    if (m) return Date.UTC(+m[1], +m[2] - 1, +m[3], 12);
    m = s.match(/(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})/);
    return m ? Date.UTC(+m[3], +m[2] - 1, +m[1], 12) : 0;
  }

  /* ------------------------------ liste ------------------------------ */

  const orderIds = () => [...new Set([...document.querySelectorAll('a[href*="detail.html?orderId="]')].map((a) => (a.href.match(/orderId=(\d+)/) || [])[1]).filter(Boolean))];

  // La liste charge 10 commandes puis en ajoute en descendant : on descend jusqu'à ce que ça se stabilise.
  async function scrollAll(limit = 50) {
    let stable = 0;
    let count = orderIds().length;
    for (let i = 0; i < 40 && stable < 3 && count < limit; i++) {
      window.scrollTo(0, document.body.scrollHeight);
      await sleep(1300);
      const now = orderIds().length;
      stable = now === count ? stable + 1 : 0;
      count = now;
    }
    window.scrollTo(0, 0);
    return orderIds().slice(0, limit);
  }

  /* ------------------------------ détail ------------------------------ */

  async function waitFor(fn, timeout = 15000) {
    const end = Date.now() + timeout;
    while (Date.now() < end) {
      const v = fn();
      if (v) return v;
      await sleep(300);
    }
    return null;
  }

  // Le détail des frais (livraison, droits de douane...) est replié derrière une flèche à côté du total.
  // Seule l'icône de la flèche réagit au clic, d'où la liste de cibles essayées l'une après l'autre.
  async function expandPrices() {
    const rows = () => document.querySelectorAll(".order-price-item").length;
    if (rows() > 2) return;
    const arrow = document.querySelector(".order-price-switch");
    const targets = [arrow && arrow.querySelector("svg"), arrow && arrow.querySelector(".comet-icon"), arrow].filter(Boolean);
    for (const el of targets) {
      for (const type of ["pointerdown", "mousedown", "pointerup", "mouseup", "click"]) {
        el.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, view: window }));
      }
      await sleep(900);
      if (rows() > 2) return;
    }
  }

  function readAddress() {
    const contact = document.querySelector(".contact-info");
    if (!contact) return { name: "", line1: "", line2: "", city: "", zip: "", country: "" };
    const phone = contact.querySelector(".contact-info-phone");
    // Nom = texte de la première ligne sans le téléphone.
    const name = clean(text(contact).replace(text(phone), ""));
    const lines = [...contact.parentElement.children].filter((c) => c !== contact).map(text).filter(Boolean);
    const locality = lines[lines.length - 1] || "";
    const street = lines.slice(0, -1);
    const parts = locality.split(",").map(clean).filter(Boolean);
    const zip = parts.length > 1 && /\d/.test(parts[parts.length - 1]) ? parts.pop() : "";
    const country = parts.length > 1 ? parts.pop() : "";
    return { name, line1: street[0] || "", line2: street[1] || "", city: parts[0] || "", zip, country };
  }

  function readPrices() {
    const rows = [...document.querySelectorAll(".order-price-item")].map((row) => ({
      title: text(row.querySelector('[data-pl="order_price_item_title"]')),
      value: text(row.querySelector('[data-pl="order_price_item_value"]')),
    }));
    const out = { itemsTotal: 0, shipping: 0, tax: 0, discount: 0, total: 0, currency: "", rows: rows.length };
    let importSeen = false;
    let detailTax = 0;
    for (const { title, value } of rows) {
      out.currency = out.currency || currencyOf(value);
      const amount = money(value);
      if (/^(sub\s?-?total|sous-total)/i.test(title)) out.itemsTotal = amount;
      else if (/^(total|montant total)/i.test(title)) out.total = amount;
      else if (/import|frais d.import/i.test(title)) {
        importSeen = true;
        out.tax = amount;
      } else if (/ship|livraison|expédition|expedition/i.test(title)) out.shipping = amount;
      // « Duty » et « Handling fee » détaillent les frais d'importation : comptés une seule fois.
      else if (/duty|droit|douane|handling|traitement|tax|tva|vat/i.test(title)) detailTax += amount;
      else if (/coupon|discount|remise|réduction|reduction|coins|promo/i.test(title)) out.discount += amount > 0 ? -amount : amount;
    }
    if (!importSeen) out.tax = detailTax;
    return out;
  }

  async function detail() {
    const orderId = (location.search.match(/orderId=(\d+)/) || [])[1] || "";
    const ready = await waitFor(() => document.querySelector(".order-price-item") && document.querySelector(".contact-info"));
    if (!ready) return { aliOrderId: orderId, error: "page_non_lue" };
    await expandPrices();

    const price = readPrices();
    const info = [...document.querySelectorAll(".info-row")].map(text);
    const placed = info.find((t) => /order placed|commande pass|passée|date de la commande/i.test(t)) || "";
    const items = [...document.querySelectorAll(".order-detail-item-content")].map((el) => {
      const raw = text(el.querySelector(".item-price"));
      const qty = (raw.match(/x\s*(\d+)/i) || [])[1];
      const link = el.querySelector('a[href*="/item/"]');
      return {
        itemId: ((link && link.href.match(/\/item\/(\d+)/)) || [])[1] || "",
        title: text(el.querySelector('[data-pl="order_detail_item_title"]')) || text(el.querySelector("a")),
        qty: qty ? Number(qty) : 1,
        price: money(raw.split(/x\s*\d/i)[0]),
      };
    });

    return {
      aliOrderId: orderId,
      date: parseDate(placed),
      status: text(document.querySelector('[data-pl="order_block_title"]')),
      currency: price.currency,
      total: price.total,
      itemsTotal: price.itemsTotal,
      shipping: price.shipping,
      tax: price.tax,
      discount: price.discount,
      // Sans le détail des frais, l'écart entre sous-total et total reste visible côté site.
      detailRead: price.rows > 2,
      items,
      address: readAddress(),
    };
  }

  window.__wtExtract = { scrollAll, detail, money, parseDate };
})();
