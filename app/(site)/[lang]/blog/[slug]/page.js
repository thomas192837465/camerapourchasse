import { notFound } from "next/navigation";
import Link from "@/components/LocaleLink";
import Image from "next/image";
import {
  getPostBySlug,
  getPublishedPosts,
  estimateReadingTime,
  getRelatedPosts,
  getManualRelatedPosts,
  getPublishedProducts,
  getSiteCategories,
} from "@/lib/i18n/data";
import { withProductCards } from "@/lib/blogProductCards";
import { getSettings, isPostTranslated } from "@/lib/i18n/data";
import { buildFaqJsonLd } from "@/lib/schema";
import { pageMetadata } from "@/lib/metadata";
import ContentBlocks from "@/components/ContentBlocks";
import BlogToc from "@/components/BlogToc";
import BlogCard from "@/components/BlogCard";
import BlogRelatedProducts from "@/components/BlogRelatedProducts";
import BlogAboutBox from "@/components/BlogAboutBox";
import { CalendarIcon, ClockIcon, UserIcon } from "@/components/Icons";
import { setLang, t, lp, getLang } from "@/lib/i18n/server";
import { LANG_INFO, LANGS } from "@/lib/i18n/config";
import { rich } from "@/lib/i18n/rich";
import { assertDataLoaded } from "@/lib/dataHealth";

// Date de publication dans la langue de la page (même gestion des dates invalides que formatPostDate).
function formatDate(iso) {
  if (!iso) return "";
  try {
    return new Date(iso).toLocaleDateString(LANG_INFO[getLang()].intl, { day: "numeric", month: "long", year: "numeric" });
  } catch {
    return "";
  }
}

export const revalidate = 60;

// Page générée à la première visite puis gardée en cache (revalidate). Sans cette fonction, même
// vide, Next.js recalcule la page à chaque visite.
export function generateStaticParams() {
  return [];
}

export async function generateMetadata({ params }) {
  setLang((await params).lang);
  const { slug } = await params;
  const post = await getPostBySlug(slug);
  if (!post) return {};

  const image = post.seo?.featuredImage?.url || post.coverImage?.url;

  return pageMetadata(`/blog/${post.slug}`, {
    title: post.seo?.metaTitle || post.title,
    description: post.seo?.metaDescription || post.excerpt,
    images: image ? [image] : undefined,
    type: "article",
    langs: LANGS.filter((l) => isPostTranslated(l, post.id)),
  });
}

export default async function BlogPostPage({ params }) {
  setLang((await params).lang);
  const { slug } = await params;
  const post = await getPostBySlug(slug);
  assertDataLoaded();
  if (!post) notFound();

  const [seo, content, allPosts, products, categories] = await Promise.all([
    getSettings("seo"),
    getSettings("content"),
    getPublishedPosts(),
    getPublishedProducts(),
    getSiteCategories(),
  ]);
  assertDataLoaded();
  const bySlug = new Map(products.map((p) => [p.slug, p]));
  const relatedProducts = (post.relatedProductSlugs || []).map((s) => bySlug.get(s)).filter(Boolean);
  // Cartes caméra dans le texte : blocs « Caméra » placés à la main, sinon insertion automatique.
  const articleBlocks = withProductCards(post, products, categories, content);

  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "";
  const postUrl = `${siteUrl}${lp(`/blog/${post.slug}`)}`;
  const image = post.seo?.featuredImage?.url || post.coverImage?.url;
  const readingTime = estimateReadingTime(post.blocks);
  const relatedPosts = getManualRelatedPosts(allPosts, post.relatedPostIds) || getRelatedPosts(allPosts, post, 3);

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "BlogPosting",
    headline: post.title,
    description: post.excerpt,
    image: image ? [image] : undefined,
    datePublished: post.publishedAt || undefined,
    dateModified: post.updatedAt || post.publishedAt || undefined,
    author: post.author ? { "@type": "Person", name: post.author } : { "@type": "Organization", name: seo.siteTitle, url: `${siteUrl}${lp("/notre-histoire")}` },
    publisher: { "@type": "Organization", name: seo.siteTitle },
    mainEntityOfPage: postUrl,
    inLanguage: LANG_INFO[getLang()].hreflang,
  };

  const breadcrumbJsonLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: t("Accueil"), item: `${siteUrl}${lp("/")}` },
      { "@type": "ListItem", position: 2, name: t("Blog"), item: `${siteUrl}${lp("/blog")}` },
      { "@type": "ListItem", position: 3, name: post.title, item: postUrl },
    ],
  };

  const faqJsonLd = buildFaqJsonLd(post.blocks);

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }} />
      {faqJsonLd ? (
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd) }} />
      ) : null}

      <div className="container">
        <nav className="breadcrumb">
          <Link href="/">{t("Accueil")}</Link>
          <span className="sep">/</span>
          <Link href="/blog">{t("Blog")}</Link>
          <span className="sep">/</span>
          <span className="current">{post.title}</span>
        </nav>
      </div>

      <main className="container blog-layout">
        <article className="blog-main blog-article">
          {post.category ? <span className="blog-category-badge">{t(post.category)}</span> : null}
          <h1 className="listing-title">{post.title}</h1>
          <p className="blog-article-meta">
            {post.publishedAt ? (
              <span>
                <CalendarIcon /> {formatDate(post.publishedAt)}
              </span>
            ) : null}
            <span>
              <ClockIcon /> {t("{n} min de lecture", { n: readingTime })}
            </span>
            <span>
              <UserIcon />{" "}
              {post.author
                ? t("Par {author}", { author: post.author })
                : rich(t("Par <0>la rédaction WildTrail</0>"), [(c) => <Link href="/notre-histoire">{c}</Link>])}
            </span>
          </p>

          {post.coverImage?.url ? (
            <div className="blog-cover">
              <Image
                src={post.coverImage.url}
                alt={post.coverImage.alt || post.title}
                fill
                sizes="(max-width: 960px) 100vw, 800px"
                style={{ objectFit: "cover" }}
                priority
              />
            </div>
          ) : null}

          <ContentBlocks
            blocks={articleBlocks}
            variant="article"
            products={products}
            productCard={{ label: content.blogProductCardLabel, cta: content.blogProductCardCta }}
          />

          {relatedPosts.length ? (
            <section className="blog-related-articles">
              <h2 className="reco-title">{t("Articles similaires")}</h2>
              <div className="blog-grid">
                {relatedPosts.map((p) => (
                  <BlogCard key={p.id} post={p} />
                ))}
              </div>
            </section>
          ) : null}
        </article>

        <aside className="blog-sidebar">
          <BlogToc blocks={post.blocks} />
          <BlogRelatedProducts products={relatedProducts} />
          <BlogAboutBox title={content.blogAboutTitle} text={content.blogAboutText} />
        </aside>
      </main>
    </>
  );
}
