import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { supabaseAdmin } from "@/lib/supabaseAdmin";

// Een gewone client (anon-sleutel) om het token en de rol van de aanvrager te controleren.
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

  // Controleer dat het token bij een echte, ingelogde beheerder hoort.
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

  const { email, companyName } = await request.json();
  if (!email) {
    return NextResponse.json({ error: "Een e-mailadres is verplicht." }, { status: 400 });
  }

  const redirectTo = `${process.env.NEXT_PUBLIC_SITE_URL}/set-password`;

  const { data: invited, error: inviteError } =
    await supabaseAdmin.auth.admin.inviteUserByEmail(email, { redirectTo });

  if (inviteError) {
    const text = String(inviteError.message || "");
    const message = /already.*registered|already exists/i.test(text)
      ? "Dit e-mailadres heeft al een account."
      : /rate limit/i.test(text)
      ? "Er zijn te veel e-mails verstuurd. Probeer het over een uur opnieuw."
      : text;
    return NextResponse.json({ error: message }, { status: 400 });
  }

  const { error: profileError } = await supabaseAdmin.from("profiles").insert({
    id: invited.user.id,
    role: "company",
    email,
    company_name: companyName || null,
  });

  if (profileError) {
    return NextResponse.json({ error: profileError.message }, { status: 400 });
  }

  return NextResponse.json({ ok: true });
}
