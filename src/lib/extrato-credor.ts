// Extrato do credor, aberto do Calendário de Pagamentos e das listas de contas a
// pagar (16/12/2026): o mesmo desenho do extrato do cliente, do lado das contas a pagar —
// quanto já foi lançado para o credor, quanto foi pago, o que falta e o que venceu.
//
// No contas a pagar não existe "contrato": o credor tem vários títulos (notas,
// faturas), cada um com uma ou mais parcelas. O extrato junta todas as parcelas
// de todos os títulos do credor que o painel carregou.
import { ehOperacaoSemCaixa } from "@/lib/extrato-baixas";

export type BaixaDoCredor = {
  paymentDate?: string | null;
  netAmount?: number | null;
  operationTypeName?: string | null;
};

export type ParcelaAPagarDoSienge = {
  billId: number;
  installmentId: number;
  companyName?: string | null;
  documentIdentificationId?: string | null;
  documentNumber?: string | null;
  dueDate?: string | null;
  originalAmount?: number | null;
  correctedBalanceAmount?: number | null;
  discountAmount?: number | null;
  taxAmount?: number | null;
  payments?: BaixaDoCredor[] | null;
};

export type PagamentoAoCredor = {
  data: string;
  valor: number;
  operacao: string;
  /** Entra no "já pago" (dinheiro que saiu, ou estorno dele). Substituição, permuta etc. não entram. */
  conta: boolean;
};

export type SituacaoAPagar = "paga" | "parcial" | "vencida" | "a vencer" | "baixada sem pagamento";

export type ParcelaDoCredor = {
  billId: number;
  installmentId: number;
  /** "NFE 1234" — tipo e número do documento. */
  documento: string;
  /** Parcelas do mesmo título: "2/3"; título de parcela única: "". */
  parcela: string;
  empresa: string;
  vencimento: string;
  valorOriginal: number;
  emAberto: number;
  pago: number;
  pagamentos: PagamentoAoCredor[];
  situacao: SituacaoAPagar;
  /** Dias de atraso (positivo) ou dias até vencer (negativo); só para as em aberto. */
  dias: number;
  vencida: boolean;
};

export type ExtratoDoCredor = {
  /** Soma do valor original das parcelas (sem as baixadas sem pagamento). */
  totalLancado: number;
  totalPago: number;
  totalEmAberto: number;
  totalVencido: number;
  parcelas: ParcelaDoCredor[];
  emAberto: ParcelaDoCredor[];
  pagas: ParcelaDoCredor[];
  semPagamento: ParcelaDoCredor[];
  qtdTitulos: number;
  qtdParcelas: number;
  qtdPagas: number;
  /** Parte do valor original já quitada (0 a 100). */
  pctQuitado: number;
  proxima: ParcelaDoCredor | null;
  primeiroPagamento: string | null;
  ultimoPagamento: string | null;
  empresas: string[];
};

const dia = (iso: string) => Date.UTC(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, Number(iso.slice(8, 10)));

/** Saldo em aberto da parcela — mesma conta de `effectiveOpenAmount` (contas a pagar). */
function saldoEmAberto(p: ParcelaAPagarDoSienge): number {
  const corrigido = p.correctedBalanceAmount || 0;
  const desconto = p.discountAmount || 0;
  const original = p.originalAmount || 0;
  const impostoNoSaldo = original > 0 && Math.abs(original - corrigido) < 0.01;
  return Math.max(0, corrigido - desconto - (impostoNoSaldo ? (p.taxAmount || 0) : 0));
}

