// Copie sur Cloudinary les photos du dossier public/ (catalogue, bannières...) pour qu'elles soient
// redimensionnées par Cloudinary (gratuit) et non par Vercel (quota de 5 000 transformations).
// Chaque photo garde son chemin : public/demo-photos/p/x.jpg → Cloudinary "site/demo-photos/p/x".
// La liste des photos envoyées est écrite dans lib/local-images.json, lue par lib/imageLoader.js :
// une photo absente de la liste est servie telle quelle (jamais d'image cassée).
//
//   node --env-file=.env.local scripts/envoyer-images-cloudinary.mjs
//
// À relancer après l'ajout de photos dans public/ : seules les nouvelles sont envoyées.
import { readdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import path from "node:path";

const CLOUD = process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME || "apk8puep";
const PRESET = process.env.NEXT_PUBLIC_CLOUDINARY_UPLOAD_PRESET || "camera-chasse-pro";
const ROOT = process.cwd();
const MANIFEST = path.join(ROOT, "lib", "local-images.json");
const IMAGE = /\.(jpe?g|png|webp|avif)$/i;

function walk(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? walk(path.join(dir, e.name)) : IMAGE.test(e.name) ? [path.join(dir, e.name)] : []
  );
}

const done = new Set(existsSync(MANIFEST) ? JSON.parse(readFileSync(MANIFEST, "utf8")) : []);
const files = walk(path.join(ROOT, "public"))
  .map((f) => "/" + path.relative(path.join(ROOT, "public"), f).split(path.sep).join("/"))
  .filter((p) => !done.has(p));
console.log(`${done.size} déjà envoyées, ${files.length} à envoyer.`);

let failed = 0;
async function upload(p) {
  const form = new FormData();
  form.append("file", new Blob([readFileSync(path.join(ROOT, "public", p))]), path.basename(p));
  form.append("upload_preset", PRESET);
  form.append("public_id", "site" + p.replace(IMAGE, ""));
  const res = await fetch(`https://api.cloudinary.com/v1_1/${CLOUD}/image/upload`, { method: "POST", body: form });
  const data = await res.json().catch(() => ({}));
  // "existe déjà" : envoyée lors d'un essai précédent, on la garde.
  if (res.ok || /already exists/i.test(data.error?.message || "")) done.add(p);
  else {
    failed++;
    console.error(`✗ ${p} : ${data.error?.message || res.status}`);
  }
}

const queue = [...files];
await Promise.all(
  Array.from({ length: 4 }, async () => {
    while (queue.length) {
      await upload(queue.shift());
      if (done.size % 25 === 0) process.stdout.write(`${done.size} `);
    }
  })
);
writeFileSync(MANIFEST, JSON.stringify([...done].sort(), null, 1) + "\n");
console.log(`\nTerminé : ${done.size} photos dans lib/local-images.json, ${failed} échec(s).`);
