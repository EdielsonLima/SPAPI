/**
 * Quem vê o DRE pela API (aba "DRE (API)" e rotas /api/dre-api/*).
 * Edielson, 03/12/2026: "pode, mas só para mim [...] o Carlos Humberto não
 * precisa ver essa versão da API" — fica só para quem está em DRE_API_EMAILS
 * (e-mails separados por vírgula). Sem a variável, ninguém vê.
 * Quando a API virar a fonte padrão do DRE, esta trava sai.
 */
export function podeVerDreApi(email: string | null | undefined, lista = process.env.DRE_API_EMAILS || ""): boolean {
  const e = (email || "").trim().toLowerCase();
  if (!e) return false;
  return lista.split(",").map((x) => x.trim().toLowerCase()).filter(Boolean).includes(e);
}
