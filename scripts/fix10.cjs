const fs = require("fs");
const file = "lib/data/supabase.ts";
const lines = fs.readFileSync(file, "utf8").split(/\r?\n/);
lines[820] = "        updated_by: actor.id,";
lines[821] = "      })";
fs.writeFileSync(file, lines.join("\n"));
console.log("patched supabase publishIfScheduled");
