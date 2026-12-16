"use client";
// Remplace next/link sur la vitrine : on écrit les liens avec l'adresse française
// ("/produits/rangers"), le lien sort traduit dans la langue de la page ("/de/produkte/…").
import NextLink from "next/link";
import { forwardRef } from "react";
import { useLang } from "@/lib/i18n/client";
import { localizePath } from "@/lib/i18n/config";

const LocaleLink = forwardRef(function LocaleLink({ href, ...props }, ref) {
  const lang = useLang();
  const out = typeof href === "string" ? localizePath(lang, href) : href;
  return <NextLink ref={ref} href={out} {...props} />;
});

export default LocaleLink;
