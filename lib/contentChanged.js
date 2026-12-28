// Après un enregistrement dans l'admin : demande au serveur de rafraîchir les listes partagées
// (lib/sharedReads.js). Plusieurs enregistrements rapprochés ne font qu'une demande. En cas d'échec,
// le site se met quand même à jour dans l'heure.
import { auth } from "./firebase";

let timer = null;

export function contentChanged() {
  if (typeof window === "undefined") return;
  clearTimeout(timer);
  timer = setTimeout(async () => {
    try {
      const idToken = await auth?.currentUser?.getIdToken();
      if (!idToken) return;
      await fetch("/api/admin/revalidate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ idToken }),
        keepalive: true,
      });
    } catch {
      // ignore : rafraîchissement automatique dans l'heure
    }
  }, 500);
}
