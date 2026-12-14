const fs = require("fs");
const files = [
  "lib/env.server.ts",
  "lib/data/index.ts",
  "lib/data/filesystem.ts",
  "lib/data/supabase.ts",
  "lib/supabase/server.ts",
  "lib/supabase/admin.ts",
  "lib/auth/session.ts",
  "lib/media/process.ts",
  "lib/media/storage.ts",
];
for (const file of files) {
  const source = fs.readFileSync(file, "utf8");
  const next = source.replace(/^import "server-only";\r?\n\r?\n/, "");
  if (next !== source) fs.writeFileSync(file, next);
}
console.log("removed server-only guards from " + files.length + " modules");
