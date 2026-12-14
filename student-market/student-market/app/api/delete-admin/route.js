import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { supabaseAdmin } from "@/lib/supabaseAdmin";

const anonClient = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
);

export async function POST(request) {
  try {
    const authHeader = request.headers.get("authorization") || "";
    const token = authHeader.replace("Bearer ", "");
    if (!token) {
      return NextResponse.json({ error: "Je bent niet ingelogd." }, { status: 401 });
    }

    const { data: userData, error: userError } = await anonClient.auth.getUser(token);
    if (userError || !userData || !userData.user) {
      return NextResponse.json({ error: "Je bent niet ingelogd." }, { status: 401 });
    }
    const myId = userData.user.id;

    const { data: me } = await supabaseAdmin
      .from("profiles")
      .select("role")
      .eq("id", myId)
      .maybeSingle();
    if (!me || me.role !== "admin") {
      return NextResponse.json({ error: "Alleen een beheerder mag dit doen." }, { status: 403 });
    }

    const body = await request.json();
    const targetId = String(body.id || "");
    if (!targetId) {
      return NextResponse.json({ error: "Geen beheerder gekozen." }, { status: 400 });
    }
    if (targetId === myId) {
      return NextResponse.json({ error: "Je kunt jezelf niet verwijderen." }, { status: 400 });
    }

    const { data: target } = await supabaseAdmin
      .from("profiles")
      .select("role")
      .eq("id", targetId)
      .maybeSingle();
    if (!target || target.role !== "admin") {
      return NextResponse.json({ error: "Dit is geen beheerder." }, { status: 400 });
    }

    const { count } = await supabaseAdmin
      .from("profiles")
      .select("id", { count: "exact", head: true })
      .eq("role", "admin");
    if (!count || count <= 1) {
      return NextResponse.json({ error: "De laatste beheerder kan niet worden verwijderd." }, { status: 400 });
    }

    await supabaseAdmin.from("profiles").delete().eq("id", targetId);
    const { error: delError } = await supabaseAdmin.auth.admin.deleteUser(targetId);
    if (delError) {
      return NextResponse.json({ error: "Verwijderen is niet gelukt: " + delError.message }, { status: 500 });
    }

    return NextResponse.json({ ok: true });
  } catch (e) {
    return NextResponse.json({ error: "Er ging iets mis: " + e.message }, { status: 500 });
  }
}
