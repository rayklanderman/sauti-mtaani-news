const fs = require("fs");
const file = "middleware.ts";
const lines = fs.readFileSync(file, "utf8").split(/\r?\n/);
const index = lines.findIndex((line) => line.includes("connect.push(new URL(url).origin.replace"));
if (index >= 0) lines[index] = "      connect.push(new URL(url).origin);";
fs.writeFileSync(file, lines.join("\n"));
console.log("middleware fixed");
