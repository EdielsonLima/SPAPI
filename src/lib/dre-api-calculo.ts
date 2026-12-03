import { getCachedOutcomeContaining, getCachedIncomeContaining, getCachedBankMovementsContaining, getCachedTodosMovimentosContaining, getCachedTodosMovimentosData, getDreMappings } from "@/lib/db";
import { renovarTodosMovimentos } from "@/lib/refreshCache";
import { periodosDoPainel } from "@/lib/painel-periodos";

/** Cache all: mais velho que isto é buscado de novo no Sienge (~15 s, 146 MB) antes de calcular. */
const VALIDADE_TODOS_MOVIMENTOS_MS = 24 * 60 * 60 * 1000;

// Depois de uma falha do Sienge, espera antes de tentar de novo (cada tentativa são 146 MB).
const ESPERA_DEPOIS_DE_FALHA_MS = 5 * 60 * 1000;
const estadoRenovacao = globalThis as unknown as { __dreTodosFalhouEm?: number };

async function todosMovimentosAtuais(inicio: string, fim: string) {
  // Olha só a data antes; os dados são lidos uma vez, no fim.
  const data = await getCachedTodosMovimentosData(inicio, fim);
  const idade = data ? Date.now() - data.getTime() : Infinity;
  const painel = periodosDoPainel();
  const noPeriodo = inicio >= painel.inicio && fim <= painel.fim;
  const falhouHaPouco = Date.now() - (estadoRenovacao.__dreTodosFalhouEm || 0) < ESPERA_DEPOIS_DE_FALHA_MS;
  if (idade > VALIDADE_TODOS_MOVIMENTOS_MS && noPeriodo && !falhouHaPouco) {
    try {
      await renovarTodosMovimentos();
    } catch (e) {
      estadoRenovacao.__dreTodosFalhouEm = Date.now();
      console.error("[dre-api] movimentos bancários (todos) não renovaram, uso o guardado:", e instanceof Error ? e.message : e);
    }
  }
  return getCachedTodosMovimentosContaining(inicio, fim);
}

// DRE API — calcula DRE em runtime a partir das movimentações financeiras do
// Sienge, sem depender do Excel.
//
// FONTE (03/12/2026, Edielson: "seguir o relatório"): a soma dos MOVIMENTOS
// BANCÁRIOS com conta financeira (cache `all:`), cada um com o sinal do
// Sienge (E +, S −, valor como vem, estorno negativo anula). É o que o
// relatório "Demonstrativo de Resultado" do Sienge soma: a baixa de um título
// gera um movimento por conta — o custo pelo BRUTO, a retenção de imposto em
// "(-) Retenção de ISS/INSS/…" (+), o acréscimo recebido em 10515, o desconto
// em 10106/1070304, a multa paga em 2090105 — e o resgate de aplicação entra
// em 1070301. Conferido em 2026 (jan–nov) contra o relatório: SP 4.116 de
// 4.117 células, Holding 281 de 285 (as 4 = baixas de nov lançadas depois da
// planilha). Antes somava o LÍQUIDO da baixa (outcome/income netAmount) e só
// 69% das células batiam. Sem o cache `all:` vale a regra antiga (abaixo).
// Conta sem mapeamento: de CP/CR aparece com dreCategory vazio (como antes);
// de movimento avulso (transferência, aplicação, tarifa sem conta no DRE) fica
// de fora.
// Tirado de src/app/api/dre-api/route.ts em 03/12/2026 para a comparação com
// o relatório (dre-comparacao.ts) usar o mesmo cálculo, por empresa.
//
// Agrupa por financialCategoryId (paymentsCategories[].financialCategoryId)
// e usa a tabela dre_mappings (financialPlanId → dreCategory) pra obter a
// linha DRE correspondente. Conta sem mapping aparece com dreCategory vazio.
//
// IMPORTANTE — sinais: DreTab calcula lucroBruto = receita + custo_variavel
// (soma). O Excel armazena custo_variavel como negativo. Pra DRE API bater
// com a mesma fórmula, aplico sinal negativo nas categorias de despesa
// listadas em NEGATIVE_CATEGORIES (espelho de dre-tab.tsx linha 56-64).
export const NEGATIVE_CATEGORIES = new Set([
  "custo_variavel",
  "custo_fixo",
  "despesas_financeiras",
  "despesas_tributarias",
  "imobilizacoes",
  "retiradas",
  "saidas_nao_operacionais",
]);

