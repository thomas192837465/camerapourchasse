import Link from "@/components/LocaleLink";
import { getPublishedPosts, getCategoryCounts, getSettings } from "@/lib/i18n/data";
import { pageMetadata } from "@/lib/metadata";
import BlogCard from "@/components/BlogCard";
import BlogSidebar from "@/components/BlogSidebar";
import { setLang, t, lp } from "@/lib/i18n/server";

const PAGE_SIZE = 5;

// Évite que cette page reste figée sur une version mise en cache au moment du build (voir
// app/(site)/page.js) : un article publié depuis l'admin doit apparaître sans nouveau déploiement.
export const revalidate = 60;

export async function generateMetadata({ params }) {
  setLang((await params).lang);
  return pageMetadata("/blog", {
    title: t("Blog"),
    description: t("Guides et conseils WildTrail : choisir ses rangers, sa tenue militaire, son équipement tactique, de survie ou de bivouac, et l'entretenir."),
  });
}

export default async function BlogIndexPage({ params, searchParams }) {
  setLang((await params).lang);
  const sp = await searchParams;
  const search = (sp?.q || "").trim();
  const page = Math.max(1, Number(sp?.page) || 1);

  const [allPosts, content] = await Promise.all([getPublishedPosts(), getSettings("content")]);

  const categories = getCategoryCounts(allPosts);
  const recentPosts = allPosts.slice(0, 3);

  const filtered = search
    ? allPosts.filter((p) => {
        const haystack = `${p.title} ${p.excerpt} ${p.category}`.toLowerCase();
        return haystack.includes(search.toLowerCase());
      })
    : allPosts;

  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount);
  const pagePosts = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);
  const [featuredPost, ...restPosts] = pagePosts;

  function pageHref(n) {
    const params = new URLSearchParams();
    if (search) params.set("q", search);
    if (n > 1) params.set("page", String(n));
    const qs = params.toString();
    return `/blog${qs ? `?${qs}` : ""}`;
  }

  return (
    <>
      <div className="container">
        <nav className="breadcrumb">
          <Link href="/">{t("Accueil")}</Link>
          <span className="sep">/</span>
          <span className="current">{t("Blog")}</span>
        </nav>
      </div>

      <section className="blog-hero-band">
        <div className="container">
          <h1>{content.blogPageTitle}</h1>
          {content.blogPageSubtitle ? <p>{content.blogPageSubtitle}</p> : null}
        </div>
      </section>

      <main className="container blog-layout">
        <div className="blog-main">
          {!search && content.blogPageIntro
            ? content.blogPageIntro
                .split("\n\n")
                .map((para, i) => (
                  <p className="blog-page-intro" key={i}>
                    {para}
                  </p>
                ))
            : null}

          {search ? (
            <p className="blog-search-status">
              {t("Résultats pour « {search} » ({n})", { search, n: filtered.length })}
            </p>
          ) : null}

          {pagePosts.length ? (
            <>
              {featuredPost ? <BlogCard post={featuredPost} featured /> : null}
              {restPosts.length ? (
                <div className="blog-grid">
                  {restPosts.map((post) => (
                    <BlogCard key={post.id} post={post} />
                  ))}
                </div>
              ) : null}
            </>
          ) : (
            <p style={{ color: "var(--ink-soft)" }}>
              {search ? t("Aucun article ne correspond à cette recherche.") : t("Aucun article pour le moment.")}
            </p>
          )}

          {pageCount > 1 ? (
            <div className="pagination">
              {Array.from({ length: pageCount }, (_, i) => i + 1).map((n) => (
                <Link key={n} href={pageHref(n)} className={n === currentPage ? "active" : ""}>
                  {n}
                </Link>
              ))}
            </div>
          ) : null}
        </div>

        <BlogSidebar categories={categories} recentPosts={recentPosts} newsletterTitle={content.newsletterTitle} />
      </main>
    </>
  );
}
