"use client";

import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabaseClient";

function nameOf(c) {
  return c.company_name || c.email || "";
}

function isOverMax(c) {
  return (
    (c.max_morning != null && c.morning > c.max_morning) ||
    (c.max_afternoon != null && c.afternoon > c.max_afternoon)
  );
}

export default function CompaniesPage() {
  const [companies, setCompanies] = useState([]);
  const [counts, setCounts] = useState({});
  const [loading, setLoading] = useState(true);

  const [sortKey, setSortKey] = useState("name");
  const [sortDir, setSortDir] = useState("asc");
  const [onlyBoth, setOnlyBoth] = useState(false);
  const [onlyOver, setOnlyOver] = useState(false);

  const [email, setEmail] = useState("");
  const [companyName, setCompanyName] = useState("");
  const [sending, setSending] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const [editingId, setEditingId] = useState(null);
  const [editName, setEditName] = useState("");
  const [editEmail, setEditEmail] = useState("");
  const [editMorning, setEditMorning] = useState("");
  const [editAfternoon, setEditAfternoon] = useState("");
  const [savingEdit, setSavingEdit] = useState(false);
  const [editError, setEditError] = useState("");

  async function authHeader() {
    const {
      data: { session },
    } = await supabase.auth.getSession();
    return { Authorization: `Bearer ${session?.access_token}` };
  }

  async function load() {
    setLoading(true);
    const { data } = await supabase
      .from("profiles")
      .select("id, email, company_name, max_morning, max_afternoon, created_at")
      .eq("role", "company")
      .order("created_at", { ascending: false });
    setCompanies(data || []);

    const { data: regs } = await supabase
      .from("registrations")
      .select("company_id, session");
    const c = {};
    (regs || []).forEach((r) => {
      if (!c[r.company_id]) c[r.company_id] = { morning: 0, afternoon: 0 };
      c[r.company_id][r.session] += 1;
    });
    setCounts(c);

    setLoading(false);
  }

  useEffect(() => {
    load();
  }, []);

  const withCounts = useMemo(
    () =>
      companies.map((c) => {
        const morning = counts[c.id]?.morning || 0;
        const afternoon = counts[c.id]?.afternoon || 0;
        return { ...c, morning, afternoon, total: morning + afternoon };
      }),
    [companies, counts]
  );

  const overCount = useMemo(
    () => withCounts.filter(isOverMax).length,
    [withCounts]
  );

  const shown = useMemo(() => {
    let list = withCounts;

    if (onlyBoth) {
      list = list.filter((c) => c.morning > 0 && c.afternoon > 0);
    }
    if (onlyOver) {
      list = list.filter(isOverMax);
    }

    const dir = sortDir === "asc" ? 1 : -1;
    return [...list].sort((a, b) => {
      if (sortKey === "name") {
        return dir * nameOf(a).localeCompare(nameOf(b));
      }
      const diff = a[sortKey] - b[sortKey];
      if (diff !== 0) return dir * diff;
      return nameOf(a).localeCompare(nameOf(b));
    });
  }, [withCounts, sortKey, sortDir, onlyBoth, onlyOver]);

  function toggleSort(key) {
    if (sortKey === key) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortKey(key);
      setSortDir("asc");
    }
  }

  function arrow(key) {
    if (sortKey !== key) return "";
    return sortDir === "asc" ? " ▲" : " ▼";
  }

  function SortButton({ k, children }) {
    return (
      <button
        type="button"
        className="font-medium hover:text-ink"
        onClick={() => toggleSort(k)}
      >
        {children}
        {arrow(k)}
      </button>
    );
  }

  function countCell(count, max) {
    const over = max != null && count > max;
    return (
      <span className={over ? "font-medium text-danger" : ""}>
        {count}
        {max != null && <span className={over ? "" : "text-ink/50"}> / {max}</span>}
      </span>
    );
  }

  async function handleInvite(e) {
    e.preventDefault();
    setError("");
    setMessage("");
    if (!email.trim()) return;

    setSending(true);
    const headers = await authHeader();

    const res = await fetch("/api/invite-company", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...headers },
      body: JSON.stringify({ email: email.trim(), companyName: companyName.trim() }),
    });

    const result = await res.json();
    setSending(false);

    if (!res.ok) {
      setError(result.error || "Er ging iets mis.");
      return;
    }

    setMessage(`Uitnodiging verstuurd naar ${email.trim()}.`);
    setEmail("");
    setCompanyName("");
    load();
  }

  function startEdit(c) {
    setEditingId(c.id);
    setEditName(c.company_name || "");
    setEditEmail(c.email);
    setEditMorning(c.max_morning ?? "");
    setEditAfternoon(c.max_afternoon ?? "");
    setEditError("");
  }

  async function saveEdit(id, originalEmail) {
    setSavingEdit(true);
    setEditError("");

    // Naam en maximum worden bijgewerkt via de gewone client (toegestaan door RLS).
    const { error: profileError } = await supabase
      .from("profiles")
      .update({
        company_name: editName.trim() || null,
        max_morning: editMorning === "" ? null : Number(editMorning),
        max_afternoon: editAfternoon === "" ? null : Number(editAfternoon),
      })
      .eq("id", id);

    if (profileError) {
      setSavingEdit(false);
      setEditError(profileError.message);
      return;
    }

    // Een ander e-mailadres vraagt om de beheer-API (het raakt de inlog zelf).
    if (editEmail.trim() !== originalEmail) {
      const headers = await authHeader();
      const res = await fetch("/api/update-company", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...headers },
        body: JSON.stringify({ companyId: id, email: editEmail.trim() }),
      });
      const result = await res.json();
      if (!res.ok) {
        setSavingEdit(false);
        setEditError(result.error || "Het e-mailadres kon niet worden gewijzigd.");
        return;
      }
      if (result.warning) {
        setMessage(result.warning);
      } else {
        setMessage(
          `E-mailadres gewijzigd — er is een link om een wachtwoord te kiezen gestuurd naar ${editEmail.trim()}.`
        );
      }
    }

    setSavingEdit(false);
    setEditingId(null);
    load();
  }

  async function handleDelete(company) {
    if (
      !confirm(
        `${company.company_name || company.email} verwijderen? Hiermee worden de inlog en alle inschrijvingen van dit bedrijf verwijderd.`
      )
    )
      return;

    const headers = await authHeader();
    const res = await fetch("/api/delete-company", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...headers },
      body: JSON.stringify({ companyId: company.id }),
    });

    if (res.ok) load();
    else {
      const result = await res.json();
      alert(result.error || "Verwijderen mislukt.");
    }
  }

  return (
    <div className="space-y-8">
      <div>
        <h2 className="font-display text-2xl font-bold text-forest">Bedrijven</h2>
        <p className="text-ink/60">
          Nodig een bedrijf uit per e-mail. Het bedrijf krijgt een link om een
          wachtwoord te kiezen.
        </p>
      </div>

      <form onSubmit={handleInvite} className="card grid gap-3 sm:grid-cols-[1fr_1fr_auto]">
        <input
          className="input"
          placeholder="Bedrijfsnaam"
          value={companyName}
          onChange={(e) => setCompanyName(e.target.value)}
        />
        <input
          className="input"
          type="email"
          placeholder="contact@bedrijf.nl"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
        />
        <button className="btn btn-primary" disabled={sending}>
          {sending ? "Versturen…" : "Uitnodiging versturen"}
        </button>
        {error && <p className="text-sm text-danger sm:col-span-3">{error}</p>}
        {message && <p className="text-sm text-forest sm:col-span-3">{message}</p>}
      </form>

      {loading ? (
        <p className="text-ink/50">Laden…</p>
      ) : (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm">
            <label className="flex items-center gap-2 text-ink/70">
              <input
                type="checkbox"
                checked={onlyBoth}
                onChange={(e) => setOnlyBoth(e.target.checked)}
              />
              Alleen bedrijven met leerlingen op beide dagdelen
            </label>
            <label className="flex items-center gap-2 text-ink/70">
              <input
                type="checkbox"
                checked={onlyOver}
                onChange={(e) => setOnlyOver(e.target.checked)}
              />
              Alleen bedrijven boven hun maximum
              <span className={overCount > 0 ? "font-medium text-danger" : "text-ink/50"}>
                ({overCount})
              </span>
            </label>
          </div>
          <p className="text-sm text-ink/50">
            Klik op een kolomkop om te sorteren. Bij Ochtend en Middag staat het
            aantal inschrijvingen, met het maximum erachter. Rood betekent: boven
            het maximum.
          </p>

          <div className="overflow-x-auto">
            <table className="table-base">
              <thead>
                <tr>
                  <th>
                    <SortButton k="name">Bedrijf</SortButton>
                  </th>
                  <th>E-mailadres</th>
                  <th>
                    <SortButton k="morning">Ochtend</SortButton>
                  </th>
                  <th>
                    <SortButton k="afternoon">Middag</SortButton>
                  </th>
                  <th>
                    <SortButton k="total">Totaal</SortButton>
                  </th>
                  <th>Uitgenodigd</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {shown.map((c) => (
                  <tr key={c.id}>
                    {editingId === c.id ? (
                      <>
                        <td>
                          <input
                            className="input"
                            value={editName}
                            onChange={(e) => setEditName(e.target.value)}
                          />
                        </td>
                        <td>
                          <input
                            className="input"
                            type="email"
                            value={editEmail}
                            onChange={(e) => setEditEmail(e.target.value)}
                          />
                        </td>
                        <td>
                          <span className="text-xs text-ink/50">Max.</span>
                          <input
                            className="input"
                            type="number"
                            min="0"
                            placeholder="Onbeperkt"
                            value={editMorning}
                            onChange={(e) => setEditMorning(e.target.value)}
                          />
                        </td>
                        <td>
                          <span className="text-xs text-ink/50">Max.</span>
                          <input
                            className="input"
                            type="number"
                            min="0"
                            placeholder="Onbeperkt"
                            value={editAfternoon}
                            onChange={(e) => setEditAfternoon(e.target.value)}
                          />
                        </td>
                        <td>{c.total}</td>
                        <td>{new Date(c.created_at).toLocaleDateString("nl-NL")}</td>
                        <td className="space-x-2 whitespace-nowrap">
                          <button
                            className="btn btn-primary text-xs"
                            onClick={() => saveEdit(c.id, c.email)}
                            disabled={savingEdit}
                          >
                            {savingEdit ? "Opslaan…" : "Opslaan"}
                          </button>
                          <button
                            className="btn btn-secondary text-xs"
                            onClick={() => setEditingId(null)}
                          >
                            Annuleren
                          </button>
                          {editError && (
                            <p className="mt-1 text-xs text-danger">{editError}</p>
                          )}
                        </td>
                      </>
                    ) : (
                      <>
                        <td>{c.company_name || <span className="text-ink/40">—</span>}</td>
                        <td>{c.email}</td>
                        <td>{countCell(c.morning, c.max_morning)}</td>
                        <td>{countCell(c.afternoon, c.max_afternoon)}</td>
                        <td>{c.total}</td>
                        <td>{new Date(c.created_at).toLocaleDateString("nl-NL")}</td>
                        <td className="space-x-2 whitespace-nowrap">
                          <button
                            className="text-sm text-forest underline"
                            onClick={() => startEdit(c)}
                          >
                            Wijzigen
                          </button>
                          <button
                            className="text-sm text-danger underline"
                            onClick={() => handleDelete(c)}
                          >
                            Verwijderen
                          </button>
                        </td>
                      </>
                    )}
                  </tr>
                ))}
                {shown.length === 0 && (
                  <tr>
                    <td colSpan={7} className="py-6 text-center text-ink/40">
                      {companies.length === 0
                        ? "Nog geen bedrijven uitgenodigd."
                        : "Geen bedrijven gevonden."}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
