import { Fragment, createElement } from "react";

/**
 * Phrase traduite contenant des éléments : "Lisez nos <0>CGV</0> ou écrivez à <1/>."
 * parts[n] : un élément React (pour <n/>) ou une fonction (texte) => élément (pour <n>texte</n>).
 */
export function rich(text, parts = []) {
  const out = [];
  const re = /<(\d+)\/>|<(\d+)>([\s\S]*?)<\/\2>/g;
  let last = 0;
  let m;
  let k = 0;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(text.slice(last, m.index));
    const idx = Number(m[1] ?? m[2]);
    const part = parts[idx];
    const el = typeof part === "function" ? part(m[3] ?? "") : part;
    out.push(createElement(Fragment, { key: `r${k++}` }, el ?? ""));
    last = re.lastIndex;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}
