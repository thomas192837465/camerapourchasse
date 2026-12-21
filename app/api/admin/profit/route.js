import { NextResponse } from "next/server";
import { verifyAdmin } from "@/lib/adminAuth";
import {
  addSale,
  assignItem,
  createExtensionKey,
  importAliExpress,
  linkAliExpress,
  overview,
  refreshSale,
  relinkAliExpress,
  removeSale,
  setAliEuroTotal,
  resetCost,
  setManualCost,
  setManualFee,
} from "@/lib/profit";

const id = (value) => (/^[\w-]{1,100}$/.test(String(value || "")) ? String(value) : null);

// Tableau de bord de rentabilité (admin). Une seule route, l'action est dans le corps de la requête.
export async function POST(request) {
  try {
    const body = await request.json();
    if (!(await verifyAdmin(body.idToken))) return NextResponse.json({ error: "Accès réservé aux administrateurs." }, { status: 403 });

    const orderId = id(body.orderId);
    switch (body.action) {
      case "overview":
        return NextResponse.json(await overview());
      case "add":
        if (!orderId) break;
        await addSale(orderId);
        return NextResponse.json({ ok: true });
      case "refresh":
        if (!orderId) break;
        await refreshSale(orderId);
        return NextResponse.json({ ok: true });
      case "remove":
        if (!orderId) break;
        await removeSale(orderId);
        return NextResponse.json({ ok: true });
      case "cost":
        if (!orderId) break;
        await setManualCost(orderId, body.cost || {});
        return NextResponse.json({ ok: true });
      case "resetCost":
        if (!orderId) break;
        await resetCost(orderId);
        return NextResponse.json({ ok: true });
      case "fee":
        if (!orderId) break;
        await setManualFee(orderId, body.fee);
        return NextResponse.json({ ok: true });
      case "link": {
        const aliOrderId = id(body.aliOrderId);
        if (!aliOrderId) break;
        await linkAliExpress(aliOrderId, orderId);
        return NextResponse.json({ ok: true });
      }
      case "importCsv": {
        // Fichier CSV d'export des commandes AliExpress (lu dans le navigateur de l'admin).
        const list = Array.isArray(body.orders) ? body.orders : [];
        if (!list.length || list.length > 500) return NextResponse.json({ error: "Fichier vide ou trop gros (500 commandes maximum)." }, { status: 400 });
        return NextResponse.json(await importAliExpress(list));
      }
      case "euroTotal": {
        const aliOrderId = id(body.aliOrderId);
        if (!aliOrderId) break;
        await setAliEuroTotal(aliOrderId, body.eurTotal);
        return NextResponse.json({ ok: true });
      }
      case "assignItem":
        if (!orderId || !body.itemKey) break;
        await assignItem(orderId, String(body.itemKey).slice(0, 160), body.lineIndex);
        return NextResponse.json({ ok: true });
      case "relink":
        return NextResponse.json({ linked: await relinkAliExpress() });
      case "extensionKey":
        // Affichée une seule fois : le serveur n'en garde que l'empreinte.
        return NextResponse.json({ key: await createExtensionKey() });
      default:
        return NextResponse.json({ error: "Action inconnue." }, { status: 400 });
    }
    return NextResponse.json({ error: "Requête incomplète." }, { status: 400 });
  } catch (err) {
    console.error("Rentabilité :", err);
    return NextResponse.json({ error: err.message || "Une erreur est survenue." }, { status: 500 });
  }
}
