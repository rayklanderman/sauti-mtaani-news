const fs = require("fs");
const file = "lib/publishing.ts";
const lines = fs.readFileSync(file, "utf8").split(/\r?\n/);
const out = [];
for (const line of lines) {
  out.push(line);
  if (line.trim() === "actorId: null,") {
    out.push('        actorEmail: "scheduler",');
  }
}
fs.writeFileSync(file, out.join("\n"));
console.log("added actorEmail");