// Contas do plano financeiro que representam movimentacao bancaria/financeira
// interna (transferencias, aplicacoes/resgates, retencoes temporarias) — nao
// entram na DRE, sao apenas movimento de caixa entre contas. Identificadas em
// 2026-05-13 cruzando /api/dre-api/unmapped com o plano financeiro do Sienge.
export const IGNORED_FINANCIAL_CATEGORIES = new Set([
  "10307",      // Transferências Entre Contas
  "1070301",    // Resgate de aplicações financeiras
  "1070305",    // Estorno da Taxa IR da Aplicação (Banco)
  "1070306",    // Estorno da Taxa IOF da Aplicação (Banco)
  "1070309",    // Aplicação
  "2090117",    // Resgate de Aplicação (Banco)
  "2090118",    // Estorno de Resgate Automático (BANCO)
  "2090119",    // Garantia Bloqueada / DAC (Banco)
  "10601",      // Retenção de Caução/Sinal
  "201150251",  // Pagamento Retenção Caução/Sinal
  "202020412",  // Movimentações Administrativas (Escritório) — R$ 11M em BMs
                // avulsos, suspeita de transferencia interna intercompany
]);

type SiengePayment = {
  netAmount: number;
  paymentDate?: string;
  operationTypeName?: string;
  interestAmount?: number;
  fineAmount?: number;
  monetaryCorrectionAmount?: number;
};

type SiengePaymentsCategory = {
  financialCategoryId: string | number;
  financialCategoryName: string;
  financialCategoryRate?: number; // 0-100, proporção do payment
  costCenterName?: string;
};

type SiengeOutcomeItem = {
  companyName: string;
  documentIdentificationName?: string | null;
  forecastDocument?: string | null;
  paymentsCategories?: SiengePaymentsCategory[];
  payments?: SiengePayment[];
};

type SiengeReceipt = {
  netAmount?: number;
  paymentDate?: string;
  additionAmount?: number;
  interestAmount?: number;
  fineAmount?: number;
  monetaryCorrectionAmount?: number;
};

type SiengeIncomeItem = {
  companyName: string;
  documentIdentificationName?: string | null;
  receiptsCategories?: SiengePaymentsCategory[];
  paymentsCategories?: SiengePaymentsCategory[];
  payments?: SiengePayment[];
  receipts?: SiengeReceipt[];
};

type SiengeBankMovementItem = {
  companyName: string;
  bankMovementAmount: number;
  bankMovementDate?: string;
  bankMovementHistoricName?: string;
  bankMovementOperationType?: string;
  documentIdentificationName?: string | null;
  billId?: number | null;
  bankMovementOriginId?: string; // CP, CR, BC, RV…
  financialCategories?: SiengePaymentsCategory[];
};

function isExcludedDocType(name: string | null | undefined): boolean {
  if (!name) return false;
  const n = name
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toUpperCase()
    .trim();
  return n.startsWith("PREVISAO");
}

// Filtros de BMs avulsos pra DRE — mesmos validados nas páginas CP/CR.
// IMPORTANTE:
// - billId DEVE ser null pra evitar duplicacao com outcome.payments[]
//   (BMs vinculados a bills sao a mesma movimentacao que ja aparece no payment)
// - "Transferência" no historic pode ser:
//   (a) transferencia interna entre contas da mesma empresa → excluir
//   (b) transferencia intercompany legitima classificada como receita/despesa
//       → INCLUIR (sera filtrada por IGNORED_FINANCIAL_CATEGORIES se for 10307,
//       ou processada normalmente se for receita/despesa real)
//   Diferenciamos pelo `financialCategories`: se a categoria for IGNORED ou
//   estiver vazia, e transferencia interna → excluir.
function hasMeaningfulCategory(cats: SiengePaymentsCategory[]): boolean {
  if (cats.length === 0) return false;
  return cats.some(c => !IGNORED_FINANCIAL_CATEGORIES.has(String(c.financialCategoryId).trim()));
}

