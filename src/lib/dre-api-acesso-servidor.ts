import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { podeVerDreApi } from "@/lib/dre-api-acesso";

/** 401 sem sessão, 403 fora de DRE_API_EMAILS; null = pode seguir. */
export async function barrarSemAcessoDreApi(): Promise<NextResponse | null> {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!podeVerDreApi(session.user?.email)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  return null;
}
