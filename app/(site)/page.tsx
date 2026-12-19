import Link from "next/link";

import { ArticleCard } from "@/components/editorial/article-card";
import { SectionHeading } from "@/components/editorial/section-heading";
import { CivicBand } from "@/components/site/civic-band";
import { NewsletterSection } from "@/components/site/newsletter-section";
import { canonicalUrl, absoluteUrl, SITE } from "@/lib/site";
import { getRepository } from "@/lib/data";
import type { ArticleView, Category, SiteSettings } from "@/lib/types";

const MODULES = [
  { slug: "governance", label: "Governance", description: "Accountability, public leadership, devolution and civic participation." },
  { slug: "development", label: "Development", description: "Infrastructure, public investment and the projects behind the promises." },
  { slug: "education", label: "Education and bursaries", description: "Schools, scholarships, bursaries and learning outcomes." },
  { slug: "economic-empowerment", label: "Economic empowerment", description: "Livelihoods, enterprise, grants and the informal economy." },
  { slug: "parliament", label: "Parliament", description: "Legislation, oversight and representation." },
  { slug: "women-and-youth", label: "Women and youth", description: "Participation, affirmative action and opportunity." },
  { slug: "fashion-and-creative-economy", label: "Fashion and the creative economy", description: "Design, textiles, culture and creative enterprise." },
  { slug: "health", label: "Community health", description: "Facilities, public health policy and community care." },
  { slug: "environment", label: "Environment", description: "Conservation, climate, water and urban ecology." },
  { slug: "community", label: "Community", description: "Neighbourhood reporting and local initiatives." },
  { slug: "opinion-and-analysis", label: "Opinion and analysis", description: "Arguments, explainers and editorial analysis." },
  { slug: "multimedia", label: "Multimedia and interviews", description: "Video, audio, photo essays and interviews." },
];

async function loadHome() {
  const repo = await getRepository();
  const [feed, categories, popular, settings] = await Promise.all([
    repo.listPublishedArticles({ perPage: 48 }),
    repo.listCategories(),
    repo.listPublishedArticles({ order: "views", perPage: 5 }),
    repo.getSettings(),
  ]);
  return { feed, categories, popular, settings };
}

function MaintenanceBanner({ settings }: { settings?: SiteSettings }) {
  if (!settings?.maintenanceMessage) return null;
  return (
    <div className="border-b border-amber-300 bg-amber-50">
      <div className="shell py-3 text-[13px] text-amber-900">{settings.maintenanceMessage}</div>
    </div>
  );
}

function CategoryGrid({ categories }: { categories: Category[] }) {
  if (!categories.length) return null;
  return (
    <section className="shell py-8">
      <SectionHeading title="Browse every section" label="The newsroom" />
      <div className="mt-4 grid gap-px border border-rule bg-rule sm:grid-cols-2 lg:grid-cols-3">
        {categories.map((category) => (
          <Link
            key={category.id}
            href={`/section/${category.slug}`}
            className="group bg-white p-4 transition-colors hover:bg-cream"
          >
            <p className="font-serif text-[17px] font-semibold text-navy group-hover:text-orange-ink">{category.name}</p>
            {category.description && (
              <p className="mt-1 line-clamp-2 text-[12px] leading-5 text-ink-muted">{category.description}</p>
            )}
          </Link>
        ))}
      </div>
    </section>
  );
}

/** No stories published yet, and the feed loaded successfully. */
function LaunchState({ categories, settings }: { categories: Category[]; settings?: SiteSettings }) {
  return (
    <>
      <MaintenanceBanner settings={settings} />
      <section className="border-b border-rule bg-cream">
        <div className="shell py-9 sm:py-11">
          <p className="kicker">Launch edition</p>
          <h1 className="mt-2 max-w-2xl font-serif text-[27px] leading-[1.15] font-semibold text-navy sm:text-[33px]">
            Governance, development and community reporting from Nairobi
          </h1>
          <p className="mt-3 max-w-2xl text-[14px] leading-6 text-ink-muted">
            The first edition is being prepared; no stories have been published yet.
          </p>
          <div className="mt-5 flex flex-wrap gap-3">
            <Link href="/about" className="btn btn-primary">
              Editorial standards
            </Link>
            {process.env.RESEND_API_KEY ? (
              <a href="#newsletter" className="btn btn-ghost">
                Get the first edition
              </a>
            ) : null}
          </div>
        </div>
      </section>
      <CategoryGrid categories={categories} />
      <CivicBand />
      <NewsletterSection />
    </>
  );
}

/** The feed failed to load. Never present this as an empty edition. */
function FeedUnavailable() {
  return (
    <section className="shell py-12">
      <p className="kicker">Service notice</p>
      <h1 className="mt-2 max-w-2xl font-serif text-[26px] leading-tight font-semibold text-navy">
        The newsroom feed is temporarily unavailable
      </h1>
      <p className="mt-3 max-w-xl text-[14px] leading-6 text-ink-muted">
        We could not load published stories. This is a connection problem, not an empty edition. Please try
        again shortly.
      </p>
      <Link href="/latest" className="btn btn-primary mt-5">
        Try again
      </Link>
    </section>
  );
}

