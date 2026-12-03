/**
 * DRE pelo relatório (Excel do Sienge, /api/dre-supplementary) × DRE pela API
 * (movimentos do Sienge, /api/dre-api), conta a conta, mês a mês, por empresa.
 * Pedido do Edielson (03/12/2026): o do relatório é o que sempre deu certo; a
 * API só substitui quando bater e houver o de-para. Esta lib só compara; quem
 * busca os dados é `compararDre` em dre-comparacao-servidor.ts.
 *
 * Sinal: o relatório guarda receita +, custo −. Da API usamos o sinal do CAIXA
 * (entrada +, saída −), que não depende do mapeamento — conta sem mapeamento
 * na API ainda é comparável. A linha do DRE em que a API põe a conta (pelo
 * dre_mappings) é comparada à parte, no de-para.
 */

export type LinhaRelatorio = {
  companyName: string;
  financialPlanId: string;
  financialPlanName: string;
  dreCategory: string;
  month: string;
  amount: number;
};

export type LinhaApi = {
  companyName: string;
  financialPlanId: string;
  name: string;
  dreCategory: string;
  month: string;
  caixa: number;
};

export type Celula = {
  empresa: string;
  conta: string;
  nome: string;
  mes: string;
  relatorio: number;
  api: number;
  diferenca: number; // api − relatório
};

export type ContaDePara = {
  conta: string;
  nome: string;
  /** Linha do DRE onde o relatório põe a conta ("" = não aparece no relatório). */
  linhaRelatorio: string;
  /** Linha do DRE onde a API põe a conta pelo dre_mappings ("" = sem mapeamento ou não aparece). */
  linhaApi: string;
  situacao: "mesma linha" | "linha diferente" | "sem mapeamento na API" | "só no relatório" | "só na API";
  relatorio: number;
  api: number;
  diferenca: number;
  mesesDiferentes: string[];
};

export type LinhaDre = { linha: string; mes: string; relatorio: number; api: number; diferenca: number };

export type ResultadoComparacao = {
  tolerancia: number;
  meses: string[];
  celulas: { total: number; iguais: number; diferentes: number };
  /** Só as células de contas que entram no DRE (com linha no relatório ou no mapeamento da API). */
  celulasNoDre: { total: number; iguais: number; diferentes: number };
  diferentes: Celula[];
  dePara: ContaDePara[];
  linhas: LinhaDre[];
  empresasSoRelatorio: string[];
  empresasSoApi: string[];
};

const r2 = (v: number) => Math.round(v * 100) / 100;

