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

  const { companyId } = await request.json();
  if (!companyId) {
    return NextResponse.json({ error: "Een bedrijf is verplicht." }, { status: 400 });
  }

  // Het verwijderen van de inlog verwijdert ook de rij in profiles en alle
  // inschrijvingen van dit bedrijf (via de foreign key in het schema).
  const { error: deleteError } = await supabaseAdmin.auth.admin.deleteUser(companyId);

  if (deleteError) {
    return NextResponse.json({ error: deleteError.message }, { status: 400 });
  }

  return NextResponse.json({ ok: true });
}
