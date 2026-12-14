"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabaseClient";

export default function SettingsPage() {
  const [enabled, setEnabled] = useState(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const [wipeOpen, setWipeOpen] = useState(false);
  const [wipeText, setWipeText] = useState("");
  const [wiping, setWiping] = useState(false);
  const [wipeError, setWipeError] = useState("");
  const [wipeDone, setWipeDone] = useState(false);

  const [admins, setAdmins] = useState([]);
  const [adminEmail, setAdminEmail] = useState("");
  const [inviting, setInviting] = useState(false);
  const [adminError, setAdminError] = useState("");
  const [adminOk, setAdminOk] = useState("");

  async function load() {
    const { data, error: loadError } = await supabase
      .from("app_settings")
      .select("company_editing_enabled")
      .eq("id", true)
      .maybeSingle();
    if (loadError) setError(loadError.message);
    setEnabled(data ? data.company_editing_enabled : true);
  }

  async function loadAdmins() {
    const { data } = await supabase
      .from("profiles")
      .select("id, email")
      .eq("role", "admin")
      .order("email");
    setAdmins(data || []);
  }

  useEffect(() => {
    load();
    loadAdmins();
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

  async function inviteAdmin(e) {
    e.preventDefault();
    setAdminError("");
    setAdminOk("");
    const email = adminEmail.trim();
    if (!email) return;
    setInviting(true);
    const { data: sessionData } = await supabase.auth.getSession();
    const token = sessionData && sessionData.session ? sessionData.session.access_token : "";
    try {
      const res = await fetch("/api/invite-admin", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer " + token,
        },
        body: JSON.stringify({ email }),
      });
      const json = await res.json();
      if (!res.ok) {
        setAdminError(json.error || "Uitnodigen is niet gelukt.");
      } else {
        setAdminOk("Uitnodiging verstuurd naar " + email + ". Die persoon kiest zelf een wachtwoord.");
        setAdminEmail("");
        loadAdmins();
      }
    } catch (err) {
      setAdminError("Uitnodigen is niet gelukt: " + err.message);
    }
    setInviting(false);
  }

  async function wipeAll() {
    if (wipeText.trim().toUpperCase() !== "VERWIJDEREN") return;
    setWiping(true);
    setWipeError("");
    const { error: rpcError } = await supabase.rpc("delete_all_student_data");
    setWiping(false);
    if (rpcError) {
      setWipeError(
        rpcError.message && rpcError.message.includes("NOT_ADMIN")
          ? "Alleen een beheerder mag dit doen."
          : "Verwijderen is niet gelukt: " + rpcError.message
      );
      return;
    }
    setWipeDone(true);
    setWipeOpen(false);
    setWipeText("");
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

      <div className="card space-y-4">
        <div>
          <h3 className="font-medium text-ink">Beheerders</h3>
          <p className="text-ink/60">
            Beheerders kunnen alles in dit scherm doen. Nodig iemand uit met een
            e-mailadres. Die persoon krijgt een mail en kiest zelf een wachtwoord.
          </p>
        </div>

        {admins.length > 0 && (
          <ul className="list-disc pl-5 text-ink">
            {admins.map((a) => (
              <li key={a.id}>{a.email}</li>
            ))}
          </ul>
        )}

        <form onSubmit={inviteAdmin} className="flex flex-wrap gap-2">
          <input
            className="input flex-1"
            type="email"
            value={adminEmail}
            onChange={(e) => setAdminEmail(e.target.value)}
            placeholder="E-mailadres van de nieuwe beheerder"
            required
          />
          <button className="btn btn-primary" type="submit" disabled={inviting}>
            {inviting ? "Bezig…" : "Beheerder uitnodigen"}
          </button>
        </form>

        {adminError && <p className="text-sm text-danger">{adminError}</p>}
        {adminOk && <p className="text-forest">{adminOk}</p>}
      </div>

      <div className="card space-y-4">
        <div>
          <h3 className="font-medium text-ink">Alle leerlinggegevens verwijderen</h3>
          <p className="text-ink/60">
            Gebruik dit na de stagedag. Alle leerlingen en alle inschrijvingen
            worden verwijderd. De bedrijven blijven staan. Dit kan niet ongedaan
            worden gemaakt. Maak eerst een export als reservekopie en verwijder
            die later ook, want er staan leerlinggegevens in.
          </p>
        </div>

        {wipeDone && (
          <p className="text-forest">Alle leerlinggegevens zijn verwijderd.</p>
        )}
        {wipeError && <p className="text-sm text-danger">{wipeError}</p>}

        {!wipeOpen ? (
          <button
            className="btn btn-danger"
            onClick={() => {
              setWipeOpen(true);
              setWipeDone(false);
              setWipeError("");
            }}
          >
            Alle leerlinggegevens verwijderen
          </button>
        ) : (
          <div className="space-y-3">
            <p className="text-ink">
              Typ het woord <strong>VERWIJDEREN</strong> om te bevestigen.
            </p>
            <input
              className="input"
              value={wipeText}
              onChange={(e) => setWipeText(e.target.value)}
              placeholder="VERWIJDEREN"
              autoComplete="off"
            />
            <div className="flex gap-2">
              <button
                className="btn btn-danger"
                onClick={wipeAll}
                disabled={
                  wiping || wipeText.trim().toUpperCase() !== "VERWIJDEREN"
                }
              >
                {wiping ? "Bezig met verwijderen…" : "Definitief verwijderen"}
              </button>
              <button
                className="btn btn-secondary"
                onClick={() => {
                  setWipeOpen(false);
                  setWipeText("");
                }}
                disabled={wiping}
              >
                Annuleren
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
