"use client";

import { useState } from "react";
import Link from "next/link";
import { LogoMarkIcon, CartIcon, UserIcon, ChevronDownIcon, MenuIcon, CloseIcon } from "./Icons";
import { useCart } from "@/lib/cart-context";
import { cloudinaryTransform } from "@/lib/cloudinaryUrl";

export default function Header({ content, categories = [], navItems = [], productsLabel = "Nos caméras", productsAllLabel = "Toutes les caméras", productsDropdown = false }) {
  const { count, openDrawer } = useCart();
  const [mobileOpen, setMobileOpen] = useState(false);

  function closeMobile() {
    setMobileOpen(false);
  }

  // Des rayons avec sous-catégories → méga-menu en colonnes ; sinon la liste simple d'avant.
  const hasRayons = categories.some((c) => c.children?.length);

  const announcements = (content.announcementText || "")
    .split("·")
    .map((t) => t.trim())
    .filter(Boolean);

  return (
    <>
    {announcements.length ? (
      <div className="announcement-bar">
        <div className="container">
          {announcements.map((t, i) => (
            <span key={i} className={i > 0 ? "announcement-extra" : undefined}>
              {t}
            </span>
          ))}
        </div>
      </div>
    ) : null}
    <header className="site-header">
      <div className="container">
        <Link href="/" className="logo" onClick={closeMobile}>
          {content.logoImage?.url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              className="logo-image"
              src={cloudinaryTransform(content.logoImage.url, "h_96,q_auto,f_auto")}
              alt={content.logoImage.alt || content.logoLine1 || ""}
            />
          ) : (
            <>
              <span className="logo-mark">
                <LogoMarkIcon />
              </span>
              <span className="logo-text">
                <span className="line1">{content.logoLine1}</span>
                <span className="line2">{content.logoLine2}</span>
              </span>
            </>
          )}
        </Link>

        <nav className="main-nav">
          {(productsDropdown || hasRayons) && categories.length ? (
            <div className="nav-dropdown">
              <Link href="/produits">
                {productsLabel} <ChevronDownIcon />
              </Link>
              {hasRayons ? (
                <div className="nav-dropdown-panel nav-mega-panel">
                  <div className="nav-mega-grid">
                    {categories.map((rayon) => (
                      <div key={rayon.id} className="nav-mega-col">
                        <Link href={`/produits/${rayon.slug}`} className="nav-mega-title">
                          {rayon.name}
                        </Link>
                        {(rayon.children || []).map((sub) => (
                          <Link key={sub.id} href={`/produits/${sub.slug}`}>
                            {sub.name}
                          </Link>
                        ))}
                      </div>
                    ))}
                  </div>
                  <Link href="/produits" className="nav-mega-all">
                    {productsAllLabel}
                  </Link>
                </div>
              ) : (
                <div className="nav-dropdown-panel">
                  {categories.map((cat) => (
                    <Link key={cat.id} href={`/produits/${cat.slug}`}>
                      {cat.name}
                    </Link>
                  ))}
                  <Link href="/produits">{productsAllLabel}</Link>
                </div>
              )}
            </div>
          ) : (
            <Link href="/produits">{productsLabel}</Link>
          )}
          {navItems.map((item) =>
            item.children?.length ? (
              <div className="nav-dropdown" key={item.id}>
                <Link href={item.href || "#"}>
                  {item.label} <ChevronDownIcon />
                </Link>
                <div className="nav-dropdown-panel">
                  {item.children.map((child) => (
                    <Link key={child.id} href={child.href || "#"}>
                      {child.label}
                    </Link>
                  ))}
                </div>
              </div>
            ) : (
              <Link key={item.id} href={item.href || "#"}>
                {item.label}
              </Link>
            )
          )}
        </nav>

        <div className="header-actions">
          <button type="button" className="icon-btn" aria-label="Panier" onClick={openDrawer}>
            <CartIcon />
            <span className="cart-badge" style={{ display: count > 0 ? "flex" : "none" }}>
              {count}
            </span>
          </button>
          <Link href="/compte" className="icon-btn" aria-label="Compte" onClick={closeMobile}>
            <UserIcon />
          </Link>
          <button
            type="button"
            className="icon-btn mobile-menu-toggle"
            aria-label={mobileOpen ? "Fermer le menu" : "Ouvrir le menu"}
            aria-expanded={mobileOpen}
            onClick={() => setMobileOpen((v) => !v)}
          >
            {mobileOpen ? <CloseIcon /> : <MenuIcon />}
          </button>
        </div>
      </div>

      {mobileOpen ? (
        <nav className="mobile-nav" aria-label="Menu mobile">
          {(productsDropdown || hasRayons) && categories.length ? (
            <details className="mobile-nav-group">
              <summary>
                {productsLabel} <ChevronDownIcon />
              </summary>
              <div className="mobile-nav-sublinks">
                {categories.map((cat) =>
                  cat.children?.length ? (
                    <details key={cat.id} className="mobile-nav-rayon">
                      <summary>
                        {cat.name} <ChevronDownIcon />
                      </summary>
                      <Link href={`/produits/${cat.slug}`} onClick={closeMobile}>
                        Tout le rayon {cat.name}
                      </Link>
                      {cat.children.map((sub) => (
                        <Link key={sub.id} href={`/produits/${sub.slug}`} onClick={closeMobile}>
                          {sub.name}
                        </Link>
                      ))}
                    </details>
                  ) : (
                    <Link key={cat.id} href={`/produits/${cat.slug}`} onClick={closeMobile}>
                      {cat.name}
                    </Link>
                  )
                )}
                <Link href="/produits" onClick={closeMobile}>
                  {productsAllLabel}
                </Link>
              </div>
            </details>
          ) : (
            <Link className="mobile-nav-link" href="/produits" onClick={closeMobile}>
              {productsLabel}
            </Link>
          )}
          {navItems.map((item) =>
            item.children?.length ? (
              <details className="mobile-nav-group" key={item.id}>
                <summary>
                  {item.label} <ChevronDownIcon />
                </summary>
                <div className="mobile-nav-sublinks">
                  {item.children.map((child) => (
                    <Link key={child.id} href={child.href || "#"} onClick={closeMobile}>
                      {child.label}
                    </Link>
                  ))}
                </div>
              </details>
            ) : (
              <Link key={item.id} className="mobile-nav-link" href={item.href || "#"} onClick={closeMobile}>
                {item.label}
              </Link>
            )
          )}
        </nav>
      ) : null}
    </header>
    </>
  );
}
