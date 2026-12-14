import Link from "next/link";

import { ArticleCard } from "@/components/editorial/article-card";
import { SectionHeading } from "@/components/editorial/section-heading";
import { CivicBand } from "@/components/site/civic-band";
import { NewsletterSection } from "@/components/site/newsletter-section";
import { getRepository } from "@/lib/data";
import type { ArticleView, Category } from "@/lib/types";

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

export default async function HomePage() {
  let data: Awaited<ReturnType<typeof loadHome>> | null = null;
  try {
    data = await loadHome();
  } catch (error) {
    console.error("[home] failed to load published stories", error);
  }

  const items = data?.feed.items ?? [];
  const categories = data?.categories ?? [];
  const settings = data?.settings;

  if (!items.length) {
    return (
      <>
        <section className="border-b border-rule bg-cream">
          <div className="shell py-16 sm:py-24">
            <p className="kicker">The first edition</p>
            <h1 className="mt-3 max-w-3xl font-serif text-[38px] leading-[1.05] font-semibold text-navy sm:text-[58px]">
              Reporting on governance, development and community life in [ADDRESS]
            </h1>
            <p className="mt-5 max-w-2xl text-[15px] leading-7 text-ink-muted">
              The newsroom is preparing its first published edition. Subscribe below to receive it when it
              goes live, or read how this publication handles sourcing, corrections and affiliation.
            </p>
            <div className="mt-7 flex flex-wrap gap-3">
              <Link href="/about" className="btn btn-primary">
                Editorial standards
              </Link>
              <a href="#newsletter" className="btn btn-ghost">
                Get the first edition
              </a>
            </div>
          </div>
        </section>

        <CivicBand />
        <NewsletterSection />
      </>
    );
  }

  const lead = items.find((item) => item.isFeatured) ?? items[0]!;
  const rest = items.filter((item) => item.id !== lead.id);
  const rail = rest.slice(0, 4);
  const latest = rest.slice(4, 10);
  const editorsPicks = items.filter((item) => item.isEditorsPick && item.id !== lead.id).slice(0, 3);
  const popularItems = (data?.popular.items ?? []).filter((item) => item.viewCount > 0).slice(0, 5);

  const byCategory = new Map<string, ArticleView[]>();
  for (const item of items) {
    const list = byCategory.get(item.category.slug) ?? [];
    if (list.length < 4) list.push(item);
    byCategory.set(item.category.slug, list);
  }

  return (
    <>
      <section className="shell pt-6 pb-10 sm:pt-8">
        <div className="grid gap-8 lg:grid-cols-12 lg:gap-10">
          <div className="lg:col-span-8">
            <ArticleCard article={lead} variant="lead" priority />
          </div>

          <div className="lg:col-span-4">
            <SectionHeading title="Latest" href="/latest" label="Updated" />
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
                      <span className="font-serif text-[20px] leading-none text-orange">{index + 1}</span>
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
      </section>

      {latest.length > 0 && (
        <section className="shell pb-10">
          <SectionHeading title="Latest news" href="/latest" label="The feed" />
          <div className="mt-5 grid gap-x-8 gap-y-9 sm:grid-cols-2 lg:grid-cols-3">
            {latest.map((item) => (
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

      <section className="shell pb-12 pt-4">
        <SectionHeading title="Browse every section" label="The newsroom" />
        <div className="mt-5 grid gap-px border border-rule bg-rule sm:grid-cols-2 lg:grid-cols-4">
          {(categories as Category[]).map((category) => (
            <Link
              key={category.id}
              href={`/section/${category.slug}`}
              className="group bg-white p-4 transition-colors hover:bg-cream"
            >
              <p className="font-serif text-[18px] font-semibold text-navy group-hover:text-orange-ink">{category.name}</p>
              {category.description && (
                <p className="mt-1 line-clamp-2 text-[12px] leading-5 text-ink-muted">{category.description}</p>
              )}
            </Link>
          ))}
        </div>
      </section>

      <CivicBand />

      {settings?.maintenanceMessage && (
        <div className="border-b border-amber-300 bg-amber-50">
          <div className="shell py-3 text-[13px] text-amber-900">{settings.maintenanceMessage}</div>
        </div>
      )}

      <NewsletterSection />
    </>
  );
}
