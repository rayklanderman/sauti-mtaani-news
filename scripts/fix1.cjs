const fs = require("fs");

// media/process.ts — restore the missing helper call for the AVIF variant.
{
  const p = "lib/media/process.ts";
  let s = fs.readFileSync(p, "utf8");
  s = s.replace(/avif: await .*?, "image\/avif", "hero\.avif"\),/, 'avif: await describe(avifBuffer, "image/avif", "hero.avif"),');
  fs.writeFileSync(p, s);
}

// validation/schemas.ts — close mediaMetaSchema after isPublic.
{
  const p = "lib/validation/schemas.ts";
  let s = fs.readFileSync(p, "utf8");
  if (!/isPublic: checkbox,\s*\n\}\);/.test(s)) {
    s = s.replace("  isPublic: checkbox,\n", "  isPublic: checkbox,\n});\n");
  }
  fs.writeFileSync(p, s);
}

console.log("fixed");
