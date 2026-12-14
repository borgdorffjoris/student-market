"use client";

import { useState } from "react";
import { supabase } from "@/lib/supabaseClient";
import Logo from "@/app/components/Logo";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    setLoading(true);
    const { error: resetError } = await supabase.auth.resetPasswordForEmail(
      email.trim()
    );
    setLoading(false);

    if (resetError) {
      setError(resetError.message);
      return;
    }
    setSent(true);
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-paper px-4">
      <div className="w-full max-w-sm">
        <div className="mb-8 flex justify-center rounded-md border border-line bg-white px-6 py-5 shadow-sm">
          <Logo size="lg" />
        </div>
        <h1 className="mb-1 font-display text-2xl font-bold text-forest">
          Wachtwoord vergeten?
        </h1>
        <p className="mb-8 text-ink/60">
          Vul je e-mailadres in, dan sturen we je een link om een nieuw
          wachtwoord te kiezen.
        </p>

        {sent ? (
          <div className="card space-y-2">
            <p className="text-ink/70">
              Als dit e-mailadres een account heeft, ontvang je binnen enkele
              minuten een link. Kijk ook in je spam.
            </p>
            <a href="/login" className="text-sm text-forest underline">
              Terug naar inloggen
            </a>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="card space-y-4">
            <div>
              <label className="mb-1 block text-sm text-ink/70">E-mailadres</label>
              <input
                className="input"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>

            {error && <p className="text-sm text-danger">{error}</p>}

            <button className="btn btn-primary w-full" disabled={loading}>
              {loading ? "Bezig met versturen…" : "Stuur de link"}
            </button>
            <a href="/login" className="block text-center text-sm text-forest underline">
              Terug naar inloggen
            </a>
          </form>
        )}
      </div>
    </main>
  );
}
