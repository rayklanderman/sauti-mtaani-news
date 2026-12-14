const fs = require("fs");
const fixes = JSON.parse(fs.readFileSync("scripts/fixes.json", "utf8"));
for (const fix of fixes) {
  const lines = fs.readFileSync(fix.file, "utf8").split(/\r?\n/);
  lines[fix.line] = fix.text;
  fs.writeFileSync(fix.file, lines.join("\n"));
}
console.log("applied", fixes.length, "line fixes");
