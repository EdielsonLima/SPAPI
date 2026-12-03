/**
 * Rotas de /api que o middleware deixa passar sem a sessão do painel.
 * Desde 03/12/2026 toda /api exige login; estas são as exceções, cada uma
 * com o motivo e a proteção que ela tem no lugar da sessão. Rota nova que
 * precise ficar fora do login entra aqui, com o motivo.
 *
 * Sem import de Node: roda no middleware (edge).
 */

/** Cabeçalho com a chave do script do PC que envia o DRE do Excel. */
export const CABECALHO_CHAVE_DRE = "x-dre-sync-key";

export function rotaDaApiSemSessao(pathname: string, method: string, headers: Headers): boolean {
  // Login do NextAuth (signin, callback, csrf, session): precisa abrir sem sessão.
  if (pathname === "/api/auth" || pathname.startsWith("/api/auth/")) return true;
  // Verificação de saúde do EasyPanel/monitor: só devolve { status: "ok" }.
  if (pathname === "/api/health") return true;
  // MCP do financeiro: confere o token MCP_API_TOKEN na própria rota.
  if (pathname === "/api/mcp") return true;
  // Rotina diária (GitHub Action): confere CRON_SECRET na própria rota.
  if (pathname.startsWith("/api/cron/")) return true;
  // Envio do DRE pelo script do PC (scripts/sync-excel-to-production.js):
  // só o POST com a chave; a rota compara com DRE_SYNC_KEY. O GET continua
  // exigindo sessão.
  if (pathname === "/api/dre-supplementary" && method === "POST" && headers.has(CABECALHO_CHAVE_DRE)) return true;
  return false;
}
