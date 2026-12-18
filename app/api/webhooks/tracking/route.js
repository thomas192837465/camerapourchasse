import { NextResponse } from "next/server";
import { adminDb } from "@/lib/firebaseAdmin";
import { sendEmail } from "@/lib/email";
import { getEmailBrand, trackingProblemEmail } from "@/lib/orderEmails";
import { notifyStage } from "@/lib/shippingNotify";
import { validSignature } from "@/lib/track17";
import { stageFrom17Track } from "@/lib/trackingStages";

// 17TRACK appelle cette adresse à chaque avancement d'un colis enregistré.
export async function POST(request) {
  const raw = await request.text();
  if (!validSignature(raw, request.headers.get("sign"))) {
    return NextResponse.json({ error: "Signature invalide." }, { status: 401 });
  }

  try {
    const { event, data } = JSON.parse(raw);
    const status = data?.track_info?.latest_status?.status;
    if (event !== "TRACKING_UPDATED" || !data.number || !status) return NextResponse.json({ received: true });

    // Recherche par numéro (et non par commande) : un même colis peut regrouper plusieurs commandes.
    // Commandes en plusieurs colis : numéros dans shipping.trackingNumbers ; anciennes : champ unique.
    const col = adminDb().collection("orders");
    const [multi, single] = await Promise.all([
      col.where("shipping.trackingNumbers", "array-contains", data.number).get(),
      col.where("shipping.trackingNumber", "==", data.number).get(),
    ]);
    const orders = new Map([...multi.docs, ...single.docs].map((d) => [d.id, d]));
    const stage = stageFrom17Track(status);

    for (const order of orders.values()) {
      if (stage) await notifyStage(order.id, stage);
      else if (status === "Exception") await warnSeller(order);
    }
    return NextResponse.json({ received: true });
  } catch (err) {
    // Une réponse autre que 200 fait réessayer 17TRACK.
    console.error("Webhook de suivi :", err);
    return NextResponse.json({ error: "Traitement à réessayer." }, { status: 500 });
  }
}

async function warnSeller(order) {
  if (order.data().trackingProblemAt) return;
  const brand = await getEmailBrand();
  const to = process.env.ORDER_NOTIFY_EMAIL || brand.contactEmail;
  if (!to) return;
  const result = await sendEmail({ to, ...trackingProblemEmail(brand, order.id, order.data()) });
  if (!result.error) await order.ref.update({ trackingProblemAt: Date.now() });
}
