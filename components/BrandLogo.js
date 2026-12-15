/** Logo WildTrail (15/12/2026) : le nom seul, en Teko 700 (police --font-logo chargée dans app/layout.js). */
export default function BrandLogo({ light = true, className = "" }) {
  return (
    <span className={`brand-logo ${light ? "brand-logo--light" : "brand-logo--dark"} ${className}`} aria-label="WildTrail">
      Wild<span className="brand-logo-accent">trail</span>
    </span>
  );
}
