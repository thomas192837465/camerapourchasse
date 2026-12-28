import { NextResponse } from "next/server";
import { revalidateTag } from "next/cache";
import { verifyAdmin } from "@/lib/adminAuth";
import { CONTENT_TAG } from "@/lib/sharedReads";

// Appelée après un enregistrement dans l'admin (lib/contentChanged.js) : les pages reliront la base.
export async function POST(request) {
  const { idToken } = await request.json().catch(() => ({}));
  if (!(await verifyAdmin(idToken))) return NextResponse.json({ error: "Accès réservé aux administrateurs." }, { status: 403 });
  revalidateTag(CONTENT_TAG, "max");
  return NextResponse.json({ ok: true });
}
