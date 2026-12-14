const fs = require("node:fs");
const cheerio = require("cheerio");

const html = fs.readFileSync("content/raw/legacy-article.html", "utf8");
const $ = cheerio.load(html);
const lines = [];

function walk(el, depth) {
  if (depth > 8) return;
  if (!el || el.type !== "tag") return;
  const $el = $(el);
  const cls = ($el.attr("class") || "").slice(0, 90);
  const id = $el.attr("id") || "";
  const own = $el.clone().children().remove().end().text().replace(/\s+/g, " ").trim().slice(0, 80);
  lines.push(
    "  ".repeat(depth) +
      el.tagName +
      (id ? "#" + id : "") +
      (cls ? "." + cls.split(/\s+/).filter(Boolean).join(".") : "") +
      (own ? " | " + own : ""),
  );
  $el.children().each((_, child) => walk(child, depth + 1));
}

walk($("body")[0], 0);
fs.writeFileSync("content/raw/legacy-outline.txt", lines.join("\n"), "utf8");
console.log("lines", lines.length);
console.log("iframes", $("iframe").length, "images", $("img").length, "tables", $("table").length);
