"use client";

import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabaseClient";

function fullName(s) {
  return [s.first_name, s.infix, s.last_name].filter(Boolean).join(" ");
}

function companyLabel(c) {
  return c.company_name || c.email;
}

function csvEscape(value) {
  const str = value == null ? "" : String(value);
  if (str.includes(";") || str.includes('"') || str.includes("\n")) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

const SESSIONS = [
  { key: "morning", label: "Ochtend" },
  { key: "afternoon", label: "Middag" },
];

const FILTERS = [
  { key: "all", label: "Alle leerlingen" },
  { key: "incomplete", label: "Niet voor beide dagdelen ingeschreven" },
  { key: "none", label: "Voor geen enkel dagdeel ingeschreven" },
  { key: "morning_only", label: "Alleen in de ochtend ingeschreven" },
  { key: "afternoon_only", label: "Alleen in de middag ingeschreven" },
];

function matchesFilter(row, filter) {
  const m = !!row.morning;
  const a = !!row.afternoon;
  switch (filter) {
    case "incomplete":
      return !(m && a);
    case "none":
      return !m && !a;
    case "morning_only":
      return m && !a;
    case "afternoon_only":
      return !m && a;
    default:
      return true;
  }
}

export default function AdminResultsPage() {
  const [rows, setRows] = useState([]);
  const [companies, setCompanies] = useState([]);
  const [regs, setRegs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("all");
  const [notice, setNotice] = useState("");
  const [errorMsg, setErrorMsg] = useState("");
  const [swapping, setSwapping] = useState(null);

  const [editing, setEditing] = useState(null);
  const [choices, setChoices] = useState({ morning: "", afternoon: "" });
  const [saving, setSaving] = useState(false);
  const [editError, setEditError] = useState("");

  async function load() {
    setLoading(true);
    const { data: students } = await supabase
      .from("students")
      .select("id, student_number, first_name, infix, last_name, mentor, stamgroep")
      .order("first_name");

    const { data: registrations } = await supabase
      .from("registrations")
      .select("id, student_id, session, company_id, profiles(company_name, email)");

    const { data: companyList } = await supabase
      .from("profiles")
      .select("id, email, company_name, max_morning, max_afternoon")
      .eq("role", "company")
      .order("company_name");

    const byStudent = {};
    (students || []).forEach((s) => {
      byStudent[s.id] = {
        ...s,
        morning: null,
        afternoon: null,
        reg: { morning: null, afternoon: null },
      };
    });
    (registrations || []).forEach((r) => {
      if (byStudent[r.student_id]) {
        byStudent[r.student_id][r.session] =
          r.profiles?.company_name || r.profiles?.email || "Onbekend bedrijf";
        byStudent[r.student_id].reg[r.session] = {
          id: r.id,
          company_id: r.company_id,
        };
      }
    });

    setRows(Object.values(byStudent));
    setRegs(registrations || []);
    setCompanies(companyList || []);
    setLoading(false);
  }

  useEffect(() => {
    load();
  }, []);

  const counts = useMemo(() => {
    const result = {};
    regs.forEach((r) => {
      if (!result[r.company_id]) result[r.company_id] = { morning: 0, afternoon: 0 };
      result[r.company_id][r.session] += 1;
    });
    return result;
  }, [regs]);

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter((r) => {
      if (!matchesFilter(r, filter)) return false;
      if (!q) return true;
      return (
        fullName(r).toLowerCase().includes(q) ||
        String(r.student_number).toLowerCase().includes(q) ||
        (r.mentor || "").toLowerCase().includes(q) ||
        (r.stamgroep || "").toLowerCase().includes(q) ||
        (r.morning || "").toLowerCase().includes(q) ||
        (r.afternoon || "").toLowerCase().includes(q)
      );
    });
  }, [rows, search, filter]);

  const bothDone = rows.filter((r) => r.morning && r.afternoon).length;
  const oneDone = rows.filter((r) => (r.morning ? 1 : 0) + (r.afternoon ? 1 : 0) === 1).length;

  function maxOf(company, sess) {
    return sess === "morning" ? company.max_morning : company.max_afternoon;
  }

  function countOf(company, sess) {
    return counts[company.id]?.[sess] || 0;
  }

  function optionLabel(company, sess) {
    const max = maxOf(company, sess);
    return `${companyLabel(company)} (${countOf(company, sess)}${max != null ? `/${max}` : ""})`;
  }

  function isFull(company, sess) {
    const max = maxOf(company, sess);
    return max != null && countOf(company, sess) >= max;
  }

  function openEdit(row) {
    setEditing(row);
    setChoices({
      morning: row.reg.morning?.company_id || "",
      afternoon: row.reg.afternoon?.company_id || "",
    });
    setEditError("");
  }

  async function handleSave() {
    if (!editing) return;
    setSaving(true);
    setEditError("");

    for (const { key, label } of SESSIONS) {
      const current = editing.reg[key];
      const currentId = current ? current.company_id : "";
      const choice = choices[key];
      if (choice === currentId) continue;

      let result;
      if (choice === "") {
        result = await supabase
          .from("registrations")
          .delete()
          .eq("id", current.id)
          .select("id");
      } else if (current) {
        result = await supabase
          .from("registrations")
          .update({ company_id: choice })
          .eq("id", current.id)
          .select("id");
      } else {
        result = await supabase
          .from("registrations")
          .insert({ student_id: editing.id, company_id: choice, session: key })
          .select("id");
      }

      if (result.error || !result.data || result.data.length === 0) {
        setSaving(false);
        setEditError(
          `Opslaan voor de ${label.toLowerCase()} is mislukt${
            result.error ? `: ${result.error.message}` : "."
          }`
        );
        await load();
        return;
      }
    }

    setSaving(false);
    setErrorMsg("");
    setNotice(`De inschrijvingen van ${fullName(editing)} zijn bijgewerkt.`);
    setEditing(null);
    load();
  }

  async function handleSwap(row) {
    const m = row.morning;
    const a = row.afternoon;
    if (!m && !a) return;

    if (
      row.reg.morning &&
      row.reg.afternoon &&
      row.reg.morning.company_id === row.reg.afternoon.company_id
    ) {
      alert(
        `${fullName(row)} is voor beide dagdelen bij hetzelfde bedrijf ingeschreven. Ruilen verandert daar niets aan.`
      );
      return;
    }

    let question;
    if (m && a) {
      question =
        `Ochtend en middag van ${fullName(row)} ruilen?\n\n` +
        `Nu: ochtend bij ${m}, middag bij ${a}.\n` +
        `Daarna: ochtend bij ${a}, middag bij ${m}.`;
    } else if (m) {
      question = `${fullName(row)} verplaatsen van de ochtend naar de middag (bij ${m})?`;
    } else {
      question = `${fullName(row)} verplaatsen van de middag naar de ochtend (bij ${a})?`;
    }
    if (!confirm(question)) return;

    setSwapping(row.id);
    setNotice("");
    setErrorMsg("");
    const { error } = await supabase.rpc("swap_student_sessions", {
      p_student_id: row.id,
    });
    setSwapping(null);

    if (error) {
      setErrorMsg(
        String(error.message || "").includes("ADMIN_ONLY")
          ? "Alleen een beheerder kan inschrijvingen ruilen."
          : `Ruilen mislukt: ${error.message}`
      );
      return;
    }

    setNotice(`De dagdelen van ${fullName(row)} zijn geruild.`);
    load();
  }

  function handleExport() {
    const headers = [
      "leerlingnummer",
      "voornaam",
      "tussenvoegsel",
      "achternaam",
      "mentor",
      "stamgroep",
      "ochtend",
      "middag",
    ];

    const lines = [headers.join(";")];
    rows.forEach((r) => {
      lines.push(
        [
          r.student_number,
          r.first_name,
          r.infix || "",
          r.last_name,
          r.mentor || "",
          r.stamgroep || "",
          r.morning || "",
          r.afternoon || "",
        ]
          .map(csvEscape)
          .join(";")
      );
    });

    // BOM vooraan, zodat Excel accenten goed weergeeft.
    const blob = new Blob(["\uFEFF" + lines.join("\r\n")], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `pax-ontmoet-maas-en-waal-resultaten-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  const filtering = filter !== "all" || search.trim() !== "";

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-bold text-forest">Resultaten</h2>
          <p className="text-ink/60">
            {bothDone} van de {rows.length} leerlingen zijn voor beide dagdelen
            ingeschreven · {oneDone} voor één dagdeel
          </p>
        </div>
        <button
          className="btn btn-secondary"
          onClick={handleExport}
          disabled={rows.length === 0}
        >
          Exporteer CSV
        </button>
      </div>

      {notice && <p className="text-forest">{notice}</p>}
      {errorMsg && <p className="text-danger">{errorMsg}</p>}

      {rows.length > 0 && (
        <div className="flex flex-wrap items-center gap-3">
          <input
            className="input max-w-sm"
            placeholder="Zoek op naam, nummer, mentor, stamgroep, bedrijf…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <select
            className="input max-w-xs"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
          >
            {FILTERS.map((f) => (
              <option key={f.key} value={f.key}>
                {f.label}
              </option>
            ))}
          </select>
          {filtering && (
            <span className="text-sm text-ink/50">
              {visible.length} van {rows.length} leerlingen getoond
            </span>
          )}
        </div>
      )}

      {loading ? (
        <p className="text-ink/50">Laden…</p>
      ) : rows.length === 0 ? (
        <div className="card">
          <p className="text-ink/60">
            Nog geen leerlingen. Voeg je leerlingenlijst toe onder het tabblad
            &quot;Leerlingen&quot;.
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="table-base">
            <thead>
              <tr>
                <th>Leerlingnummer</th>
                <th>Voornaam</th>
                <th>Tussenvoegsel</th>
                <th>Achternaam</th>
                <th>Mentor</th>
                <th>Stamgroep</th>
                <th>Ochtend</th>
                <th>Middag</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {visible.map((r) => (
                <tr key={r.id}>
                  <td>{r.student_number}</td>
                  <td>{r.first_name}</td>
                  <td>{r.infix || <span className="text-ink/30">—</span>}</td>
                  <td>{r.last_name}</td>
                  <td>{r.mentor || <span className="text-ink/30">—</span>}</td>
                  <td>{r.stamgroep || <span className="text-ink/30">—</span>}</td>
                  <td>{r.morning || <span className="text-ink/40">—</span>}</td>
                  <td>{r.afternoon || <span className="text-ink/40">—</span>}</td>
                  <td className="space-x-3 whitespace-nowrap">
                    <button
                      className="text-sm text-forest underline"
                      onClick={() => openEdit(r)}
                    >
                      Wijzigen
                    </button>
                    {(r.morning || r.afternoon) && (
                      <button
                        className="text-sm text-forest underline"
                        onClick={() => handleSwap(r)}
                        disabled={swapping === r.id}
                      >
                        {swapping === r.id ? "Bezig…" : "Ruilen"}
                      </button>
                    )}
                  </td>
                </tr>
              ))}
              {visible.length === 0 && (
                <tr>
                  <td colSpan={9} className="py-6 text-center text-ink/40">
                    Geen leerlingen gevonden.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {editing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4">
          <div className="card w-full max-w-md space-y-4">
            <div>
              <h3 className="font-display text-xl font-bold text-forest">
                Inschrijvingen wijzigen
              </h3>
              <p className="text-ink/70">
                {fullName(editing)} ({editing.student_number})
              </p>
            </div>

            {SESSIONS.map(({ key, label }) => {
              const current = editing.reg[key]?.company_id || "";
              const choice = choices[key];
              const chosen = companies.find((c) => c.id === choice);
              const showFull = chosen && choice !== current && isFull(chosen, key);
              return (
                <div key={key}>
                  <label className="mb-1 block text-sm text-ink/70">{label}</label>
                  <select
                    className="input"
                    value={choice}
                    onChange={(e) =>
                      setChoices((prev) => ({ ...prev, [key]: e.target.value }))
                    }
                    disabled={saving}
                  >
                    <option value="">Niet ingeschreven</option>
                    {companies.map((c) => (
                      <option key={c.id} value={c.id}>
                        {optionLabel(c, key)}
                      </option>
                    ))}
                  </select>
                  {showFull && (
                    <p className="mt-1 text-sm text-ink/60">
                      Dit bedrijf heeft zijn maximum voor de {label.toLowerCase()} al
                      bereikt. Als beheerder kun je de leerling toch inschrijven.
                    </p>
                  )}
                </div>
              );
            })}

            {editError && <p className="text-sm text-danger">{editError}</p>}

            <div className="flex gap-2">
              <button
                className="btn btn-primary"
                onClick={handleSave}
                disabled={saving}
              >
                {saving ? "Opslaan…" : "Opslaan"}
              </button>
              <button
                className="btn btn-secondary"
                onClick={() => setEditing(null)}
                disabled={saving}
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