function bmIsRelevantOutflow(bm: SiengeBankMovementItem, mapeadas: Set<string>): boolean {
  if (!bm.bankMovementAmount || bm.bankMovementAmount === 0) return false;
  if (bm.billId) return false; // ja contado em outcome.payments[]
  if (bm.bankMovementOperationType !== "S") return false;
  const docName = (bm.documentIdentificationName || "").toUpperCase();
  if (docName.includes("TRANSFER") && docName.includes("ENTRE CONTAS")) return false;
  const cats = bm.financialCategories || [];
  if (!hasMeaningfulCategory(cats)) return false;
  const historic = (bm.bankMovementHistoricName || "").toLowerCase();
  // Bloqueia "Reapropriacao de valores no abatimento de adiantamento" —
  // sao registros contabeis criados quando uma fatura e paga via abatimento
  // de adiantamento previo, NAO sao despesa nova. Validado 2026-05-13 com
  // conta 202020417 GALPAO RUA CANELINHA: R$ 715k em Reaprops duplicando
  // outcome.payments. Tambem bloqueia se o nome indica abatimento direto.
  if (historic.includes("reaprop")) return false;
  if (historic.includes("abatimento") && historic.includes("adiant")) return false;
  // Bloqueia historic financeiros internos APENAS quando nao ha categoria
  // mapeada como real (despesa/receita). Se tem categoria real, deixa passar.
  const exclHistoric = ["rendimento", "aplicação", "aplicacao", "resgate", "saque", "depósito", "deposito", "recebimento", "cheque"];
  if (exclHistoric.some(p => historic.includes(p)) && !hasMappedRealCategory(cats, mapeadas)) return false;
  return true;
}

function bmIsRelevantInflow(bm: SiengeBankMovementItem, mapeadas: Set<string>): boolean {
  if (!bm.bankMovementAmount || bm.bankMovementAmount === 0) return false;
  if (bm.billId) return false; // já está em receipts[]
  if (bm.bankMovementOperationType !== "E") return false;
  const cats = bm.financialCategories || [];
  if (!hasMeaningfulCategory(cats)) return false;
  const historic = (bm.bankMovementHistoricName || "").toLowerCase().trim();
  // Bloqueia historic financeiros internos APENAS quando nao ha categoria
  // mapeada como real. Transferencias intercompany categorizadas como receita
  // (ex: 10302 - Receita de Locacao Outras Empresas) DEVEM passar aqui.
  const exclHistoric = ["aplicação", "aplicacao", "saque", "depósito", "deposito", "cheque emitido"];
  if (historic === "aplicação" || historic === "aplicacao") return false;
  if (exclHistoric.some(p => historic.includes(p)) && !hasMappedRealCategory(cats, mapeadas)) return false;
  if (historic.includes("pagamento") && !hasMappedRealCategory(cats, mapeadas)) return false;
  return true;
}

// Categorias mapeadas pra alguma linha real da DRE (receita/despesa) sao
// "categorias reais"; aceitamos elas mesmo quando o historic do BM sugere
// movimento interno. Vem das dre_mappings de cada chamada.
function hasMappedRealCategory(cats: SiengePaymentsCategory[], mapeadas: Set<string>): boolean {
  return cats.some(c => mapeadas.has(String(c.financialCategoryId).trim()));
}

function readArray<T>(payload: unknown, key = "data"): T[] {
  if (!payload || typeof payload !== "object") return [];
  const r = payload as Record<string, unknown>;
  const candidates = [r[key], r.data, r.results];
  for (const c of candidates) {
    if (Array.isArray(c)) return c as T[];
  }
  return [];
}

export type LinhaDreApi = {
  companyName: string;
  financialPlanId: string;
  name: string;
  dreCategory: string;
  month: string;
  /** Valor com o sinal da linha do DRE (o que a tela soma). */
  amount: number;
  /** Valor com o sinal do caixa: entrada +, saída −. Não depende do mapeamento. */
  caixa: number;
};

export type OpcoesDreApi = {
  year: string;
  companiesFilter?: Set<string> | null; // nomes em maiúsculas
  excludeCompanies?: Set<string>;       // nomes em maiúsculas
  monthsFilter?: Set<string> | null;    // "01".."12"
};

