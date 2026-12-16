// Extrato do cliente, aberto do Calendário de Recebimentos e das listas de contas a
// receber (16/12/2026): uma visão do contrato inteiro — quanto era, quanto já foi pago,
// quais parcelas estão pagas e quais ainda não.
//
// No Sienge cada linha de Contas a Receber é uma PARCELA; o contrato é o título
// (billId). Um cliente pode ter mais de um contrato, então o extrato é montado
// por título.
import { ehCondicaoPermuta } from "@/lib/a-receber-regra";
import { classificaBaixaRecebida, ehOperacaoSemCaixa } from "@/lib/extrato-baixas";

export type BaixaDoExtrato = {
  paymentDate?: string | null;
  netAmount?: number | null;
  grossAmount?: number | null;
  operationTypeName?: string | null;
};

export type ParcelaDoSienge = {
  billId: number;
  installmentId: number;
  companyName?: string | null;
  documentNumber?: string | null;
  installmentNumber?: string | null;
  paymentTerm?: { id?: string; descrition?: string; description?: string } | null;
  dueDate?: string | null;
  originalAmount?: number | null;
  correctedBalanceAmount?: number | null;
  discountAmount?: number | null;
  indexerName?: string | null;
  payments?: BaixaDoExtrato[] | null;
};

export type PagamentoDoExtrato = {
  data: string;
  valor: number;
  operacao: string;
  /** Entra no "já pago" (dinheiro que entrou). Substituição, permuta etc. não entram. */
  conta: boolean;
  /** Baixa sem movimento bancário no Sienge: quita a parcela, mas fica fora do "já pago" (como na aba Contas Recebidas). */
  semBanco: boolean;
};

export type SituacaoParcela = "paga" | "parcial" | "vencida" | "a vencer" | "substituída";

export type ParcelaDoExtrato = {
  billId: number;
  installmentId: number;
  rotulo: string;
  tipoId: string;
  vencimento: string;
  valorOriginal: number;
  /** Saldo corrigido em aberto (0 quando quitada). */
  emAberto: number;
  pago: number;
  /** Baixado no Sienge sem movimento bancário (fora do `pago`). */
  semBanco: number;
  pagamentos: PagamentoDoExtrato[];
  /** Quitada só com desconto: a baixa existe, mas chega com valor zero (o Sienge dá 100% de desconto). */
  soDesconto: boolean;
  situacao: SituacaoParcela;
  /** Dias de atraso (positivo) ou dias até vencer (negativo); só para as em aberto. */
  dias: number;
  /** Em aberto e com vencimento passado (vale também para a paga em parte). */
  vencida: boolean;
};

export type ExtratoDoContrato = {
  billId: number;
  empresa: string;
  unidade: string;
  indexador: string;
  /** Soma do valor original das parcelas (sem as substituídas ou canceladas). */
  valorContrato: number;
  totalPago: number;
  /** Baixas sem movimento bancário, fora do total pago. */
  totalSemBanco: number;
  totalEmAberto: number;
  totalVencido: number;
  parcelas: ParcelaDoExtrato[];
  emAberto: ParcelaDoExtrato[];
  pagas: ParcelaDoExtrato[];
  substituidas: ParcelaDoExtrato[];
  /** Parcelas de permuta ainda abertas: não são dinheiro a receber, ficam fora do valor do contrato, do em aberto e do vencido. */
  permutasEmAberto: ParcelaDoExtrato[];
  qtdParcelas: number;
  qtdPagas: number;
  /** Parte do valor original do contrato que já está quitada (0 a 100). */
  pctQuitado: number;
  proxima: ParcelaDoExtrato | null;
  primeiroPagamento: string | null;
  ultimoPagamento: string | null;
};

const dia = (iso: string) => Date.UTC(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, Number(iso.slice(8, 10)));

function rotuloDaParcela(p: ParcelaDoSienge): string {
  const desc = (p.paymentTerm?.descrition || p.paymentTerm?.description || "").trim();
  if (desc) return p.installmentNumber ? `${desc} (${p.installmentNumber})` : desc;
  return p.installmentNumber ? `Parcela ${p.installmentNumber}` : "Parcela";
}

