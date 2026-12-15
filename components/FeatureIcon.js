// Icône choisie d'après les mots d'un avantage ou d'un usage (« imperméable » → goutte,
// « MOLLE » → grille…). Traits simples 24×24, repli sur un écusson coché.
const ICONS = {
  drop: "M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z",
  wind: "M3 8h11a3 3 0 1 0-3-3M3 12h16a3 3 0 1 1-3 3M3 16h8",
  flame: "M12 3c1 3 5 5 5 10a5 5 0 0 1-10 0c0-2.5 1.5-4 2.5-5 0 2 1 3 2 3 0-3-1-5.5.5-8z",
  feather: "M20 4C11 4 6 9 6 18l-2 2M6 18c6 0 10-3 12-8h-5M9 15h6",
  shield: "M12 3l7 3v6c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6l7-3zM9 12l2 2 4-4",
  grid: "M4 6h16M4 10h16M4 14h16M4 18h16M8 4v16M16 4v16",
  pocket: "M5 5h14v9a7 7 0 0 1-14 0V5zM5 9h14",
  sliders: "M4 7h10M18 7h2M4 17h4M12 17h8M14 5v4M8 15v4",
  leaf: "M5 19c0-9 6-14 15-14 0 9-5 15-14 15M5 19l8-8",
  battery: "M3 8h15v8H3zM18 11h3v2h-3M7 10v4M11 10v4",
  sun: "M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5L19 19M5 19l1.5-1.5M17.5 6.5L19 5",
  compass: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM15.5 8.5l-2 5-5 2 2-5 5-2z",
  eye: "M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6S2 12 2 12zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z",
  boot: "M7 3h6v8l6 3v4H5V3h2M5 18h14v2H5z",
  layers: "M12 3l9 5-9 5-9-5 9-5zM3 13l9 5 9-5",
  tree: "M12 3l5 7h-3l4 6H6l4-6H7l5-7zM12 16v5",
  mountain: "M3 19l6-10 4 6 2-3 6 7H3z",
  tent: "M3 20L12 4l9 16H3zM12 4v16M9 20l3-6 3 6",
  target: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 11.5v1",
  tool: "M14 6a4 4 0 0 0 5 5l-9 9-3-3 9-9a4 4 0 0 1-2-2z",
  cross: "M9 3h6v6h6v6h-6v6H9v-6H3V9h6V3z",
  hood: "M6 20v-7a6 6 0 0 1 12 0v7M9 20v-6a3 3 0 0 1 6 0v6",
  check: "M12 3l7 3v6c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6l7-3zM9 12l2 2 4-4",
};

const RULES = [
  ["drop", /imperm|déperl|pluie|étanch|humid|eau\b|ruissel/i],
  ["wind", /vent|respir|ventil|aér|mesh/i],
  ["flame", /chauff|chaleur|polaire|isol|froid|hiver|fourrure|duvet/i],
  ["feather", /léger|ultral|poids|compact|pliable|pliant/i],
  ["shield", /résist|ripstop|renfor|solide|robust|\d{3,4}d\b|cordura|anti-?déchir|coque|protect/i],
  ["grid", /molle|sangle|modulai|velcro|scratch|écusson/i],
  ["pocket", /poche|rangement|pochette|compartim|\d+\s?l\b|litre|contenance/i],
  ["sliders", /réglab|ajust|élastiq|cordon|serrage|taille/i],
  ["leaf", /camoufl|feuill|ghillie|motif|discr/i],
  ["battery", /batter|usb|recharg|autonom|mah/i],
  ["sun", /solaire|uv|soleil/i],
  ["compass", /boussol|orient|cap\b|carte|navig/i],
  ["eye", /vision|nocturne|zoom|optique|infrarouge|écran|vidéo|photo/i],
  ["boot", /semelle|cheville|lacet|zip|antidérap|pointure|chaussure|ranger/i],
  ["hood", /capuche|col\b/i],
  ["tree", /forêt|bois|affût|chasse|battue|lisière/i],
  ["mountain", /randonn|marche|montagne|trek/i],
  ["tent", /bivouac|camp|nuit|couchage|tente/i],
  ["target", /airsoft|entraîn|exercice|tir\b|paintball/i],
  ["tool", /travail|chantier|bricol|outil|jardin/i],
  ["cross", /secours|urgence|soin|survie|premiers/i],
  ["layers", /matière|polyester|nylon|coton|laiton|alu|acier|tissu|doublure/i],
];

export function iconFor(text = "") {
  return (RULES.find(([, re]) => re.test(text)) || ["check"])[0];
}

export default function FeatureIcon({ text, name }) {
  const d = ICONS[name || iconFor(text)] || ICONS.check;
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={d} />
    </svg>
  );
}
