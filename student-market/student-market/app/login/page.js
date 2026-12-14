"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabaseClient";
import Logo from "@/app/components/Logo";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const [showForgot, setShowForgot] = useState(false);
  const [forgotEmail, setForgotEmail] = useState("");
  const [forgotSending, setForgotSending] = useState(false);
  const [forgotMessage, setForgotMessage] = useState("");
  const [forgotError, setForgotError] = useState("");

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    setLoading(true);

    const { data, error: signInError } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (signInError) {
      setError("Dit e-mailadres en wachtwoord kloppen niet.");
      setLoading(false);
      return;
    }

    const { data: profile } = await supabase
      .from("profiles")
      .select("role")
      .eq("id", data.user.id)
      .single();

    if (profile?.role === "admin") router.replace("/admin");
    else if (profile?.role === "company") router.replace("/company");
    else {
      setError("Dit account is nog niet ingesteld. Neem contact op met de organisator.");
      setLoading(false);
    }
  }

  async function handleForgotSubmit(e) {
    e.preventDefault();
    setForgotError("");
    setForgotMessage("");
    if (!forgotEmail.trim()) return;

    setForgotSending(true);
    const { error } = await supabase.auth.resetPasswordForEmail(forgotEmail.trim(), {
      redirectTo: `${window.location.origin}/set-password`,
    });
    setForgotSending(false);

    if (error) {
      setForgotError(error.message);
    } else {
      setForgotMessage(
        "Als dit e-mailadres een account heeft, is er een link onderweg."
      );
    }
  }

  const logoBlock = (
    <div className="mb-8 flex justify-center rounded-md border border-line bg-white px-6 py-5 shadow-sm">
      <Logo size="lg" />
    </div>
  );

  if (showForgot) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-paper px-4">
        <div className="w-full max-w-sm">
          {logoBlock}
          <h1 className="mb-1 font-display text-2xl font-bold text-forest">
            Wachtwoord opnieuw instellen
          </h1>
          <p className="mb-8 text-ink/60">
            Vul je e-mailadres in, dan sturen we je een link om een nieuw
            wachtwoord te kiezen.
          </p>

          <form onSubmit={handleForgotSubmit} className="card space-y-4">
            <div>
              <label className="mb-1 block text-sm text-ink/70">E-mailadres</label>
              <input
                className="input"
                type="email"
                required
                value={forgotEmail}
                onChange={(e) => setForgotEmail(e.target.value)}
                placeholder="jij@bedrijf.nl"
              />
            </div>

            {forgotError && <p className="text-sm text-danger">{forgotError}</p>}
            {forgotMessage && <p className="text-sm text-forest">{forgotMessage}</p>}

            <button className="btn btn-primary w-full" disabled={forgotSending}>
              {forgotSending ? "Bezig met versturen…" : "Stuur de link"}
            </button>
          </form>

          <button
            className="mt-4 text-sm text-forest underline"
            onClick={() => {
              setShowForgot(false);
              setForgotMessage("");
              setForgotError("");
            }}
          >
            Terug naar inloggen
          </button>
        </div>
      </main>
    );
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-paper px-4">
      <div className="w-full max-w-sm">
        {logoBlock}
        <h1 className="mb-1 font-display text-2xl font-bold text-forest">
          Welkom
        </h1>
        <p className="mb-8 text-ink/60">Log in om verder te gaan.</p>

        <form onSubmit={handleSubmit} className="card space-y-4">
          <div>
            <label className="mb-1 block text-sm text-ink/70">E-mailadres</label>
            <input
              className="input"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="jij@bedrijf.nl"
            />
          </div>
          <div>
            <label className="mb-1 block text-sm text-ink/70">Wachtwoord</label>
            <input
              className="input"
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
            />
          </div>

          {error && <p className="text-sm text-danger">{error}</p>}

          <button className="btn btn-primary w-full" disabled={loading}>
            {loading ? "Bezig met inloggen…" : "Inloggen"}
          </button>
        </form>

        <button
          className="mt-4 text-sm text-forest underline"
          onClick={() => setShowForgot(true)}
        >
          Wachtwoord vergeten?
        </button>
      </div>
    </main>
  );
}
