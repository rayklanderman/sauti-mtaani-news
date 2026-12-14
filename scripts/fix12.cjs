const fs = require("fs");
const file = "lib/publishing.ts";
let lines = fs.readFileSync(file, "utf8").split(/\r?\n/);

lines[56] = '    for (const key of ["hero", "medium", "thumb", "og", "avif"] as const) {';
lines[57] = "      const variant = asset.variants[key];";
lines[58] = "      if (variant) variant.publicUrl = undefined;";
lines[74] = "  const now = new Date().getTime();";
lines[87] = "        null,";

let source = lines.join("\n");
source = source.replace(/actorId: \[PERSON_NAME\]: "scheduler",/g, 'actorId: null,');
source = source.replace(/actorId: \[PERSON_NAME\]/g, "actorId: null,");
fs.writeFileSync(file, source);
console.log("patched publishing");