/** Uma linha por empresa × conta × mês. */
export async function calcularDreApi(opts: OpcoesDreApi): Promise<LinhaDreApi[]> {
  const { year } = opts;
  const companiesFilter = opts.companiesFilter ?? null;
  const excludeCompanies = opts.excludeCompanies ?? new Set<string>();
  const monthsFilter = opts.monthsFilter ?? null;
  const isHoldingMode = companiesFilter && companiesFilter.has("SILVA ADMINISTRADORA HOLDING LTDA");
  const companyMode = isHoldingMode ? "holding" : "sp";

  const startDate = `${year}-01-01`;
  const endDate = `${year}-12-31`;

  const [todosMovimentos, mappingsByCategory] = await Promise.all([
    todosMovimentosAtuais(startDate, endDate),
    getDreMappings(companyMode),
  ]);

  // Inverte dre_mappings: financialPlanId → dreCategory
  const fpToDre: Record<string, string> = {};
  const fpNames: Record<string, string> = {};
  for (const [dreCat, rows] of Object.entries(mappingsByCategory)) {
    for (const r of rows) {
      fpToDre[r.financialPlanId] = dreCat;
      fpNames[r.financialPlanId] = r.financialPlanName;
    }
  }
  // BMs com historic "Transferência" passam desde que a categoria seja mapeada
  // (ex: 10302 - Receita de Locacao Outras Empresas e uma transferencia
  // intercompany legitima categorizada como receita).
  const mapeadas = new Set(Object.keys(fpToDre));

  const acc = new Map<string, LinhaDreApi>();

  const todos = readArray<SiengeBankMovementItem>(todosMovimentos?.data);
  if (todos.length > 0) {
    for (const bm of todos) {
      const empresa = bm.companyName || "";
      if (companiesFilter && !companiesFilter.has(empresa.toUpperCase())) continue;
      if (excludeCompanies.has(empresa.toUpperCase())) continue;
      const data = bm.bankMovementDate;
      if (!data || data.substring(0, 4) !== year) continue;
      const mm = data.substring(5, 7);
      if (monthsFilter && !monthsFilter.has(mm)) continue;
      const direcao = bm.bankMovementOperationType === "E" ? 1 : bm.bankMovementOperationType === "S" ? -1 : 0;
      const valor = Number(bm.bankMovementAmount) || 0;
      if (!direcao || !valor) continue;
      const doTitulo = bm.bankMovementOriginId === "CP" || bm.bankMovementOriginId === "CR";
      for (const cat of bm.financialCategories || []) {
        const fcId = String(cat.financialCategoryId || "").trim();
        if (!fcId) continue;
        const dreCat = fpToDre[fcId] || "";
        if (!dreCat && (!doTitulo || IGNORED_FINANCIAL_CATEGORIES.has(fcId))) continue;
        const rate = typeof cat.financialCategoryRate === "number" && cat.financialCategoryRate > 0 ? cat.financialCategoryRate / 100 : 1;
        const v = direcao * valor * rate;
        if (v === 0) continue;
        const chave = `${empresa}\u0000${fcId}\u0000${mm}`;
        let linha = acc.get(chave);
        if (!linha) {
          linha = { companyName: empresa, financialPlanId: fcId, name: fpNames[fcId] || cat.financialCategoryName || `Conta ${fcId}`, dreCategory: dreCat, month: mm, amount: 0, caixa: 0 };
          acc.set(chave, linha);
        }
        linha.amount += v;
        linha.caixa += v;
      }
    }
    return Array.from(acc.values());
  }

  // Regra antiga (sem o cache `all:`): líquido das baixas + avulsos.
  const [outcomeCache, incomeCache, bmCache] = await Promise.all([
    getCachedOutcomeContaining(startDate, endDate),
    getCachedIncomeContaining(startDate, endDate),
    getCachedBankMovementsContaining(startDate, endDate),
  ]);

  // direcao: +1 entrada de caixa, −1 saída
  const addToAcc = (companyName: string, cat: SiengePaymentsCategory, amount: number, dateStr: string | undefined, direcao: 1 | -1) => {
    if (!dateStr) return;
    const yr = dateStr.substring(0, 4);
    if (yr !== year) return;
    const mm = dateStr.substring(5, 7);
    if (monthsFilter && !monthsFilter.has(mm)) return;

    const fcId = String(cat.financialCategoryId || "").trim();
    if (!fcId) return;
    if (IGNORED_FINANCIAL_CATEGORIES.has(fcId)) return;

    const rate = typeof cat.financialCategoryRate === "number" && cat.financialCategoryRate > 0
      ? cat.financialCategoryRate / 100
      : 1;
    const dreCat = fpToDre[fcId] || "";
    const sign = NEGATIVE_CATEGORIES.has(dreCat) ? -1 : 1;
    const value = sign * amount * rate;
    if (value === 0) return;

    const name = fpNames[fcId] || cat.financialCategoryName || `Conta ${fcId}`;
    const chave = `${companyName}\u0000${fcId}\u0000${mm}`;
    let linha = acc.get(chave);
    if (!linha) {
      linha = { companyName, financialPlanId: fcId, name, dreCategory: dreCat, month: mm, amount: 0, caixa: 0 };
      acc.set(chave, linha);
    }
    linha.amount += value;
    linha.caixa += direcao * amount * rate;
  };

  // 1) Outcome (despesas — saída de caixa)
  const outcomeItems = readArray<SiengeOutcomeItem>(outcomeCache?.data);
  for (const item of outcomeItems) {
    if (companiesFilter && !companiesFilter.has((item.companyName || "").toUpperCase())) continue;
    if (excludeCompanies.has((item.companyName || "").toUpperCase())) continue;
    if (isExcludedDocType(item.documentIdentificationName) || item.forecastDocument === "S") continue;
    const cats = item.paymentsCategories || [];
    if (cats.length === 0) continue;
    const payments = item.payments || [];
    for (const p of payments) {
      if (!p.netAmount || !p.paymentDate) continue;
      for (const c of cats) addToAcc(item.companyName || "", c, p.netAmount, p.paymentDate, -1);
    }
  }

  // 2) Income (receitas — entrada de caixa)
  // NOTA 2026-05-13: tentei sintetizar a linha "1.05.15 - Acrescimo" usando
  // receipt.additionAmount, mas esse campo retorna R$ 401k (= juros + multa
  // de tudo) enquanto o relatorio oficial do Sienge "Contas Recebidas"
  // mostra R$ 40.579,17. O Sienge calcula "Acrescimo" com regra propria que
  // nao corresponde a um campo unico da bulk API. Sem definicao oficial,
  // aceitar a diff residual de ~R$ 24k em R$ 22M (0,11%).
  const incomeItems = readArray<SiengeIncomeItem>(incomeCache?.data);
  for (const item of incomeItems) {
    if (companiesFilter && !companiesFilter.has((item.companyName || "").toUpperCase())) continue;
    if (excludeCompanies.has((item.companyName || "").toUpperCase())) continue;
    if (isExcludedDocType(item.documentIdentificationName)) continue;
    const cats = item.receiptsCategories || item.paymentsCategories || [];
    if (cats.length === 0) continue;
    const payments = item.payments || [];
    for (const p of payments) {
      if (!p.netAmount || p.netAmount <= 0 || !p.paymentDate) continue;
      for (const c of cats) addToAcc(item.companyName || "", c, p.netAmount, p.paymentDate, 1);
    }
  }

  // 3) Bank Movements (avulsos sem bill)
  const bmItems = readArray<SiengeBankMovementItem>(bmCache?.data);
  for (const bm of bmItems) {
    if (companiesFilter && !companiesFilter.has((bm.companyName || "").toUpperCase())) continue;
    if (excludeCompanies.has((bm.companyName || "").toUpperCase())) continue;
    const cats = bm.financialCategories || [];
    if (cats.length === 0) continue;
    const date = bm.bankMovementDate;
    if (bmIsRelevantOutflow(bm, mapeadas)) {
      const amount = Math.abs(bm.bankMovementAmount);
      for (const c of cats) addToAcc(bm.companyName || "", c, amount, date, -1);
    } else if (bmIsRelevantInflow(bm, mapeadas)) {
      const amount = Math.abs(bm.bankMovementAmount);
      for (const c of cats) addToAcc(bm.companyName || "", c, amount, date, 1);
    }
  }

  return Array.from(acc.values());
}
