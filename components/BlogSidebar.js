import Link from "@/components/LocaleLink";
import Image from "next/image";
import { t, getLang } from "@/lib/i18n/server";
import { LANG_INFO } from "@/lib/i18n/config";
import SearchBar from "./SearchBar";
import BlogNewsletterBox from "./BlogNewsletterBox";

// Date de publication dans la langue de la page (même gestion des dates invalides que formatPostDate).
function formatDate(iso) {
  if (!iso) return "";
  try {
    return new Date(iso).toLocaleDateString(LANG_INFO[getLang()].intl, { day: "numeric", month: "long", year: "numeric" });
  } catch {
    return "";
  }
}

export default function BlogSidebar({ categories, recentPosts, newsletterTitle }) {
  return (
    <aside className="blog-sidebar">
      <SearchBar placeholder={t("Rechercher un article...")} />

      {categories.length ? (
        <div className="blog-sidebar-card">
          <h3>{t("Catégories")}</h3>
          <ul className="blog-categories-list">
            {categories.map((cat) => (
              <li key={cat.name}>
                <Link href={`/blog?q=${encodeURIComponent(cat.name)}`}>
                  <span>{t(cat.name)}</span>
                  <span className="blog-category-count">{cat.count}</span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {recentPosts.length ? (
        <div className="blog-sidebar-card">
          <h3>{t("Articles récents")}</h3>
          <ul className="blog-recent-list">
            {recentPosts.map((post) => (
              <li key={post.id}>
                <Link href={`/blog/${post.slug}`} className="blog-recent-thumb">
                  {post.coverImage?.url ? (
                    <Image src={post.coverImage.url} alt={post.coverImage.alt || post.title} fill sizes="56px" style={{ objectFit: "cover" }} />
                  ) : null}
                </Link>
                <div>
                  <Link href={`/blog/${post.slug}`}>{post.title}</Link>
                  {post.publishedAt ? <span className="blog-recent-date">{formatDate(post.publishedAt)}</span> : null}
                </div>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <BlogNewsletterBox title={newsletterTitle} />
    </aside>
  );
}
