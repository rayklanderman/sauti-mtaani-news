import Link from "next/link";

import type { BreakingStory } from "@/lib/types";

export function BreakingTicker({ stories }: { stories: BreakingStory[] }) {
  if (!stories.length) return null;

  const items = stories.map((story) => {
    const target = story.articleSlug ? `/news/${story.articleSlug}` : story.url;
    return target ? (
      <Link key={story.id} href={target} className="hover:text-orange">
        {story.text}
      </Link>
    ) : (
      <span key={story.id}>{story.text}</span>
    );
  });

  return (
    <div className="ticker border-b border-navy bg-navy text-white">
      <div className="shell flex items-center">
        <p className="flex shrink-0 items-center gap-2 py-2.5 pr-4 text-[10px] font-bold uppercase tracking-[0.16em] text-white">
          <span className="block size-2 bg-orange" aria-hidden="true" />
          Breaking
        </p>
        <div className="relative min-w-0 flex-1 overflow-hidden py-2.5 text-[12.5px] text-white/90">
          <div className="ticker-track">
            {items}
            <span aria-hidden="true" className="text-orange">
              ◆
            </span>
            {items}
          </div>
        </div>
      </div>
    </div>
  );
}
