import { updateSettingsAction } from "@/app/actions/admin";
import { Flash } from "@/components/admin/flash";
import { requireRole } from "@/lib/auth/session";
import { getRepository } from "@/lib/data";

export default async function SettingsPage({
  searchParams,
}: {
  searchParams: Promise<{ saved?: string; error?: string }>;
}) {
  await requireRole("admin");
  const params = await searchParams;
  const repo = await getRepository();
  const settings = await repo.getSettings();

  return (
    <div className="space-y-5">
      <div>
        <p className="kicker">Configuration</p>
        <h1 className="mt-1 font-serif text-[30px] font-semibold text-navy">Site settings</h1>
        <p className="mt-1 text-[13px] text-ink-muted">These values feed the public site, civic data and newsletter consent.</p>
      </div>

      <Flash saved={params.saved === "1"} error={params.error} />

      <form action={updateSettingsAction} className="space-y-5">
        <section className="space-y-3 border border-rule bg-white p-4">
          <h2 className="font-serif text-lg text-navy">Identity</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="settings-site-name" className="label">Site name</label>
              <input id="settings-site-name" name="siteName" defaultValue={settings.siteName} className="input" required minLength={2} maxLength={120} />
            </div>
            <div>
              <label htmlFor="settings-tagline" className="label">Tagline</label>
              <input id="settings-tagline" name="tagline" defaultValue={settings.tagline} className="input" required minLength={2} maxLength={160} />
            </div>
            <div>
              <label htmlFor="settings-contact-email" className="label">Contact email</label>
              <input id="settings-contact-email" name="contactEmail" type="email" defaultValue={settings.contactEmail} className="input" maxLength={254} />
              <p className="help">Leave empty until a verified address exists; the site hides email links without one.</p>
            </div>
            <div>
              <label htmlFor="settings-footer" className="label">Footer note</label>
              <input id="settings-footer" name="footerNote" defaultValue={settings.footerNote} className="input" maxLength={500} />
            </div>
          </div>
          <div>
            <label htmlFor="settings-seo" className="label">Default SEO description</label>
            <textarea id="settings-seo" name="defaultSeoDescription" defaultValue={settings.defaultSeoDescription} rows={2} className="textarea" required minLength={20} maxLength={300} />
          </div>
        </section>

        <section className="space-y-3 border border-rule bg-white p-4">
          <h2 className="font-serif text-lg text-navy">Civic data and polls</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="settings-civic-url" className="label">Civic data URL</label>
              <input id="settings-civic-url" name="civicUrl" type="url" defaultValue={settings.civicUrl} className="input" required maxLength={2048} />
            </div>
            <div>
              <label htmlFor="settings-poll-url" className="label">Poll URL</label>
              <input id="settings-poll-url" name="pollUrl" type="url" defaultValue={settings.pollUrl} className="input" required maxLength={2048} />
            </div>
            <div>
              <label htmlFor="settings-poll-results" className="label">Poll results URL</label>
              <input id="settings-poll-results" name="pollResultsUrl" type="url" defaultValue={settings.pollResultsUrl} className="input" required maxLength={2048} />
            </div>
            <div>
              <label htmlFor="settings-poll-methodology" className="label">Poll methodology URL</label>
              <input id="settings-poll-methodology" name="pollMethodologyUrl" type="url" defaultValue={settings.pollMethodologyUrl} className="input" required maxLength={2048} />
            </div>
            <div>
              <label htmlFor="settings-poll-checked" className="label">Poll data checked</label>
              <input
                id="settings-poll-checked"
                name="pollDataCheckedAt"
                type="date"
                defaultValue={settings.pollDataCheckedAt?.slice(0, 10) ?? ""}
                className="input"
              />
            </div>
          </div>
          <div>
            <label htmlFor="settings-poll-context" className="label">Poll context note</label>
            <textarea id="settings-poll-context" name="pollContextNote" defaultValue={settings.pollContextNote} rows={2} className="textarea" maxLength={1200} />
          </div>
        </section>

        <section className="space-y-3 border border-rule bg-white p-4">
          <h2 className="font-serif text-lg text-navy">Newsletter</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="settings-consent-version" className="label">Consent version</label>
              <input
                id="settings-consent-version"
                name="newsletterConsentVersion"
                defaultValue={settings.newsletterConsentVersion}
                className="input"
                required
                maxLength={40}
              />
            </div>
            <label className="flex items-center gap-2 self-end pb-3 text-[12px]">
              <input type="checkbox" name="newsletterDoubleOptIn" defaultChecked={settings.newsletterDoubleOptIn} /> Require email confirmation
            </label>
          </div>
          <div>
            <label htmlFor="settings-consent-text" className="label">Consent text</label>
            <textarea
              id="settings-consent-text"
              name="newsletterConsentText"
              defaultValue={settings.newsletterConsentText}
              rows={3}
              className="textarea"
              required
              minLength={20}
              maxLength={2000}
            />
          </div>
        </section>

        <section className="space-y-3 border border-rule bg-white p-4">
          <h2 className="font-serif text-lg text-navy">Operations</h2>
          <label className="flex items-center gap-2 text-[12px]">
            <input type="checkbox" name="breakingEnabled" defaultChecked={settings.breakingEnabled} /> Show the breaking-news ticker
          </label>
          <div>
            <label htmlFor="settings-maintenance" className="label">Maintenance message</label>
            <input
              id="settings-maintenance"
              name="maintenanceMessage"
              defaultValue={settings.maintenanceMessage ?? ""}
              className="input"
              maxLength={300}
            />
            <p className="help">Leave blank to keep the public site fully available.</p>
          </div>
        </section>

        <button type="submit" className="btn btn-primary">Save settings</button>
      </form>
    </div>
  );
}
