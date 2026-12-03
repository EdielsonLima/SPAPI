// npx tsx src/__tests__/api-publica.test.ts
// Trava das rotas de /api que o middleware deixa passar sem login (src/lib/api-publica.ts).
// Desde 03/12/2026 toda /api exige a sessão do painel; só estas ficam de fora.
import assert from "node:assert/strict";
import { CABECALHO_CHAVE_DRE, rotaDaApiSemSessao } from "../lib/api-publica";

const sem = new Headers();
const comChave = new Headers({ [CABECALHO_CHAVE_DRE]: "qualquer" });

// 1. Exceções com motivo: login, saúde, MCP (token próprio), rotina diária (segredo próprio).
for (const p of ["/api/auth/session", "/api/auth/callback/google", "/api/auth/csrf", "/api/health", "/api/mcp", "/api/cron/refresh-cache"]) {
  assert.equal(rotaDaApiSemSessao(p, "GET", sem), true, p);
}

// 2. O DRE do Excel: só o POST com o cabeçalho da chave passa (a rota confere o valor).
assert.equal(rotaDaApiSemSessao("/api/dre-supplementary", "POST", comChave), true);
assert.equal(rotaDaApiSemSessao("/api/dre-supplementary", "POST", sem), false);
assert.equal(rotaDaApiSemSessao("/api/dre-supplementary", "GET", comChave), false);
assert.equal(rotaDaApiSemSessao("/api/dre-supplementary", "GET", sem), false);

// 3. Todo o resto exige sessão, inclusive as que estavam abertas até 03/12/2026
//    e nomes parecidos com as exceções.
for (const p of [
  "/api/tabela-precos", "/api/tabela-precos/historico", "/api/tabela-precos/reajuste",
  "/api/tabela-comercial", "/api/condicoes-pagamento", "/api/situacao-unidades",
  "/api/unidades-painel", "/api/dre-excel-validation", "/api/sync-excel-dre",
  "/api/sienge/outcome", "/api/healthz", "/api/mcp/x", "/api/authx", "/api/cron",
]) {
  assert.equal(rotaDaApiSemSessao(p, "GET", comChave), false, p);
  assert.equal(rotaDaApiSemSessao(p, "POST", comChave), false, p);
}

console.log("api-publica: ok");
