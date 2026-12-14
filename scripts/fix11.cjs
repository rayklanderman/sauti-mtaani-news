const fs = require("fs");
const file = "lib/publishing.ts";
let source = fs.readFileSync(file, "utf8");
source = source.replace(
  /    const variants = Object\.fromEntries\([\s\S]*?as typeof asset\.variants\);/,
  "    const variants: typeof asset.variants = {};\n    for (const [key, variant] of Object.entries(asset.variants)) {\n      if (!variant) continue;\n      const { publicUrl: _publicUrl, ...rest } = variant;\n      variants[key as keyof typeof asset.variants] = rest;\n    }\n    await repo.setMediaVariants(id, variants);",
);
fs.writeFileSync(file, source);
console.log("simplified withdrawal variants");
