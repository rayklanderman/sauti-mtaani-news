/**
 * Provisions a newsroom account: creates (or reuses) a Supabase Auth user and
 * maps it to a news-specific role. Run by an operator, never from the app.
 *
 *   npm run admin:create -- --email editor@example.org --role editor \
 *     --name "News Editor" --password "a-long-initial-password"
 *
 * Requires SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY. No password is printed;
 * the operator supplies it and should require a reset at first sign-in.
 */
import { createClient } from "@supabase/supabase-js";

const ROLES = ["admin", "editor", "contributor"] as const;

function arg(name: string): string | undefined {
  const index = process.argv.indexOf(`--${name}`);
  return index >= 0 ? process.argv[index + 1] : undefined;
}

const email = arg("email")?.trim().toLowerCase();
const role = arg("role")?.trim();
const name = arg("name")?.trim();
const password = arg("password");

if (!email || !role || !name || !password) {
  console.error("Usage: npm run admin:create -- --email <email> --role admin|editor|contributor --name \"Display Name\" --password <password>");
  process.exit(1);
}
if (!ROLES.includes(role as (typeof ROLES)[number])) {
  console.error(`Role must be one of: ${ROLES.join(", ")}`);
  process.exit(1);
}
if (password.length < 12) {
  console.error("Use a password of at least 12 characters.");
  process.exit(1);
}

const url = process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !serviceKey) {
  console.error("SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required.");
  process.exit(1);
}

const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });

async function findUserId(): Promise<string | null> {
  for (let page = 1; page <= 20; page += 1) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw error;
    const match = data.users.find((user) => user.email?.toLowerCase() === email);
    if (match) return match.id;
    if (data.users.length < 200) return null;
  }
  return null;
}

async function main() {
const existingId = await findUserId();
const userId =
  existingId ??
  (
    await admin.auth.admin.createUser({
      email: email as string,
      password,
      email_confirm: true,
      user_metadata: { display_name: name },
    })
  ).data.user?.id;

if (!userId) {
  console.error("The account could not be created or found.");
  process.exit(1);
}

const { error } = await admin
  .from("news_editor_roles")
  .upsert({ user_id: userId, role, display_name: name, is_active: true }, { onConflict: "user_id" });

if (error) {
  console.error(`Role assignment failed: ${error.message}`);
  process.exit(1);
}

console.log(`${existingId ? "Updated" : "Created"} newsroom ${role} account for ${email}.`);
console.log("This account is separate from the civic platform; no civic permissions were granted.");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
