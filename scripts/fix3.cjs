const fs = require("fs");

// 1) Repair the [PERSON_NAME] adapter's article payload. Provenance is
//    written on insert only, so later edits cannot wipe it.
{
  const file = "lib/data/supabase.ts";
  let lines = fs.readFileSync(file, "utf8").split(/\r?\n/);
  lines = lines.filter((line) => !line.includes("import_source_url:"));
  const insertIndex = lines.findIndex((line) =>
    line.includes("client.from(\"news_articles\").insert({ ...payload, created_by: actor.id })"),
  );
  if (insertIndex >= 0) {
    lines[insertIndex] =
      "      : client.from(\"news_articles\").insert({ ...payload, created_by: actor.id, import_source_url: input.importSourceUrl ?? null });";
  }
  fs.writeFileSync(file, lines.join("\n"));
}

// 2) Seed script imports.
{
  const file = "scripts/seed.ts";
  let source = fs.readFileSync(file, "utf8");
  source = source.replace(
    'import type { ArticleInput, MediaAsset, RichTextDoc, RichTextNode } from "@/lib/types";',
    'import type { ArticleInput } from "@/lib/data/types";\nimport type { MediaAsset, RichTextDoc, RichTextNode } from "@/lib/types";',
  );
  source = source.replace(
    'import fs from "node:fs";',
    'import fs from "node:fs";\nimport { createClient } from "@supabase/supabase-js";',
  );
  source = source.replace(/\s*const \{ createClient \} = require\([^\n]*\n/, "\n");
  fs.writeFileSync(file, source);
}

console.log("fixed");
