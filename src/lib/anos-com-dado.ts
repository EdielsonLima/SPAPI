// Anos do filtro nas abas que olham para trás (Pagas, Atrasadas, Recebidas,
// Inadimplência, DRE, Resumo): do primeiro ano que tem dado até o ano atual
// (16/12/2026; antes eram sempre os 10 anos anteriores e sobravam anos vazios).
// Sem dado carregado, devolve a janela inteira.

/** `datas` em "AAAA-MM-DD"; valores vazios ou fora da janela são ignorados. */
export function anosDesdeOPrimeiroDado(datas: Iterable<string | null | undefined>, anoAtual: number, janela = 10): string[] {
  const piso = anoAtual - janela;
  let primeiro = Infinity;
  for (const data of datas) {
    const ano = Number((data || "").slice(0, 4));
    if (!ano || ano < piso || ano > anoAtual) continue;
    if (ano < primeiro) primeiro = ano;
  }
  const inicio = primeiro === Infinity ? piso : primeiro;
  const anos: string[] = [];
  for (let y = inicio; y <= anoAtual; y++) anos.push(String(y));
  return anos;
}
