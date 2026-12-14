"use client";

import { useEffect } from "react";

export default function ViewTracker({ articleId, slug }: { articleId: string; slug: string }) {
  useEffect(() => {
    const key = "smn-view:" + slug + ":" + new Date().toISOString().slice(0, 10);
    try {
      if (sessionStorage.getItem(key)) return;
      sessionStorage.setItem(key, "1");
    } catch {
      // Storage may be unavailable.
    }

    const body = JSON.stringify({ articleId });
    void fetch("/api/views", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body,
      keepalive: true,
    });
  }, [articleId, slug]);

  return null;
}
