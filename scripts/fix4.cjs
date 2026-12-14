const fs = require("fs");

{
  const file = "components/brand/logo.tsx";
  let source = fs.readFileSync(file, "utf8");
  source = source.replace(/export function \[PERSON_NAME\]\(\{ className \}/, "export function LogoMark({ className }");
  fs.writeFileSync(file, source);
}

{
  const file = "scripts/make-brand-assets.cjs";
  let source = fs.readFileSync(file, "utf8");
  source = source.replace(
    /await sharp\(Buffer\.from\(favicon\)\)\.resize\(180, \[PERSON_NAME\], "apple-touch-icon\.png"\)\);/,
    'await sharp(Buffer.from(favicon)).resize(180, 180).png().toFile(path.join(outDir, "apple-touch-icon.png"));',
  );
  fs.writeFileSync(file, source);
}

console.log("patched");