function montarParcela(p: ParcelaAPagarDoSienge, parcelasDoTitulo: number, hoje: string): ParcelaDoCredor {
  const pagamentos: PagamentoAoCredor[] = (p.payments || [])
    .filter(b => b.paymentDate && (b.netAmount || 0) !== 0)
    .map(b => ({
      data: b.paymentDate as string,
      valor: b.netAmount || 0,
      operacao: (b.operationTypeName || "Pagamento").trim(),
      // Estorno vem negativo e abate; só fica de fora o que nem é operação de caixa.
      conta: !ehOperacaoSemCaixa(b.operationTypeName),
    }))
    .sort((a, b) => a.data.localeCompare(b.data));

  const pago = Math.max(0, pagamentos.filter(b => b.conta).reduce((s, b) => s + b.valor, 0));
  const emAberto = saldoEmAberto(p);
  const vencimento = p.dueDate || "";
  const quitada = emAberto < 0.01;
  // Quitada sem nenhum dinheiro: título substituído, cancelado, abatido ou pago com bens.
  const semDinheiro = quitada && pago < 0.01;

  let situacao: SituacaoAPagar;
  if (semDinheiro) situacao = "baixada sem pagamento";
  else if (quitada) situacao = "paga";
  else if (pago > 0.01) situacao = "parcial";
  else if (vencimento && vencimento < hoje) situacao = "vencida";
  else situacao = "a vencer";

  const tipo = (p.documentIdentificationId || "").trim();
  const numero = (p.documentNumber || "").trim();

  return {
    billId: p.billId,
    installmentId: p.installmentId,
    documento: [tipo, numero].filter(Boolean).join(" ") || `Título ${p.billId}`,
    parcela: parcelasDoTitulo > 1 ? `${p.installmentId}/${parcelasDoTitulo}` : "",
    empresa: (p.companyName || "").trim(),
    vencimento,
    valorOriginal: p.originalAmount || 0,
    emAberto,
    pago,
    pagamentos,
    situacao,
    dias: !quitada && vencimento ? Math.round((dia(hoje) - dia(vencimento)) / 86_400_000) : 0,
    vencida: !quitada && !!vencimento && vencimento < hoje,
  };
}

/** Extrato de um credor a partir de todas as parcelas dele. `hoje` em "AAAA-MM-DD". */
export function extratoDoCredor(parcelasDoCredor: ParcelaAPagarDoSienge[], hoje: string): ExtratoDoCredor {
  const porTitulo = new Map<number, number>();
  for (const p of parcelasDoCredor) porTitulo.set(p.billId, (porTitulo.get(p.billId) ?? 0) + 1);

  const parcelas = parcelasDoCredor
    .map(p => montarParcela(p, porTitulo.get(p.billId) ?? 1, hoje))
    .sort((a, b) => a.vencimento.localeCompare(b.vencimento) || a.billId - b.billId || a.installmentId - b.installmentId);

  const semPagamento = parcelas.filter(p => p.situacao === "baixada sem pagamento");
  const validas = parcelas.filter(p => p.situacao !== "baixada sem pagamento");
  const emAberto = validas.filter(p => p.emAberto >= 0.01);
  const pagas = validas.filter(p => p.situacao === "paga");

  const totalLancado = validas.reduce((s, p) => s + p.valorOriginal, 0);
  const originalQuitado = pagas.reduce((s, p) => s + p.valorOriginal, 0);
  const datas = validas.flatMap(p => p.pagamentos.filter(b => b.conta && b.valor > 0).map(b => b.data)).sort();

  return {
    totalLancado,
    totalPago: validas.reduce((s, p) => s + p.pago, 0),
    totalEmAberto: emAberto.reduce((s, p) => s + p.emAberto, 0),
    totalVencido: emAberto.filter(p => p.vencida).reduce((s, p) => s + p.emAberto, 0),
    parcelas,
    emAberto,
    pagas,
    semPagamento,
    qtdTitulos: new Set(validas.map(p => p.billId)).size,
    qtdParcelas: validas.length,
    qtdPagas: pagas.length,
    pctQuitado: totalLancado > 0 ? Math.min(100, (originalQuitado / totalLancado) * 100) : 0,
    proxima: emAberto.find(p => p.vencimento >= hoje) ?? null,
    primeiroPagamento: datas[0] ?? null,
    ultimoPagamento: datas[datas.length - 1] ?? null,
    empresas: Array.from(new Set(validas.map(p => p.empresa).filter(Boolean))).sort(),
  };
}