export default async function HomePage() {
  let data: Awaited<ReturnType<typeof loadHome>> | null = null;
  try {
    data = await loadHome();
  } catch (error) {
    console.error("[home] failed to load published stories", error);
  }

  if (!data) return <FeedUnavailable />;

  const items = data.feed.items;
  const categories = data.categories;
  const settings = data.settings;

  if (!items.length) return <LaunchState categories={categories} settings={settings} />;

  const lead = items.find((item) => item.isEditorsPick) ?? items.find((item) => item.isFeatured) ?? items[0]!;

  const rail = items.slice(1, 5);
  const moreRecent = items.slice(5, 11);
  const editorsPicks = items.filter((item) => item.isEditorsPick && item.id !== lead.id).slice(0, 3);
  const popularItems = data.popular.items.filter((item) => item.viewCount > 0).slice(0, 5);

  const priority = (item: ArticleView) => (item.isEditorsPick ? 2 : item.isFeatured ? 1 : 0);
  const prioritised = [...items].sort((a, b) => priority(b) - priority(a));
  const byCategory = new Map<string, ArticleView[]>();
  for (const item of prioritised) {
    for (const section of [item.category, ...(item.secondaryCategories ?? [])]) {
      const list = byCategory.get(section.slug) ?? [];
      if (list.length < 4) list.push(item);
      byCategory.set(section.slug, list);
    }
  }

  return (
    <>
      <MaintenanceBanner settings={settings} />
      <section className="shell pt-6 pb-10 sm:pt-8">
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              "@context": "https://schema.org",
              "@type": "WebSite",
              name: SITE.name,
              url: canonicalUrl("/"),
              potentialAction: {
                "@type": "SearchAction",
                target: canonicalUrl("/search?q={search_term_string}"),
                "query-input": "required name=search_term_string",
              },
              publisher: {
                "@type": "NewsMediaOrganization",
                name: SITE.publisher.name,
                url: absoluteUrl("/"),
                logo: { "@type": "ImageObject", url: absoluteUrl("/brand/icon-512.png"), width: 512, height: 512 },
              },
            }).replace(/</g, "\\u003c"),
          }}
        />
        <h1 className="mt-2 max-w-2xl font-serif text-[34px] leading-[1.06] font-semibold text-navy sm:text-[46px]">
          Sauti Mtaani News
        </h1>
        <p className="mt-3 max-w-2xl text-[14px] leading-6 text-ink-muted">
          Governance, development and community reporting from Nairobi.
        </p>

        {items.length <= 2 ? (
          <div className="mt-5 flex flex-wrap gap-3">
            <div className={items.length === 2 ? "grid gap-8 md:grid-cols-2 md:divide-x md:divide-rule" : ""}>
              {items.map((item) => (
                <div key={item.id} className={items.length === 2 ? "md:px-6 md:first:pl-0 md:last:pr-0" : ""}>
                  <ArticleCard article={item} variant="lead" priority={item.id === lead.id} />
                </div>
              ))}
            </div>
          </div>
        ) : (
          <>
            <div className="grid gap-8 lg:grid-cols-12 lg:gap-10">
              <div className="lg:col-span-8">
                <ArticleCard article={lead} variant="lead" priority />
              </div>

              <div className="lg:col-span-4">
                <SectionHeading title="Latest news" href="/latest" />
                <div className="mt-4 divide-y divide-rule">
                  {rail.map((item) => (
                    <div key={item.id} className="py-4 first:pt-0">
                      <ArticleCard article={item} variant="compact" />
                    </div>
                  ))}
                </div>

                {popularItems.length > 0 && (
                  <div className="mt-6 border-t border-rule pt-4">
                    <p className="kicker">Most read</p>
                    <ol className="mt-3 space-y-3">
                      {popularItems.map((item, index) => (
                        <li key={item.id} className="flex gap-3">
                          <span className="font-serif text-[20px] leading-none text-orange">
                            {index + 1}
                          </span>
                          <Link href={`/news/${item.slug}`} className="text-[13.5px] leading-5 font-medium text-navy hover:text-orange-ink">
                            {item.headline}
                          </Link>
                        </li>
                      ))}
                    </ol>
                  </div>
                )}
              </div>
            </div>

            {moreRecent.length > 0 && (
              <section className="shell pb-10">
                <SectionHeading title="More recent stories" href="/latest" />
                <div className="mt-5 grid gap-x-8 gap-y-9 sm:grid-cols-2 lg:grid-cols-3">
                  {moreRecent.map((item) => (
                    <ArticleCard key={item.id} article={item} variant="standard" />
                  ))}
                </div>
              </section>
            )}

            {editorsPicks.length > 0 && (
              <section className="border-y border-rule bg-cream">
                <div className="shell py-9">
                  <SectionHeading title="Editor's picks" label="Selected by the desk" />
                  <div className="mt-5 grid gap-8 sm:grid-cols-3">
                    {editorsPicks.map((item) => (
                      <ArticleCard key={item.id} article={item} variant="feature" />
                    ))}
                  </div>
                </div>
              </section>
            )}

            {MODULES.map((module) => {
              const list = byCategory.get(module.slug) ?? [];
              if (!list.length) return null;
              return (
                <section key={module.slug} className="shell py-9">
                  <SectionHeading
                    title={module.label}
                    description={module.description}
                    href={`/section/${module.slug}`}
                    label="Section"
                  />
                  <div className="mt-5 grid gap-x-8 gap-y-9 sm:grid-cols-2 lg:grid-cols-3">
                    {list.slice(0, 3).map((item) => (
                      <ArticleCard key={item.id} article={item} variant="standard" />
                    ))}
                  </div>
                  {list.length > 3 && (
                    <div className="mt-6 divide-y divide-rule border-t border-rule">
                      {list.slice(3).map((item) => (
                        <div key={item.id} className="py-3">
                          <ArticleCard article={item} variant="compact" />
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              );
            })}
          </>
        )}
      </section>

      <CategoryGrid categories={categories} />
      <CivicBand />
      <NewsletterSection />
    </>
  );
}
