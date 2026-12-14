const fs = require("fs");
const file = "scripts/fetch-fonts.cjs";
let source = fs.readFileSync(file, "utf8");
source = source.replace(
  /const weight = .*$/m,
  'const weight = block.match(/font-weight:\\s*([^;]+);/)?.[1]?.trim() || "400";',
);
source = source.replace(
  /fs\.writeFileSync\(path\.join\(outDir, file\), .*$/m,
  "fs.writeFileSync(path.join(outDir, file), buffer);\n      faces[faces.length] = { file, weight, style: \"normal\" };",
);
fs.writeFileSync(file, source);
console.log("patched fonts script");
