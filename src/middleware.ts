import { NextResponse, type NextFetchEvent, type NextRequest } from "next/server";
import { withAuth, type NextRequestWithAuth } from "next-auth/middleware";
import { getToken } from "next-auth/jwt";
import { rotaDaApiSemSessao } from "@/lib/api-publica";

// Telas: sem sessão, vai para o /login (como antes).
const telas = withAuth({
  pages: {
    signIn: "/login",
  },
});

// /api/*: sem sessão, 401 em JSON (não redireciona: quem chama é fetch).
// As poucas rotas que não usam a sessão do painel estão em `api-publica.ts`,
// cada uma com o motivo e a proteção própria.
export default async function middleware(req: NextRequest, event: NextFetchEvent) {
  const { pathname } = req.nextUrl;
  if (pathname.startsWith("/api/")) {
    if (rotaDaApiSemSessao(pathname, req.method, req.headers)) return NextResponse.next();
    const token = await getToken({ req });
    if (!token) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    return NextResponse.next();
  }
  return telas(req as NextRequestWithAuth, event);
}

export const config = {
  matcher: [
    "/dashboard/:path*",
    "/cadastros/:path*",
    "/financeiro/:path*",
    "/comercial/:path*",
    "/api/:path*",
  ],
};
