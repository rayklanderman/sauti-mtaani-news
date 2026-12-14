import { ArticleForm } from "@/components/admin/article-form";

import { requireUser } from "@/lib/auth/session";
import { getRepository } from "@/lib/data";

export default async function NewArticlePage() {
  const user = await requireUser();
  const repo = await getRepository();
  const [categories, authors, tags, media] = await Promise.all([
    repo.listAllCategories(),
    repo.listAllAuthors(),
    repo.listAllTags(),
    repo.listMedia({ perPage: 100 }),
  ]);

  return (
    <div className="space-y-5">
      <div>
        <p className="kicker">Editorial</p>
        <h1 className="mt-1 font-serif text-[30px] font-semibold text-navy">New article</h1>
      </div>
      <ArticleForm
        article={null}
        featuredMedia={null}
        ogMedia={null}
        tagIds={[]}
        categories={categories}
        authors={authors}
        tags={tags}
        media={media.items}
        role={user.role}
        previewUrl={null}
      />
    </div>
  );
}
