import { NextResponse } from "next/server";
import { importAliExpress, knownFinalOrders, validExtensionKey } from "@/lib/profit";

// Appelée par l'extension de navigateur (lecture de tes commandes AliExpress). Elle s'identifie avec
// la clé créée dans Admin → Rentabilité, pas avec un compte : la clé ne donne accès qu'à cet import.
export async function POST(request) {
  try {
    if (!(await validExtensionKey(request.headers.get("x-import-key")))) {
      return NextResponse.json({ error: "Clé invalide." }, { status: 401 });
    }
    const body = await request.json();
    // L'extension demande d'abord quelles commandes elle peut sauter (déjà importées et terminées).
    if (Array.isArray(body.check)) return NextResponse.json({ skip: await knownFinalOrders(body.check) });
    return NextResponse.json(await importAliExpress(body.orders));
  } catch (err) {
    console.error("Import AliExpress :", err);
    return NextResponse.json({ error: "Import impossible." }, { status: 500 });
  }
}
