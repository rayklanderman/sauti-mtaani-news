const fs = require("fs");
const path = require("path");

const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/124.0 Safari/537.36";

const families = [
  { name: "newsreader", family: "Newsreader" },
  { name: "inter", family: "Inter" },
];

const outDir = path.join(process.cwd(), "public", "fonts");
fs.mkdirSync(outDir, { recursive: true });

(async () => {
  for (const item of families) {
    const url = `https://fonts.googleapis.com/css2?family=${item.family}:wght@400;500;600;700&display=swap`;
    const css = await (await fetch(url, { headers: { "user-agent": UA } })).text();
    const blocks = css.split("@font-face").slice(1);
    const faces = [];
    let index = 0;
    for (const block of blocks) {
      if (!/unicode-range:\s*U\+0000-00FF/.test(block)) continue;
      const fileUrl = block.match(/url\((https:[^)]+)\)/)?.[1];
      const weight = block.match(/font-weight:\s*([^;]+);/)?.[1]?.trim() || "400";
      if (!fileUrl) continue;
      index += 1;
      const file = `${item.name}-${weight}-${index}.woff2`;
      const response = await fetch(fileUrl, { headers: { "user-agent": UA } });
      const buffer = Buffer.from(await response.arrayBuffer());
      fs.writeFileSync(path.join(outDir, file), buffer);
      faces[faces.length] = { file, weight, style: "normal" };
      faces.push({ file, weight, style: "normal" });
    }
    fs.writeFileSync(path.join(outDir, `${item.name}-faces.json`), JSON.stringify(faces, null, 2));
    console.log(item.name, faces.length, "faces");
  }
})();
