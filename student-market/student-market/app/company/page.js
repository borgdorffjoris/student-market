"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabaseClient";

function getDefaultSession() {
  const hour = new Date().getHours();
  return hour < 12 ? "morning" : "afternoon";
}

function fullName(s) {
  return [s.first_name, s.infix, s.last_name].filter(Boolean).join(" ");
}

function sessionNl(s) {
  return s === "morning" ? "ochtend" : "middag";
}

function isSessionFull(err) {
  return String(err?.message || "").includes("SESSION_FULL");
}

function isEditingClosed(err) {
  return String(err?.message || "").includes("EDITING_CLOSED");
}

const CLOSED_TEXT =
  "Het inschrijven is gesloten. Je kunt geen leerlingen meer inschrijven of verwijderen en je maximum niet meer aanpassen.";

export default function CompanyPage() {
  const [userId, setUserId] = useState(null);
  const [studentNumber, setStudentNumber] = useState("");
  const [status, setStatus] = useState(null); // { type: 'ok'|'error', text }
  const [busy, setBusy] = useState(false);
  const [registered, setRegistered] = useState([]);
  const [loading, setLoading] = useState(true);
  const [session, setSession] = useState(getDefaultSession());
  const [pending, setPending] = useState(null); // { student, session, otherCompany }
  const [fullInfo, setFullInfo] = useState(null); // { session, max, overriding }
  const [toDelete, setToDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [capacityOpen, setCapacityOpen] = useState(false);
  const [editingEnabled, setEditingEnabled] = useState(true);

  const [maxMorning, setMaxMorning] = useState(null);
  const [maxAfternoon, setMaxAfternoon] = useState(null);
  const [morningInput, setMorningInput] = useState("");
  const [afternoonInput, setAfternoonInput] = useState("");
  const [savingMax, setSavingMax] = useState(false);
  const [maxMessage, setMaxMessage] = useState("");

  async function load() {
    const {
      data: { session: authSession },
    } = await supabase.auth.getSession();
    if (!authSession) return;
    setUserId(authSession.user.id);

    const { data: settings } = await supabase
      .from("app_settings")
      .select("company_editing_enabled")
      .eq("id", true)
      .maybeSingle();
    setEditingEnabled(settings?.company_editing_enabled ?? true);

    const { data: profile } = await supabase
      .from("profiles")
      .select("max_morning, max_afternoon")
      .eq("id", authSession.user.id)
      .maybeSingle();
    setMaxMorning(profile?.max_morning ?? null);
    setMaxAfternoon(profile?.max_afternoon ?? null);
    setMorningInput(profile?.max_morning ?? "");
    setAfternoonInput(profile?.max_afternoon ?? "");

    const { data } = await supabase
      .from("registrations")
      .select("id, session, created_at, students(student_number, first_name, infix, last_name)")
      .eq("company_id", authSession.user.id)
      .order("created_at", { ascending: false });

    setRegistered(data || []);
    setLoading(false);
  }

  useEffect(() => {
    load();
  }, []);

  const morningCount = registered.filter((r) => r.session === "morning").length;
  const afternoonCount = registered.filter((r) => r.session === "afternoon").length;

  function maxFor(sessionName) {
    return sessionName === "morning" ? maxMorning : maxAfternoon;
  }

  async function handleSaveMax(e) {
    e.preventDefault();
    setSavingMax(true);
    setMaxMessage("");

    const morningValue = morningInput === "" ? null : Number(morningInput);
    const afternoonValue = afternoonInput === "" ? null : Number(afternoonInput);

    const { error } = await supabase
      .from("profiles")
      .update({ max_morning: morningValue, max_afternoon: afternoonValue })
      .eq("id", userId);

    setSavingMax(false);
    if (error) {
      if (isEditingClosed(error)) {
        setEditingEnabled(false);
        setMaxMessage(CLOSED_TEXT);
      } else {
        setMaxMessage(error.message);
      }
    } else {
      setMaxMorning(morningValue);
      setMaxAfternoon(afternoonValue);
      setMaxMessage("Opgeslagen.");
    }
  }

  async function handleRegister(e) {
    e.preventDefault();
    setStatus(null);
    const number = studentNumber.trim();
    if (!number) return;

    setBusy(true);

    const { data: student, error: findError } = await supabase
      .from("students")
      .select("id, first_name, infix, last_name, student_number")
      .eq("student_number", number)
      .maybeSingle();

    if (findError || !student) {
      setStatus({
        type: "error",
        text: `Er is geen leerling gevonden met nummer "${number}".`,
      });
      setBusy(false);
      return;
    }

    const { error: insertError } = await supabase.from("registrations").insert({
      student_id: student.id,
      company_id: userId,
      session,
    });

    if (insertError) {
      if (isEditingClosed(insertError)) {
        setEditingEnabled(false);
        setStatus({ type: "error", text: CLOSED_TEXT });
      } else if (isSessionFull(insertError)) {
        setFullInfo({ session, max: maxFor(session), overriding: false });
      } else if (insertError.code === "23505") {
        // Al ingeschreven voor dit dagdeel: is dat bij ons zelf of bij een ander bedrijf?
        const { data: own } = await supabase
          .from("registrations")
          .select("id")
          .eq("student_id", student.id)
          .eq("session", session)
          .eq("company_id", userId)
          .maybeSingle();

        if (own) {
          setStatus({
            type: "error",
            text: `${fullName(student)} is al bij jou ingeschreven voor de ${sessionNl(session)}.`,
          });
        } else {
          const { data: otherName } = await supabase.rpc("registration_company_name", {
            p_student_id: student.id,
            p_session: session,
          });
          setPending({ student, session, otherCompany: otherName || null });
        }
      } else {
        setStatus({ type: "error", text: insertError.message });
      }
      setBusy(false);
      return;
    }

    setBusy(false);
    setStatus({
      type: "ok",
      text: `${fullName(student)} (${student.student_number}) is ingeschreven voor de ${sessionNl(session)}.`,
    });
    setStudentNumber("");
    load();
  }

  async function handleOverride() {
    if (!pending) return;
    const { student, session: pendingSession } = pending;

    setBusy(true);
    const { error } = await supabase.rpc("overwrite_registration", {
      p_student_id: student.id,
      p_session: pendingSession,
    });
    setBusy(false);
    setPending(null);

    if (error) {
      if (isEditingClosed(error)) {
        setEditingEnabled(false);
        setStatus({ type: "error", text: CLOSED_TEXT });
      } else if (isSessionFull(error)) {
        setFullInfo({
          session: pendingSession,
          max: maxFor(pendingSession),
          overriding: true,
        });
      } else {
        setStatus({ type: "error", text: error.message });
      }
      return;
    }

    setStatus({
      type: "ok",
      text: `${fullName(student)} (${student.student_number}) is ingeschreven voor de ${sessionNl(pendingSession)}. De eerdere inschrijving is vervangen.`,
    });
    setStudentNumber("");
    load();
  }

  async function handleDelete() {
    if (!toDelete) return;
    const reg = toDelete;

    setDeleting(true);
    const { data, error } = await supabase
      .from("registrations")
      .delete()
      .eq("id", reg.id)
      .eq("company_id", userId)
      .select("id");
    setDeleting(false);
    setToDelete(null);

    if (error) {
      if (isEditingClosed(error)) {
        setEditingEnabled(false);
        setStatus({ type: "error", text: CLOSED_TEXT });
      } else {
        setStatus({ type: "error", text: error.message });
      }
      return;
    }

    if (!data || data.length === 0) {
      setStatus({
        type: "error",
        text: "De inschrijving kon niet worden verwijderd. Ververs de pagina en probeer het opnieuw.",
      });
      load();
      return;
    }

    setStatus({
      type: "ok",
      text: `De inschrijving van ${
        reg.students ? fullName(reg.students) : "de leerling"
      } voor de ${sessionNl(reg.session)} is verwijderd.`,
    });
    load();
  }

  return (
    <div className="space-y-8">
      <div>
        <h2 className="font-display text-2xl font-bold text-forest">
          Leerling inschrijven
        </h2>
        <p className="text-ink/60">Kies het dagdeel en voer een leerlingnummer in.</p>
      </div>

      {!editingEnabled && (
        <div className="card space-y-1">
          <p className="font-medium text-ink">Inschrijven gesloten</p>
          <p className="text-ink/70">
            Je kunt geen leerlingen meer inschrijven en je maximum niet meer
            aanpassen. Je ziet hieronder nog wel je ingeschreven leerlingen.
          </p>
        </div>
      )}

      <div className="flex gap-2">
        <button
          className={session === "morning" ? "btn btn-primary" : "btn btn-secondary"}
          onClick={() => setSession("morning")}
        >
          Ochtend {maxMorning != null && `(${morningCount}/${maxMorning})`}
        </button>
        <button
          className={session === "afternoon" ? "btn btn-primary" : "btn btn-secondary"}
          onClick={() => setSession("afternoon")}
        >
          Middag {maxAfternoon != null && `(${afternoonCount}/${maxAfternoon})`}
        </button>
      </div>

      <form onSubmit={handleRegister} className="card flex flex-col gap-3 sm:flex-row">
        <input
          className="input"
          placeholder="Leerlingnummer"
          value={studentNumber}
          onChange={(e) => setStudentNumber(e.target.value)}
          disabled={!editingEnabled}
          autoFocus
        />
        <button
          className="btn btn-primary whitespace-nowrap"
          disabled={busy || !editingEnabled}
        >
          {busy ? "Controleren…" : `Inschrijven voor de ${sessionNl(session)}`}
        </button>
      </form>

      {status && (
        <p className={status.type === "ok" ? "text-forest" : "text-danger"}>
          {status.text}
        </p>
      )}

      <details
        className="card"
        open={capacityOpen}
        onToggle={(e) => setCapacityOpen(e.currentTarget.open)}
      >
        <summary className="cursor-pointer font-medium text-ink">
          Jouw maximum per dagdeel
        </summary>
        <form onSubmit={handleSaveMax} className="mt-4 flex flex-wrap items-end gap-3">
          <div>
            <label className="mb-1 block text-sm text-ink/70">Maximum in de ochtend</label>
            <input
              type="number"
              min="0"
              className="input w-36"
              placeholder="Onbeperkt"
              value={morningInput}
              onChange={(e) => setMorningInput(e.target.value)}
              disabled={!editingEnabled}
            />
          </div>
          <div>
            <label className="mb-1 block text-sm text-ink/70">Maximum in de middag</label>
            <input
              type="number"
              min="0"
              className="input w-36"
              placeholder="Onbeperkt"
              value={afternoonInput}
              onChange={(e) => setAfternoonInput(e.target.value)}
              disabled={!editingEnabled}
            />
          </div>
          <button className="btn btn-primary" disabled={savingMax || !editingEnabled}>
            {savingMax ? "Opslaan…" : "Opslaan"}
          </button>
          {maxMessage && <span className="text-sm text-forest">{maxMessage}</span>}
        </form>
        <p className="mt-2 text-sm text-ink/50">Laat een veld leeg voor geen limiet.</p>
      </details>

      <div>
        <h3 className="mb-3 font-medium text-ink">Jouw ingeschreven leerlingen</h3>
        {loading ? (
          <p className="text-ink/50">Laden…</p>
        ) : registered.length === 0 ? (
          <p className="text-ink/50">Nog niemand.</p>
        ) : (
          <table className="table-base">
            <thead>
              <tr>
                <th>Leerlingnr.</th>
                <th>Naam</th>
                <th>Dagdeel</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {registered.map((r) => (
                <tr key={r.id}>
                  <td>{r.students?.student_number}</td>
                  <td>{r.students ? fullName(r.students) : ""}</td>
                  <td className="capitalize">{sessionNl(r.session)}</td>
                  <td className="whitespace-nowrap">
                    {editingEnabled && (
                      <button
                        className="text-sm text-danger underline"
                        onClick={() => setToDelete(r)}
                      >
                        Verwijderen
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {pending && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4">
          <div className="card w-full max-w-sm space-y-4">
            <h3 className="font-display text-xl font-bold text-forest">
              Inschrijving vervangen?
            </h3>
            <p className="text-ink/70">
              {fullName(pending.student)} is al ingeschreven voor de{" "}
              {sessionNl(pending.session)} bij{" "}
              {pending.otherCompany || "een ander bedrijf"}. Wil je die
              inschrijving vervangen door die van jou?
            </p>
            <div className="flex gap-2">
              <button
                className="btn btn-primary"
                onClick={handleOverride}
                disabled={busy}
              >
                {busy ? "Bezig…" : "Ja, vervangen"}
              </button>
              <button
                className="btn btn-secondary"
                onClick={() => setPending(null)}
                disabled={busy}
              >
                Nee, annuleren
              </button>
            </div>
          </div>
        </div>
      )}

      {fullInfo && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4">
          <div className="card w-full max-w-sm space-y-4">
            <h3 className="font-display text-xl font-bold text-forest">
              Maximum bereikt
            </h3>
            <p className="text-ink/70">
              Je hebt{" "}
              {fullInfo.max != null
                ? `het maximum van ${fullInfo.max} leerlingen`
                : "je maximum"}{" "}
              voor de {sessionNl(fullInfo.session)} bereikt. Je kunt deze leerling
              pas inschrijven als je je maximum hebt aangepast. Pas het aan onder
              &quot;Jouw maximum per dagdeel&quot; en probeer het dan opnieuw.
            </p>
            {fullInfo.overriding && (
              <p className="text-sm text-ink/60">
                De bestaande inschrijving bij het andere bedrijf is niet gewijzigd.
              </p>
            )}
            <div className="flex gap-2">
              <button
                className="btn btn-primary"
                onClick={() => {
                  setFullInfo(null);
                  setCapacityOpen(true);
                }}
              >
                Maximum aanpassen
              </button>
              <button className="btn btn-secondary" onClick={() => setFullInfo(null)}>
                Sluiten
              </button>
            </div>
          </div>
        </div>
      )}

      {toDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4">
          <div className="card w-full max-w-sm space-y-4">
            <h3 className="font-display text-xl font-bold text-forest">
              Inschrijving verwijderen?
            </h3>
            <p className="text-ink/70">
              Weet je zeker dat je de inschrijving van{" "}
              {toDelete.students ? fullName(toDelete.students) : "deze leerling"} voor
              de {sessionNl(toDelete.session)} wilt verwijderen? Dit kun je niet
              ongedaan maken, maar je kunt de leerling daarna opnieuw inschrijven.
            </p>
            <div className="flex gap-2">
              <button
                className="btn btn-primary"
                onClick={handleDelete}
                disabled={deleting}
              >
                {deleting ? "Bezig…" : "Ja, verwijderen"}
              </button>
              <button
                className="btn btn-secondary"
                onClick={() => setToDelete(null)}
                disabled={deleting}
              >
                Annuleren
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