function montarParcela(p: ParcelaDoSienge, hoje: string): ParcelaDoExtrato {
  const pagamentos: PagamentoDoExtrato[] = (p.payments || [])
    .filter(b => b.paymentDate)
    .map(b => {
      // Estorno (baixa negativa) abate do que foi pago: pagamento, estorno e novo
      // pagamento somam um só.
      const classe = classificaBaixaRecebida(b);
      return {
        data: b.paymentDate as string,
        valor: classe.valor,
        operacao: (b.operationTypeName || "Recebimento").trim(),
        conta: classe.conta,
        semBanco: classe.semBanco,
      };
    })
    .filter(b => b.valor !== 0)
    .sort((a, b) => a.data.localeCompare(b.data));

  const pago = Math.max(0, pagamentos.filter(b => b.conta).reduce((s, b) => s + b.valor, 0));
  const semBanco = Math.max(0, pagamentos.filter(b => b.semBanco).reduce((s, b) => s + b.valor, 0));
  const emAberto = Math.max(0, (p.correctedBalanceAmount || 0) - (p.discountAmount || 0));
  const vencimento = p.dueDate || "";
  const quitada = emAberto < 0.01;
  // Quitada sem nenhum dinheiro: a parcela foi trocada por outra (substituição,
  // cancelamento, permuta, distrato). Não é "paga" nem faz parte do valor do contrato.
  const semDinheiro = quitada && pago < 0.01 && semBanco < 0.01;

  const soDesconto = semDinheiro && pagamentos.length === 0
    && (p.payments || []).some(b => b.paymentDate && !ehOperacaoSemCaixa(b.operationTypeName));

  let situacao: SituacaoParcela;
  if (semDinheiro) situacao = "substituída";
  else if (quitada) situacao = "paga";
  else if (pago + semBanco > 0.01) situacao = "parcial";
  else if (vencimento && vencimento < hoje) situacao = "vencida";
  else situacao = "a vencer";

  const dias = !quitada && vencimento ? Math.round((dia(hoje) - dia(vencimento)) / 86_400_000) : 0;

  return {
    billId: p.billId,
    installmentId: p.installmentId,
    rotulo: rotuloDaParcela(p),
    tipoId: (p.paymentTerm?.id || "").toUpperCase(),
    vencimento,
    valorOriginal: p.originalAmount || 0,
    emAberto,
    pago,
    semBanco,
    pagamentos,
    soDesconto,
    situacao,
    dias,
    vencida: !quitada && !!vencimento && vencimento < hoje,
  };
}

/** Títulos (contratos) do cliente, do que tem mais saldo em aberto para o que tem menos. */
export function contratosDoCliente(parcelas: ParcelaDoSienge[]): number[] {
  const aberto = new Map<number, number>();
  for (const p of parcelas) aberto.set(p.billId, (aberto.get(p.billId) ?? 0) + Math.max(0, p.correctedBalanceAmount || 0));
  return Array.from(aberto.entries()).sort((a, b) => b[1] - a[1] || a[0] - b[0]).map(([id]) => id);
}

/**
 * Extrato de um contrato (título). `hoje` em "AAAA-MM-DD". Com `contaPermuta`, a parcela de
 * permuta em aberto soma como as outras: é a regra do A Receber e da Inadimplência na
 * Holding; no modo Silva Packer as duas abas deixam a permuta de fora (a-receber-regra.ts).
 */
export function extratoDoContrato(parcelasDoCliente: ParcelaDoSienge[], billId: number, hoje: string, contaPermuta = false): ExtratoDoContrato {
  const doContrato = parcelasDoCliente.filter(p => p.billId === billId);
  const parcelas = doContrato.map(p => montarParcela(p, hoje)).sort((a, b) => a.vencimento.localeCompare(b.vencimento) || a.installmentId - b.installmentId);

  const substituidas = parcelas.filter(p => p.situacao === "substituída");
  const dePermuta = new Set(contaPermuta ? [] : doContrato.filter(p => ehCondicaoPermuta(p as Parameters<typeof ehCondicaoPermuta>[0])).map(p => p.installmentId));
  const permutasEmAberto = parcelas.filter(p => p.emAberto >= 0.01 && dePermuta.has(p.installmentId));
  const comDinheiro = parcelas.filter(p => p.situacao !== "substituída");
  const validas = comDinheiro.filter(p => !permutasEmAberto.includes(p));
  const emAberto = validas.filter(p => p.emAberto >= 0.01);
  const pagas = validas.filter(p => p.situacao === "paga");

  const valorContrato = validas.reduce((s, p) => s + p.valorOriginal, 0);
  const totalPago = comDinheiro.reduce((s, p) => s + p.pago, 0);
  const totalEmAberto = emAberto.reduce((s, p) => s + p.emAberto, 0);
  const totalVencido = emAberto.filter(p => p.vencimento && p.vencimento < hoje).reduce((s, p) => s + p.emAberto, 0);
  const originalQuitado = pagas.reduce((s, p) => s + p.valorOriginal, 0);

  const datas = comDinheiro.flatMap(p => p.pagamentos.filter(b => b.conta && b.valor > 0).map(b => b.data)).sort();
  const primeira = doContrato[0];

  return {
    billId,
    empresa: primeira?.companyName || "",
    unidade: (primeira?.documentNumber || "").trim(),
    indexador: indexadorDoContrato(doContrato),
    valorContrato,
    totalPago,
    totalSemBanco: comDinheiro.reduce((s, p) => s + p.semBanco, 0),
    totalEmAberto,
    totalVencido,
    parcelas,
    emAberto,
    pagas,
    substituidas,
    permutasEmAberto,
    qtdParcelas: validas.length,
    qtdPagas: pagas.length,
    pctQuitado: valorContrato > 0 ? Math.min(100, (originalQuitado / valorContrato) * 100) : 0,
    proxima: emAberto.find(p => p.vencimento >= hoje) ?? null,
    primeiroPagamento: datas[0] ?? null,
    ultimoPagamento: datas[datas.length - 1] ?? null,
  };
}

/**
 * Índice que corrige o contrato. "REAL" no Sienge é parcela em valor fixo, sem correção:
 * não é índice, então volta vazio e a tela não fala em correção.
 */
function indexadorDoContrato(parcelas: { indexerName?: string | null }[]): string {
  const nomes = parcelas.map(p => (p.indexerName || "").trim());
  return nomes.find(n => n && n.toUpperCase() !== "REAL") || "";
}
