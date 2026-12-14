import { getRepository } from "@/lib/data";
import type { BreakingStory, Category } from "@/lib/types";

import { SiteFooter } from "@/components/site/site-footer";
import { SiteHeader } from "@/components/site/site-header";

export default async function SiteLayout({ children }: { children: React.ReactNode }) {
  const repo = await getRepository();
  let categories: Category[] = [];
  let breaking: BreakingStory[] = [];

  try {
    [categories, breaking] = await Promise.all([
      repo.listCategories().then((items) => items.filter((category) => category.slug !== "latest-news")),
      repo.listBreakingStories(),
    ]);
  } catch (error) {
    console.error("[site] failed to load navigation data", error);
  }

  return (
    <>
      <SiteHeader categories={categories} breaking={breaking} />
      <main id="main-content">{children}</main>
      <SiteFooter categories={categories} />
    </>
  );
}
