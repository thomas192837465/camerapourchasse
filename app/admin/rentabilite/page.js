"use client";

import { useCallback, useEffect, useState } from "react";
import { auth } from "@/lib/firebase";
import ProfitDashboard from "@/components/admin/ProfitDashboard";

export default function ProfitPage() {
  const [data, setData] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  // Envoie une action au serveur ; recharge ensuite le tableau de bord (sauf pour la création de clé).
  const run = useCallback(async (action, payload = {}) => {
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/admin/profit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ idToken: await auth.currentUser?.getIdToken(), action, ...payload }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Une erreur est survenue.");
      if (action === "overview") setData(json);
      else if (action !== "extensionKey") {
        const fresh = await fetch("/api/admin/profit", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ idToken: await auth.currentUser?.getIdToken(), action: "overview" }),
        });
        if (fresh.ok) setData(await fresh.json());
      }
      return json;
    } catch (err) {
      setError(err.message);
      return null;
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    run("overview");
  }, [run]);

  if (!data) return error ? <div className="banner error">{error}</div> : <p>Chargement…</p>;
  return <ProfitDashboard data={data} run={run} busy={busy} error={error} />;
}
