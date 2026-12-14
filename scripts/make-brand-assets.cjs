const fs = require("fs");
const path = require("path");
const sharp = require("sharp");

const outDir = path.join(process.cwd(), "public", "brand");
fs.mkdirSync(outDir, { recursive: true });

const svg = `<svg width="1200" height="630" viewBox="0 0 1200 630" xmlns="http://www.w3.org/2000/svg">
  <rect width="1200" height="630" fill="#0A2342"/>
  <rect x="0" y="0" width="1200" height="10" fill="#EA580C"/>
  <rect x="72" y="86" width="76" height="76" fill="#EA580C"/>
  <g transform="translate(26 26) scale(1.02)">
    <path d="M16 23a9 9 0 0 1 9 9" fill="none" stroke="#0A2342" stroke-width="2.6"/>
    <path d="M16 17a15 15 0 0 1 15 15" fill="none" stroke="#0A2342" stroke-width="2.6"/>
    <path d="M16 11a21 21 0 0 1 21 21" fill="none" stroke="#0A2342" stroke-width="2.6"/>
    <circle cx="16" cy="32" r="2.8" fill="#0A2342"/>
  </g>
  <text x="72" y="272" font-family="Georgia, serif" font-size="86" font-weight="bold" fill="#F5F0E8" letter-spacing="-1">SAUTI MTAANI</text>
  <text x="76" y="352" font-family="Arial, sans-serif" font-size="40" font-weight="bold" fill="#EA580C" letter-spacing="14">NEWS</text>
  <line x1="72" y1="420" x2="1128" y2="420" stroke="#F5F0E8" stroke-opacity="0.25" stroke-width="1"/>
  <text x="72" y="478" font-family="Arial, sans-serif" font-size="30" fill="#F5F0E8">Governance · Development · Community</text>
  <text x="72" y="560" font-family="Arial, sans-serif" font-size="24" fill="#F5F0E8" fill-opacity="0.6">news.sautimtaani.site</text>
</svg>`;

const favicon = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48">
  <rect width="48" height="48" fill="#0A2342"/>
  <path d="M16 23a9 9 0 0 1 9 9" fill="none" stroke="#EA580C" stroke-width="3" stroke-linecap="square"/>
  <path d="M16 16a16 16 0 0 1 16 16" fill="none" stroke="#EA580C" stroke-width="3" stroke-linecap="square" opacity="0.85"/>
  <path d="M16 9a23 23 0 0 1 23 23" fill="none" stroke="#EA580C" stroke-width="3" stroke-linecap="square" opacity="0.55"/>
  <circle cx="16" cy="32" r="3" fill="#F5F0E8"/>
</svg>`;

fs.writeFileSync(path.join(outDir, "favicon.svg"), favicon);
fs.writeFileSync(path.join(outDir, "logo-mark.svg"), favicon);

sharp(Buffer.from(svg))
  .jpeg({ quality: 90, mozjpeg: true })
  .toFile(path.join(outDir, "og-default.jpg"))
  .then(() => console.log("brand assets written"))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
