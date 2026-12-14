const fs = require("fs");
const file = "docs/tests/security-tests-2.sql";
let source = fs.readFileSync(file, "utf8");
source = source.replace("join pg_namespace ns on [ADDRESS] = c.relnamespace", "join pg_namespace ns on ns.oid = c.relnamespace");
source = source.replace("editor uuid := '[ADDRESS]-4000-8000-000000000001';", "editor uuid := 'bbbbbbbb-4000-8000-000000000001';");
fs.writeFileSync(file, source);
console.log("patched security tests 2");