/** Nome de empresa comparável entre o relatório e a API (caixa, acento, espaço). */
export function chaveEmpresa(nome: string): string {
  return (nome || "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toUpperCase()
    .replace(/\s+/g, " ")
    .trim();
}

export function compararLinhas(
  relatorio: LinhaRelatorio[],
  api: LinhaApi[],
  opcoes: { tolerancia?: number; meses?: string[] } = {},
): ResultadoComparacao {
  const tolerancia = opcoes.tolerancia ?? 1;
  const filtroMes = opcoes.meses && opcoes.meses.length ? new Set(opcoes.meses) : null;
  const usa = (m: string) => !filtroMes || filtroMes.has(m);

  type Acc = { empresa: string; conta: string; nome: string; mes: string; relatorio: number; api: number };
  const celulas = new Map<string, Acc>();
  const linhaRel = new Map<string, string>();
  const linhaApi = new Map<string, string>();
  const nomes = new Map<string, string>();
  const empresasRel = new Map<string, string>();
  const empresasApi = new Map<string, string>();
  const temRel = new Set<string>();
  const temApi = new Set<string>();

  const pegar = (empresa: string, conta: string, mes: string, nome: string) => {
    const k = `${chaveEmpresa(empresa)}|${conta}|${mes}`;
    let c = celulas.get(k);
    if (!c) { c = { empresa, conta, nome, mes, relatorio: 0, api: 0 }; celulas.set(k, c); }
    return c;
  };

  for (const l of relatorio) {
    if (!usa(l.month)) continue;
    const conta = l.financialPlanId;
    pegar(l.companyName, conta, l.month, l.financialPlanName).relatorio += l.amount;
    if (!linhaRel.has(conta) && l.dreCategory) linhaRel.set(conta, l.dreCategory);
    nomes.set(conta, l.financialPlanName || nomes.get(conta) || "");
    empresasRel.set(chaveEmpresa(l.companyName), l.companyName);
    temRel.add(conta);
  }
  for (const l of api) {
    if (!usa(l.month)) continue;
    const conta = l.financialPlanId;
    pegar(l.companyName, conta, l.month, l.name).api += l.caixa;
    if (l.dreCategory) linhaApi.set(conta, l.dreCategory);
    if (!nomes.get(conta)) nomes.set(conta, l.name);
    empresasApi.set(chaveEmpresa(l.companyName), l.companyName);
    temApi.add(conta);
  }

  const diferentes: Celula[] = [];
  let iguais = 0;
  const noDre = { total: 0, iguais: 0, diferentes: 0 };
  const porConta = new Map<string, { relatorio: number; api: number; meses: Set<string> }>();
  const mesesVistos = new Set<string>();
  for (const c of Array.from(celulas.values())) {
    if (Math.abs(c.relatorio) < 0.005 && Math.abs(c.api) < 0.005) continue;
    mesesVistos.add(c.mes);
    const pc = porConta.get(c.conta) || { relatorio: 0, api: 0, meses: new Set<string>() };
    pc.relatorio += c.relatorio;
    pc.api += c.api;
    const dif = c.api - c.relatorio;
    const entraNoDre = !!(linhaRel.get(c.conta) || linhaApi.get(c.conta));
    if (entraNoDre) { noDre.total++; if (Math.abs(dif) <= tolerancia) noDre.iguais++; else noDre.diferentes++; }
    if (Math.abs(dif) <= tolerancia) iguais++;
    else {
      pc.meses.add(c.mes);
      diferentes.push({ empresa: c.empresa, conta: c.conta, nome: nomes.get(c.conta) || c.nome, mes: c.mes, relatorio: r2(c.relatorio), api: r2(c.api), diferenca: r2(dif) });
    }
    porConta.set(c.conta, pc);
  }
  diferentes.sort((a, b) => Math.abs(b.diferenca) - Math.abs(a.diferenca));

  const dePara: ContaDePara[] = [];
  for (const [conta, pc] of Array.from(porConta.entries())) {
    const lr = linhaRel.get(conta) || "";
    const la = linhaApi.get(conta) || "";
    let situacao: ContaDePara["situacao"];
    if (!temRel.has(conta)) situacao = "só na API";
    else if (!temApi.has(conta)) situacao = "só no relatório";
    else if (!la) situacao = "sem mapeamento na API";
    else situacao = la === lr ? "mesma linha" : "linha diferente";
    dePara.push({
      conta, nome: nomes.get(conta) || "", linhaRelatorio: lr, linhaApi: la, situacao,
      relatorio: r2(pc.relatorio), api: r2(pc.api), diferenca: r2(pc.api - pc.relatorio),
      mesesDiferentes: Array.from(pc.meses).sort(),
    });
  }
  dePara.sort((a, b) => (a.linhaRelatorio || a.linhaApi).localeCompare(b.linhaRelatorio || b.linhaApi) || a.conta.localeCompare(b.conta));

  // Linha do DRE × mês: o relatório pela linha dele; a API pela linha do mapeamento.
  const linhas = new Map<string, LinhaDre>();
  const somar = (linha: string, mes: string, campo: "relatorio" | "api", v: number) => {
    const k = `${linha}|${mes}`;
    const l = linhas.get(k) || { linha, mes, relatorio: 0, api: 0, diferenca: 0 };
    l[campo] += v;
    linhas.set(k, l);
  };
  for (const c of Array.from(celulas.values())) {
    if (c.relatorio) somar(linhaRel.get(c.conta) || "(sem linha)", c.mes, "relatorio", c.relatorio);
    if (c.api) somar(linhaApi.get(c.conta) || "(sem mapeamento)", c.mes, "api", c.api);
  }
  const listaLinhas = Array.from(linhas.values())
    .map((l) => ({ ...l, relatorio: r2(l.relatorio), api: r2(l.api), diferenca: r2(l.api - l.relatorio) }))
    .sort((a, b) => a.linha.localeCompare(b.linha) || a.mes.localeCompare(b.mes));

  const soRel = Array.from(empresasRel.keys()).filter((k) => !empresasApi.has(k)).map((k) => empresasRel.get(k)!);
  const soApi = Array.from(empresasApi.keys()).filter((k) => !empresasRel.has(k)).map((k) => empresasApi.get(k)!);

  return {
    tolerancia,
    meses: Array.from(mesesVistos).sort(),
    celulas: { total: iguais + diferentes.length, iguais, diferentes: diferentes.length },
    celulasNoDre: noDre,
    diferentes,
    dePara,
    linhas: listaLinhas,
    empresasSoRelatorio: soRel.sort(),
    empresasSoApi: soApi.sort(),
  };
}
