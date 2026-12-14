const fs = require("fs");
const path = require("path");
const sharp = require("sharp");

const outDir = path.join(process.cwd(), "public", "brand");
fs.mkdirSync(outDir, { recursive: true });

// The authentic Sauti Mtaani mark, taken from the civic platform header SVG:
// rounded orange-outlined square, four sound-wave bars and the broadcast dot.
const markBody = [
  '<rect x="1" y="1" width="46" height="46" rx="10" fill="none" stroke="#F97316" stroke-width="2"/>',
  '<g stroke="#EA580C" stroke-width="4" stroke-linecap="round">',
  '<path d="M12 19v10"/><path d="M20 13v22"/><path d="M28 17v14"/><path d="M36 21v6"/>',
  "</g>",
  '<circle cx="36" cy="9" r="3" fill="#F28C28"/>',
].join("");

const mark = (x, y, size) =>
  `<g transform="translate(${x} ${y}) scale(${size / 48})">${markBody}</g>`;

const svg = (body, width = 48, height = 48) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}">${body}</svg>`;

// Transparent mark for inline/logo use.
fs.writeFileSync(path.join(outDir, "logo-mark.svg"), svg(markBody));

// Favicon: the same mark on navy so it stays legible in light and dark tabs.
const favicon = svg(`<rect width="48" height="48" rx="8" fill="#0A2342"/>${markBody}`);
fs.writeFileSync(path.join(outDir, "favicon.svg"), favicon);

// Social card: navy field, orange rule, authentic mark, typeset NEWS designation.
const og = [
  '<svg width="1200" height="630" viewBox="0 0 1200 630" xmlns="http://www.w3.org/2000/svg">',
  '<rect width="1200" height="630" fill="#0A2342"/>',
  '<rect x="0" y="0" width="1200" height="10" fill="#EA580C"/>',
  mark(72, 86, 76),
  '<text x="72" y="280" font-family="Georgia, serif" font-size="88" font-weight="bold" fill="#F5F0E8">SAUTI MTAANI</text>',
  '<text x="76" y="356" font-family="Arial, sans-serif" font-size="38" font-weight="bold" fill="#EA580C" letter-spacing="14">NEWS</text>',
  '<line x1="72" y1="424" x2="1128" y2="424" stroke="#F5F0E8" stroke-opacity="0.25"/>',
  '<text x="72" y="482" font-family="Arial, sans-serif" font-size="30" fill="#F5F0E8">Governance · Development · Community</text>',
  '<text x="72" y="562" font-family="Arial, sans-serif" font-size="24" fill="#F5F0E8" fill-opacity="0.6">news.sautimtaani.site</text>',
  "</svg>",
].join("");

const apple = svg(`<rect width="180" height="180" fill="#0A2342"/>${mark(24, 24, 132)}`, 180, 180);

Promise.all([
  sharp(Buffer.from(og)).jpeg({ quality: 90, mozjpeg: true }).toFile(path.join(outDir, "og-default.jpg")),
  sharp(Buffer.from(apple)).png().toFile(path.join(outDir, "apple-touch-icon.png")),
])
  .then(() => console.log("brand assets written"))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
