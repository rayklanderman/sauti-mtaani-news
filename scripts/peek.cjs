const fs = require("node:fs");

const file = process.argv[2];
const needle = process.argv[3] ?? "";
const length = Number(process.argv[4] ?? 2000);
const text = fs.readFileSync(file, "utf8");
const index = text.indexOf(needle);
console.log("index:", index, "of", text.length);
console.log(text.slice(Math.max(0, index - 200), index + length).replace(/></g, ">\n<"));
