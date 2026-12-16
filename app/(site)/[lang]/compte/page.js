"use client";

import Link from "@/components/LocaleLink";
import { useAuth } from "@/lib/auth";
import AccountAuthForms from "@/components/AccountAuthForms";
import AccountDashboard from "@/components/AccountDashboard";
import { useT } from "@/lib/i18n/client";

export default function ComptePage() {
  const { loading, user } = useAuth();
  const t = useT();

  return (
    <main className="container">
      <nav className="breadcrumb">
        <Link href="/">{t("Accueil")}</Link>
        <span className="sep">/</span>
        <span className="current">{t("Mon compte")}</span>
      </nav>

      <h1 className="listing-title">{t("Mon compte")}</h1>

      {loading ? (
        <p style={{ color: "var(--ink-soft)" }}>{t("Chargement…")}</p>
      ) : user ? (
        <AccountDashboard user={user} />
      ) : (
        <AccountAuthForms />
      )}
    </main>
  );
}
