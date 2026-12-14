const fs = require("fs");
const path = require("path");
const sharp = require("sharp");

const outDir = path.join(process.cwd(), "public", "brand");
fs.mkdirSync(outDir, { recursive: true });

const parts = [];
parts.push('<svg width="1200" height="630" viewBox="0 0 1200 630" xmlns="http://www.w3.org/2000/svg">');
parts.push('<rect width="1200" height="630" fill="#0A2342"/>');
parts.push('<rect x="0" y="0" width="1200" height="10" fill="#EA580C"/>');
parts.push('<rect x="72" y="86" width="76" height="76" fill="#EA580C"/>');
parts.push('<circle cx="110" cy="124" r="6" fill="#0A2342"/>');
parts.push('<path d="M110 106a18 18 0 0 1 18 18" fill="none" stroke="#0A2342" stroke-width="5"/>');
parts.push('<path d="M110 94a30 30 0 0 1 30 30" fill="none" stroke="#0A2342" stroke-width="5"/>');
parts.push('<text x="72" y="280" font-family="Georgia, serif" font-size="88" font-weight="bold" fill="#F5F0E8">SAUTI MTAANI</text>');
parts.push('<text x="76" y="356" font-family="Arial, sans-serif" font-size="38" font-weight="bold" fill="#EA580C" letter-spacing="14">NEWS</text>');
parts.push('<line x1="72" y1="424" x2="1128" y2="424" stroke="#F5F0E8" stroke-opacity="0.25"/>');
parts.push('<text x="72" y="482" font-family="Arial, sans-serif" font-size="30" fill="#F5F0E8">Governance · Development · Community</text>');
parts.push('<text x="72" y="562" font-family="Arial, sans-serif" font-size="24" fill="#F5F0E8" fill-opacity="0.6">news.sautimtaani.site</text>');
parts.push("</svg>");

const favicon = [
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48">',
  '<rect width="48" height="48" fill="#0A2342"/>',
  '<path d="M16 23a9 9 0 0 1 9 9" fill="none" stroke="#EA580C" stroke-width="3" stroke-linecap="square"/>',
  '<path d="M16 16a16 16 0 0 1 16 16" fill="none" stroke="#EA580C" stroke-width="3" stroke-linecap="square" opacity="0.85"/>',
  '<path d="M16 9a23 23 0 0 1 23 23" fill="none" stroke="#EA580C" stroke-width="3" stroke-linecap="square" opacity="0.55"/>',
  '<circle cx="16" cy="32" r="3" fill="#F5F0E8"/>',
  "</svg>",
].join("");

fs.writeFileSync(path.join(outDir, "favicon.svg"), favicon);
fs.writeFileSync(path.join(outDir, "logo-mark.svg"), favicon);

sharp(Buffer.from(parts.join("")))
  .jpeg({ quality: 90, mozjpeg: true })
  .toFile(path.join(outDir, "og-default.jpg"))
  .then(() => console.log("brand assets written"))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
