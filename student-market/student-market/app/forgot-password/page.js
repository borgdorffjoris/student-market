"use client";

import { useState } from "react";
import { supabase } from "@/lib/supabaseClient";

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
        <h1 className="mb-1 font-display text-3xl font-semibold text-forest">
          Forgot your password?
        </h1>
        <p className="mb-8 text-ink/60">
          Enter your email address and we will send you a link to choose a new password.
        </p>

        {sent ? (
          <div className="card space-y-2">
            <p className="text-ink/70">
              If this email address has an account, you will receive a link shortly.
              Check your spam folder too.
            </p>
            <a href="/login" className="text-sm text-forest underline">
              Back to log in
            </a>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="card space-y-4">
            <div>
              <label className="mb-1 block text-sm text-ink/70">Email</label>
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
              {loading ? "Sending…" : "Send reset link"}
            </button>
            <a href="/login" className="block text-center text-sm text-forest underline">
              Back to log in
            </a>
          </form>
        )}
      </div>
    </main>
  );
}
