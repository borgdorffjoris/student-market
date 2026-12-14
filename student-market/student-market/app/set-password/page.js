"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabaseClient";
import Logo from "@/app/components/Logo";

const LINK_PROBLEM =
  "Deze link is ongeldig, verlopen of al gebruikt. Vraag een nieuwe uitnodiging aan.";

export default function SetPasswordPage() {
  const router = useRouter();
  const [ready, setReady] = useState(false);
  const [tokenHash, setTokenHash] = useState("");
  const [tokenType, setTokenType] = useState("invite");
  const [verifying, setVerifying] = useState(false);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [linkError, setLinkError] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    // Nieuwe links: bevatten token_hash, pas verbruikt na een klik op de knop
    const search = new URLSearchParams(window.location.search);
    const th = search.get("token_hash");
    if (th) {
      setTokenHash(th);
      setTokenType(search.get("type") || "invite");
      return;
    }

    // Oude links: foutmelding uit de link zelf
    const params = new URLSearchParams(window.location.hash.replace(/^#/, ""));
    if (params.get("error")) {
      setLinkError(LINK_PROBLEM);
    }

    const { data: listener } = supabase.auth.onAuthStateChange((event) => {
      if (event === "PASSWORD_RECOVERY" || event === "SIGNED_IN") {
        setReady(true);
      }
    });

    supabase.auth.getSession().then(({ data: { session } }) => {
      if (session) setReady(true);
    });

    const timer = setTimeout(() => {
      setLinkError((prev) => prev || LINK_PROBLEM);
    }, 8000);

    return () => {
      clearTimeout(timer);
      listener.subscription.unsubscribe();
    };
  }, []);

  async function handleVerify() {
    setVerifying(true);
    setLinkError("");
    const { error: verifyError } = await supabase.auth.verifyOtp({
      token_hash: tokenHash,
      type: tokenType,
    });
    setVerifying(false);
    if (verifyError) {
      setLinkError(LINK_PROBLEM);
      return;
    }
    setReady(true);
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");

    if (password.length < 8) {
      setError("Het wachtwoord moet minstens 8 tekens hebben.");
      return;
    }
    if (password !== confirm) {
      setError("De wachtwoorden komen niet overeen.");
      return;
    }

    setLoading(true);
    const { error: updateError } = await supabase.auth.updateUser({ password });
    setLoading(false);

    if (updateError) {
      setError(`Het wachtwoord kon niet worden opgeslagen: ${updateError.message}`);
      return;
    }

    router.replace("/company");
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-paper px-4">
      <div className="w-full max-w-sm">
        <div className="mb-8 flex justify-center rounded-md border border-line bg-white px-6 py-5 shadow-sm">
          <Logo size="lg" />
        </div>
        <h1 className="mb-1 font-display text-2xl font-bold text-forest">
          Kies je wachtwoord
        </h1>
        <p className="mb-8 text-ink/60">
          Kies een wachtwoord om het instellen van je account af te ronden.
        </p>

        {ready ? (
          <form onSubmit={handleSubmit} className="card space-y-4">
            <div>
              <label className="mb-1 block text-sm text-ink/70">Nieuw wachtwoord</label>
              <input
                className="input"
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </div>
            <div>
              <label className="mb-1 block text-sm text-ink/70">Herhaal wachtwoord</label>
              <input
                className="input"
                type="password"
                required
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
              />
            </div>

            {error && <p className="text-sm text-danger">{error}</p>}

            <button className="btn btn-primary w-full" disabled={loading}>
              {loading ? "Bezig met opslaan…" : "Wachtwoord opslaan en doorgaan"}
            </button>
          </form>
        ) : tokenHash ? (
          <div className="card space-y-4">
            <p className="text-ink/70">
              Klik op de knop hieronder om door te gaan en je wachtwoord te kiezen.
            </p>
            {linkError && <p className="text-sm text-danger">{linkError}</p>}
            <button
              type="button"
              onClick={handleVerify}
              className="btn btn-primary w-full"
              disabled={verifying}
            >
              {verifying ? "Een moment…" : "Doorgaan"}
            </button>
          </div>
        ) : linkError ? (
          <p className="text-sm text-danger">{linkError}</p>
        ) : (
          <p className="text-ink/50">Je link wordt geopend…</p>
        )}
      </div>
    </main>
  );
}
