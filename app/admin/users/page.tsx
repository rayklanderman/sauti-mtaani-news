import Link from "next/link";

import { removeEditorRoleAction, saveEditorRoleAction } from "@/app/actions/admin";
import { Flash } from "@/components/admin/flash";
import { requireRole } from "@/lib/auth/session";
import { getRepository } from "@/lib/data";
import { EDITOR_ROLES, ROLE_LABELS } from "@/lib/types";

export default async function UsersPage({
  searchParams,
}: {
  searchParams: Promise<{ saved?: string; error?: string; edit?: string }>;
}) {
  await requireRole("admin");
  const params = await searchParams;
  const repo = await getRepository();
  const users = await repo.listEditorRoles();
  const editing = users.find((user) => user.id === params.edit);

  return (
    <div className="space-y-5">
      <div>
        <p className="kicker">Access</p>
        <h1 className="mt-1 font-serif text-[30px] font-semibold text-navy">Newsroom roles</h1>
        <p className="mt-1 text-[13px] text-ink-muted">
          Map an existing Supabase Auth user ID to a role. Accounts and passwords are created only in Supabase Auth.
        </p>
      </div>

      <Flash saved={params.saved === "1"} error={params.error} />

      <div className="overflow-x-auto border border-rule bg-white">
        <table className="w-full text-left text-[13px]">
          <thead className="bg-cream text-[10px] uppercase tracking-[0.1em] text-ink-muted">
            <tr>
              <th className="px-4 py-3">Display name</th>
              <th className="px-4 py-3">Email</th>
              <th className="px-4 py-3">Auth user ID</th>
              <th className="px-4 py-3">Role</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3" />
            </tr>
          </thead>
          <tbody className="divide-y divide-rule">
            {users.map((user) => (
              <tr key={user.id ?? `${user.email}-${user.role}`}>
                <td className="px-4 py-3 font-medium text-navy">{user.displayName}</td>
                <td className="px-4 py-3 text-ink-muted">{user.email ?? "—"}</td>
                <td className="px-4 py-3 font-mono text-[11px] text-ink-muted">{user.id ?? "—"}</td>
                <td className="px-4 py-3 text-ink-muted">{ROLE_LABELS[user.role]}</td>
                <td className="px-4 py-3 text-ink-muted">{user.isActive ? "Active" : "Disabled"}</td>
                <td className="px-4 py-3">
                  <div className="flex items-center justify-end gap-3">
                    {user.id && (
                      <Link
                        href={`/admin/users?edit=${user.id}`}
                        className="text-[11px] font-semibold uppercase tracking-[0.1em] text-orange-ink"
                      >
                        Edit
                      </Link>
                    )}
                    {user.id && (
                      <form action={removeEditorRoleAction}>
                        <input type="hidden" name="userId" value={user.id} />
                        <button type="submit" className="text-[11px] font-semibold uppercase tracking-[0.1em] text-ink-muted">
                          Remove
                        </button>
                      </form>
                    )}
                  </div>
                </td>
              </tr>
            ))}
            {!users.length && (
              <tr>
                <td colSpan={6} className="px-4 py-10 text-center text-ink-muted">
                  No newsroom roles yet. Add the first mapping below.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <form key={editing?.id ?? "new"} action={saveEditorRoleAction} className="space-y-3 border border-rule bg-white p-4">
        <h2 className="font-serif text-lg text-navy">{editing ? `Update ${editing.displayName}` : "Map a user"}</h2>

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="role-user-id" className="label">Supabase auth user ID</label>
            <input
              id="role-user-id"
              name="userId"
              defaultValue={editing?.id ?? ""}
              className="input font-mono text-[12px]"
              placeholder="00000000-0000-4000-8000-000000000000"
              required
            />
            <p className="help">Find this in Supabase Auth. It must be a UUID.</p>
          </div>
          <div>
            <label htmlFor="role-display-name" className="label">Display name</label>
            <input
              id="role-display-name"
              name="displayName"
              defaultValue={editing?.displayName ?? ""}
              className="input"
              required
              minLength={2}
              maxLength={120}
            />
          </div>
        </div>

        <div>
          <label htmlFor="role-role" className="label">Role</label>
          <select id="role-role" name="role" defaultValue={editing?.role ?? "contributor"} className="select max-w-[240px]">
            {EDITOR_ROLES.map((role) => (
              <option key={role} value={role}>{ROLE_LABELS[role]}</option>
            ))}
          </select>
        </div>

        <div className="flex gap-2">
          <button type="submit" className="btn btn-primary">{editing ? "Save role" : "Add role"}</button>
          {editing && <Link href="/admin/users" className="btn btn-ghost">Cancel</Link>}
        </div>
      </form>
    </div>
  );
}
