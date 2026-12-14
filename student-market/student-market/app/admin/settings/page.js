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
      ? "Allow companies to register students again?"
      : "Close registration? Companies will no longer be able to register students or change their capacity. They can still see their own list.";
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
      setError("Could not save the setting.");
      return;
    }
    setEnabled(next);
  }

  return (
    <div className="space-y-8">
      <div>
        <h2 className="font-display text-2xl font-semibold text-forest">Settings</h2>
        <p className="text-ink/60">Settings that apply to all companies.</p>
      </div>

      <div className="card space-y-4">
        <div>
          <h3 className="font-medium text-ink">Registration by companies</h3>
          {enabled === null ? (
            <p className="text-ink/50">Loading…</p>
          ) : enabled ? (
            <p className="text-forest">
              Open: companies can register students and change their capacity.
            </p>
          ) : (
            <p className="text-danger">
              Closed: companies can only see their own list. You can still make
              changes as admin.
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
            {saving ? "Saving…" : enabled ? "Close registration" : "Open registration"}
          </button>
        )}
      </div>
    </div>
  );
}
