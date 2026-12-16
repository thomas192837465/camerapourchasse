"use client";

import { useEffect, useState } from "react";
import FaIcon from "./FaIcon";
import { useT, useLang } from "@/lib/i18n/client";
import { rich } from "@/lib/i18n/rich";
import { LANG_INFO } from "@/lib/i18n/config";

function formatDate(date, locale) {
  return date.toLocaleDateString(locale, { weekday: "long", day: "numeric", month: "long" });
}

// Calculée côté client uniquement (useEffect) : "aujourd'hui" dépend de l'horloge du visiteur,
// pas du serveur qui a généré la page — l'afficher dès le rendu serveur risquerait un léger
// décalage d'hydratation si la requête tombe pile à minuit.
export default function DeliveryEstimate() {
  const t = useT();
  const lang = useLang();
  const locale = LANG_INFO[lang]?.intl || "fr-FR";
  const [dates, setDates] = useState(null);

  useEffect(() => {
    const today = new Date();
    const arrival = new Date(today);
    arrival.setDate(arrival.getDate() + 7);
    setDates({ today: formatDate(today, locale), arrival: formatDate(arrival, locale) });
  }, [locale]);

  if (!dates) return null;

  return (
    <p className="pd-delivery-estimate">
      <FaIcon name="truck" />
      <span>
        {rich(t("Commandez aujourd'hui, livraison estimée le <0/>"), [<strong>{dates.arrival}</strong>])}
      </span>
    </p>
  );
}
