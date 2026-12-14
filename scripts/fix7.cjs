const fs = require("fs");

function patch(file, edits) {
  const lines = fs.readFileSync(file, "utf8").split(/\r?\n/);
  for (const [index, text] of edits) lines[index] = text;
  fs.writeFileSync(file, lines.join("\n"));
}

patch("components/admin/editor/article-editor.tsx", [
  [7, 'import { TableKit } from "@tiptap/extension-table";'],
  [8, ""],
  [9, ""],
  [10, ""],
  [291, "  TableKit.configure({ table: { resizable: false } }),"],
  [292, ""],
  [293, ""],
  [294, ""],
]);

{
  const file = "app/actions/subscription.ts";
  const source = fs.readFileSync(file, "utf8");
  if (!source.includes("as confirmAction")) {
    fs.writeFileSync(file, source + "\nexport { subscriptionAction as confirmAction };\n");
  }
}

patch("app/api/cron/publish/route.ts", [[37, "    const repo = await getRepository();"]]);
patch("middleware.ts", [[47, "    const hasLocal = request.cookies.has(\"smn_session\");"]]);

patch("app/actions/auth.ts", [
  [32, "function localUsers(): { email: string; password: string; role: EditorRole; name: string; id: string }[] {"],
  [33, "  const users: { email: string; password: string; role: EditorRole; name: string; id: string }[] = ["],
  [128, ""],
  [147, ""],
]);

console.log("patched");
