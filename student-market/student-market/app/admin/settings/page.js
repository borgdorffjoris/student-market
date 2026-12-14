"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabaseClient";

export default function SettingsPage() {
  const [enabled, setEnabled] = useState(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function load() {
    const { data, error: loadError } = await supabase
      .from("app_settings")
      .select("company_editing_enabled")
      .eq("id", true)
      .maybeSingle();
    if (loadError) setError(loadError.message);
    setEnabled(data ? data.company_editing_enabled : true);
  }

  useEffect(() => {
    load();
  }, []);

  async function toggle() {
    const next = !enabled;
    const question = next
      ? "Bedrijven weer laten inschrijven?"
      : "Het inschrijven sluiten? Bedrijven kunnen dan geen leerlingen meer inschrijven of verwijderen en hun maximum niet meer aanpassen. Ze kunnen hun eigen lijst nog wel zien.";
    if (!confirm(question)) return;

    setSaving(true);
    setError("");
    const { data, error: updateError } = await supabase
      .from("app_settings")
      .update({ company_editing_enabled: next })
      .eq("id", true)
      .select();
    setSaving(false);

    if (updateError) {
      setError(updateError.message);
      return;
    }
    if (!data || data.length === 0) {
      setError("De instelling kon niet worden opgeslagen.");
      return;
    }
    setEnabled(next);
  }

  return (
    <div className="space-y-8">
      <div>
        <h2 className="font-display text-2xl font-bold text-forest">Instellingen</h2>
        <p className="text-ink/60">Instellingen die voor alle bedrijven gelden.</p>
      </div>

      <div className="card space-y-4">
        <div>
          <h3 className="font-medium text-ink">Inschrijven door bedrijven</h3>
          {enabled === null ? (
            <p className="text-ink/50">Laden…</p>
          ) : enabled ? (
            <p className="text-forest">
              Open: bedrijven kunnen leerlingen inschrijven en verwijderen en hun
              maximum aanpassen.
            </p>
          ) : (
            <p className="text-danger">
              Gesloten: bedrijven zien alleen nog hun eigen lijst. Als beheerder
              kun je nog wel wijzigingen doen.
            </p>
          )}
        </div>

        {error && <p className="text-sm text-danger">{error}</p>}

        {enabled !== null && (
          <button
            className={enabled ? "btn btn-secondary" : "btn btn-primary"}
            onClick={toggle}
            disabled={saving}
          >
            {saving
              ? "Bezig met opslaan…"
              : enabled
              ? "Inschrijven sluiten"
              : "Inschrijven openen"}
          </button>
        )}
      </div>
    </div>
  );
}
