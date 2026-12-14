import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { supabaseAdmin } from "@/lib/supabaseAdmin";

const anonClient = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
);

export async function POST(request) {
  const authHeader = request.headers.get("authorization") || "";
  const token = authHeader.replace("Bearer ", "");

  if (!token) {
    return NextResponse.json({ error: "Je bent niet ingelogd." }, { status: 401 });
  }

  const {
    data: { user },
    error: userError,
  } = await anonClient.auth.getUser(token);

  if (userError || !user) {
    return NextResponse.json({ error: "Je bent niet ingelogd." }, { status: 401 });
  }

  const { data: profile } = await supabaseAdmin
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .single();

  if (profile?.role !== "admin") {
    return NextResponse.json({ error: "Alleen voor beheerders." }, { status: 403 });
  }

  const { companyId, email } = await request.json();
  if (!companyId || !email) {
    return NextResponse.json(
      { error: "Een bedrijf en een e-mailadres zijn verplicht." },
      { status: 400 }
    );
  }

  // Een ander inlog-e-mailadres vraagt om de beheer-API: het raakt auth.users,
  // en dat mogen gewone gebruikers (ook het bedrijf zelf) niet aanpassen.
  const { error: authError } = await supabaseAdmin.auth.admin.updateUserById(companyId, {
    email,
    email_confirm: true,
  });

  if (authError) {
    const text = String(authError.message || "");
    const message = /already.*registered|already exists/i.test(text)
      ? "Dit e-mailadres heeft al een account."
      : text;
    return NextResponse.json({ error: message }, { status: 400 });
  }

  const { error: profileError } = await supabaseAdmin
    .from("profiles")
    .update({ email })
    .eq("id", companyId);

  if (profileError) {
    return NextResponse.json({ error: profileError.message }, { status: 400 });
  }

  // Stuur het nieuwe adres een link om een wachtwoord te kiezen.
  const { error: resetError } = await anonClient.auth.resetPasswordForEmail(email, {
    redirectTo: `${process.env.NEXT_PUBLIC_SITE_URL}/set-password`,
  });

  if (resetError) {
    // Het adres en het profiel zijn al aangepast; alleen de mail is mislukt.
    return NextResponse.json(
      {
        ok: true,
        warning: `Het e-mailadres is gewijzigd, maar de link om een wachtwoord te kiezen kon niet worden verstuurd: ${resetError.message}`,
      },
      { status: 200 }
    );
  }

  return NextResponse.json({ ok: true });
}
