import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export async function POST(request) {
  try {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

    const token = (request.headers.get("authorization") || "").replace("Bearer ", "");
    if (!token) {
      return NextResponse.json({ error: "Niet ingelogd." }, { status: 401 });
    }

    const anon = createClient(url, anonKey);
    const { data: userData, error: userError } = await anon.auth.getUser(token);
    if (userError || !userData || !userData.user) {
      return NextResponse.json({ error: "Niet ingelogd." }, { status: 401 });
    }

    const admin = createClient(url, serviceKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const { data: me } = await admin
      .from("profiles")
      .select("role")
      .eq("id", userData.user.id)
      .maybeSingle();
    if (!me || me.role !== "admin") {
      return NextResponse.json({ error: "Alleen een beheerder mag dit doen." }, { status: 403 });
    }

    const body = await request.json();
    const email = String(body.email || "").trim().toLowerCase();
    if (!email || !email.includes("@")) {
      return NextResponse.json({ error: "Vul een geldig e-mailadres in." }, { status: 400 });
    }

    const site = process.env.NEXT_PUBLIC_SITE_URL || "https://www.pomw.nl";
    const { data: invited, error: inviteError } = await admin.auth.admin.inviteUserByEmail(email, {
      redirectTo: site + "/set-password",
    });
    if (inviteError) {
      const already = /already|registered|exists/i.test(inviteError.message || "");
      return NextResponse.json(
        {
          error: already
            ? "Dit e-mailadres heeft al een account. Verwijder het account eerst bij Bedrijven, of vraag Joris om te helpen."
            : "Uitnodigen is niet gelukt: " + inviteError.message,
        },
        { status: 400 }
      );
    }

    const { error: profileError } = await admin
      .from("profiles")
      .upsert({ id: invited.user.id, role: "admin", email }, { onConflict: "id" });
    if (profileError) {
      return NextResponse.json(
        { error: "Uitnodiging verstuurd, maar de rol kon niet worden opgeslagen: " + profileError.message },
        { status: 500 }
      );
    }

    return NextResponse.json({ ok: true });
  } catch (e) {
    return NextResponse.json({ error: "Er ging iets mis: " + e.message }, { status: 500 });
  }
}
