import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { podeVerDreApi } from "@/lib/dre-api-acesso";

export const dynamic = "force-dynamic";

// A tela pergunta aqui se mostra a aba "DRE (API)" (só DRE_API_EMAILS).
export async function GET() {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  return NextResponse.json({ pode: podeVerDreApi(session.user?.email) });
}
