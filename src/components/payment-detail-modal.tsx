"use client";

// Extrato do credor (16/12/2026): ao clicar num credor no Calendário de
// Pagamentos, o modal mostra tudo o que há com ele — quanto foi lançado, quanto
// já foi pago, o que falta e o que venceu, com as parcelas em aberto de um lado
// e as pagas do outro. Mesmo desenho do extrato do cliente
// (receipt-detail-modal.tsx). Os dados do título clicado ficam no fim, recolhidos.
// As contas estão em src/lib/extrato-credor.ts.
import { useEffect, useMemo, useState } from "react";
import { CheckCircle2, ChevronDown, CircleDollarSign, Wallet } from "lucide-react";
import { CADASTRO_CREDOR, quantosCadastros } from "@/lib/extrato-historico";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { CLASSE_FAIXA, CLASSE_JANELA, useFocoDeVolta } from "@/components/painel-detalhe";
import { Button } from "@/components/ui/button";
import { formatCurrency, formatDate, effectiveOpenAmount } from "@/lib/dashboard-utils";
import { extratoDoCredor, type ParcelaAPagarDoSienge, type ParcelaDoCredor } from "@/lib/extrato-credor";
import { SiengeOutcome } from "@/types/sienge";

interface Props {
  item: SiengeOutcome | null;
  open: boolean;
  onClose: () => void;
  // Todos os títulos do mesmo credor (abertos + pagos). Sem isso o extrato sai
  // só com o título clicado.
  creditorHistory?: SiengeOutcome[];
  // Aberto pela lista de credores (Contas a Pagar / Pagas): não há título
  // clicado, então some o destaque e o bloco "Título selecionado".
  semTituloClicado?: boolean;
}

const hojeIso = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

// Encargos (multa 2% + juros 1% a.m. pro-rata) — fórmula validada em
// contas-table.tsx. Retorna 0 quando não vencido.
function calcEncargos(item: SiengeOutcome): number {
  if (!item.dueDate) return 0;
  const due = new Date(item.dueDate + "T00:00:00");
  const hoje = new Date();
  hoje.setHours(0, 0, 0, 0);
  let dias = Math.floor((hoje.getTime() - due.getTime()) / 86400000);
  if (dias <= 0) return 0;
  if (dias > 365) dias = dias - 1;
  const saldo = item.correctedBalanceAmount || 0;
  const multa = saldo * 0.02;
  const juros = (saldo + multa) * 0.01 * (dias / 30);
  return multa + juros;
}

// Cartão no padrão do painel: borda fina, ponto de estado antes do rótulo e o valor
// sempre inteiro (a letra encolhe em tela estreita, nunca corta).
function Cartao({ rotulo, valor, apoio, tom = "neutro" }: {
  rotulo: string; valor: string; apoio?: string;
  tom?: "neutro" | "pago" | "aberto" | "vencido";
}) {
  const ponto = { neutro: "bg-slate-400", pago: "bg-emerald-500", aberto: "bg-sky-500", vencido: "bg-red-500" }[tom];
  const cor = {
    neutro: "text-slate-800 dark:text-slate-100",
    pago: "text-emerald-700 dark:text-emerald-300",
    aberto: "text-sky-700 dark:text-sky-300",
    vencido: "text-red-700 dark:text-red-300",
  }[tom];
  return (
    <div className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-3 min-w-0">
      <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-600 dark:text-slate-400">
        <span className={`h-1.5 w-1.5 rounded-full flex-shrink-0 ${ponto}`} />
        {rotulo}
      </div>
      <div className={`mt-1 text-[clamp(0.9rem,1.3vw,1.125rem)] font-semibold tabular-nums leading-tight whitespace-nowrap ${cor}`}>{valor}</div>
      {apoio && <div className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-400">{apoio}</div>}
    </div>
  );
}

// Empresa ou contrato em botão: carmim só no escolhido, como os anos do painel.
const chip = (ativo: boolean) =>
  `inline-flex items-center rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors ${ativo
    ? "chip-ativo"
    : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-slate-400 dark:hover:border-slate-500"}`;
const etiqueta = "inline-flex items-center rounded-lg border border-slate-200 bg-white text-slate-700 px-2.5 py-1 text-xs font-medium dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200";

function SeloSituacao({ parcela }: { parcela: ParcelaDoCredor }) {
  const vermelho = "inline-flex rounded-full bg-red-50 text-red-700 border border-red-200 px-2 py-0.5 text-[10px] font-semibold whitespace-nowrap dark:bg-red-950/40 dark:text-red-300 dark:border-red-800";
  const plural = parcela.dias === 1 ? "dia" : "dias";
  if (parcela.situacao === "vencida") return <span className={vermelho}>Vencida há {parcela.dias} {plural}</span>;
  if (parcela.situacao === "parcial" && parcela.vencida) return <span className={vermelho} title="Paga em parte">Resto vencido há {parcela.dias} {plural}</span>;
  if (parcela.situacao === "parcial") {
    return <span className="inline-flex rounded-full bg-amber-50 text-amber-700 border border-amber-200 px-2 py-0.5 text-[10px] font-semibold whitespace-nowrap dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800">Paga em parte</span>;
  }
  const falta = -parcela.dias;
  const texto = falta === 0 ? "Vence hoje" : falta === 1 ? "Vence amanhã" : falta <= 60 ? `Vence em ${falta} dias` : "A vencer";
  return <span className="inline-flex rounded-full bg-slate-50 text-slate-600 border border-slate-200 px-2 py-0.5 text-[10px] font-medium whitespace-nowrap dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700">{texto}</span>;
}

/** Documento + parcela; a empresa embaixo quando o credor atende mais de uma. */
function Documento({ parcela, mostrarEmpresa }: { parcela: ParcelaDoCredor; mostrarEmpresa: boolean }) {
  return (
    <div className="min-w-0">
      <div className="font-medium text-slate-700 dark:text-slate-200 truncate">
        {parcela.documento}
        {parcela.parcela && <span className="ml-1 text-[10px] font-normal text-slate-500 dark:text-slate-400">parc. {parcela.parcela}</span>}
      </div>
      {mostrarEmpresa && parcela.empresa && <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">{parcela.empresa}</div>}
    </div>
  );
}

const cabecalhoTabela = "text-[10px] uppercase tracking-wider font-semibold text-slate-500 dark:text-slate-400 py-2 px-2.5";
const KV = ({ label, value }: { label: string; value: React.ReactNode }) => (
  <div className="flex items-center justify-between gap-3 py-1">
    <span className="text-xs text-slate-500 dark:text-slate-400">{label}</span>
    <span className="text-xs font-medium text-slate-800 dark:text-slate-200 tabular-nums text-right">{value}</span>
  </div>
);
const tituloSecao = "text-[10px] font-bold uppercase tracking-widest text-slate-500 dark:text-slate-400 mt-2 mb-1";

export function PaymentDetailModal({ item, open, onClose, creditorHistory, semTituloClicado = false }: Props) {
  const foco = useFocoDeVolta();
  const [detalheAberto, setDetalheAberto] = useState(false);
  // Filtro por empresa: clicar numa empresa mostra só os títulos dela; clicar de novo volta a todas.
  const [empresa, setEmpresa] = useState<string | null>(null);
  // Outro credor/título clicado: recolhe o detalhe e tira o filtro.
  useEffect(() => { setDetalheAberto(false); setEmpresa(null); }, [item?.billId, item?.installmentId, item?.creditorId]);

  const hoje = useMemo(() => hojeIso(), []);
  const historico = useMemo<ParcelaAPagarDoSienge[]>(() => {
    const base: SiengeOutcome[] = creditorHistory && creditorHistory.length > 0 ? creditorHistory : item ? [item] : [];
    return base.map(i => ({
      billId: i.billId,
      installmentId: i.installmentId,
      companyName: i.companyName,
      documentIdentificationId: i.documentIdentificationId,
      documentNumber: i.documentNumber,
      dueDate: i.dueDate,
      originalAmount: i.originalAmount,
      correctedBalanceAmount: i.correctedBalanceAmount,
      discountAmount: i.discountAmount,
      taxAmount: i.taxAmount,
      payments: i.payments,
    }));
  }, [creditorHistory, item]);
  // Empresas do credor: sempre da lista inteira, para o filtro não esconder as outras.
  const empresasDoCredor = useMemo(() => Array.from(new Set(historico.map(p => (p.companyName || "").trim()).filter(Boolean))).sort(), [historico]);
  const empresaAtiva = empresa && empresasDoCredor.includes(empresa) ? empresa : null;
  const extrato = useMemo(
    () => extratoDoCredor(empresaAtiva ? historico.filter(p => (p.companyName || "").trim() === empresaAtiva) : historico, hoje),
    [historico, hoje, empresaAtiva]);

  const cadastros = useMemo(() => quantosCadastros(creditorHistory ?? [], CADASTRO_CREDOR), [creditorHistory]);

  if (!item) return null;

  const ehClicada = (p: ParcelaDoCredor) => !semTituloClicado && p.billId === item.billId && p.installmentId === item.installmentId;
  const variasEmpresas = extrato.empresas.length > 1;
  const ultimoPagamento = (p: ParcelaDoCredor) => [...p.pagamentos].reverse().find(b => b.conta && b.valor > 0) ?? p.pagamentos[p.pagamentos.length - 1];
  const pagasRecentes = [...extrato.pagas].sort((a, b) => (ultimoPagamento(b)?.data || b.vencimento).localeCompare(ultimoPagamento(a)?.data || a.vencimento));

  const aberto = effectiveOpenAmount(item, false);
  const encargos = calcEncargos(item);
  const cats = item.paymentsCategories || [];
  const obras = item.buildingsCosts || [];
  const baixasDoTitulo = [...(item.payments || [])].sort((a, b) => (b.paymentDate || "").localeCompare(a.paymentDate || ""));

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className={CLASSE_JANELA} {...foco}>
        <DialogHeader className="shrink-0 px-6 pt-5 pb-4 border-b border-slate-200 dark:border-slate-700">
          <div className="text-[11px] font-medium text-slate-600 dark:text-slate-400">Extrato do credor</div>
          <DialogTitle className="text-xl font-semibold text-slate-800 dark:text-slate-100">
            {item.creditorName || "(sem credor)"}
          </DialogTitle>
          <DialogDescription asChild>
            <div className={CLASSE_FAIXA}>
              {empresasDoCredor.length > 1 ? (
                <>
                  <button type="button" aria-pressed={empresaAtiva === null} onClick={() => setEmpresa(null)} className={chip(empresaAtiva === null)}>Todas as empresas</button>
                  {empresasDoCredor.map(e => (
                    <button
                      key={e}
                      type="button"
                      aria-pressed={empresaAtiva === e}
                      onClick={() => setEmpresa(empresaAtiva === e ? null : e)}
                      title={empresaAtiva === e ? "Clique para voltar a todas as empresas" : `Ver só ${e}`}
                      className={chip(empresaAtiva === e)}
                    >
                      {e}
                    </button>
                  ))}
                </>
              ) : (
                <span className={etiqueta}>{empresasDoCredor[0] || item.companyName}</span>
              )}
              <span className={etiqueta}>
                {extrato.qtdTitulos} {extrato.qtdTitulos === 1 ? "título" : "títulos"} · {extrato.qtdParcelas} {extrato.qtdParcelas === 1 ? "parcela" : "parcelas"}
              </span>
              {cadastros > 1 && (
                <span className="text-[11px] text-slate-600 dark:text-slate-400">Soma {cadastros} cadastros com este nome no Sienge</span>
              )}
            </div>
          </DialogDescription>
        </DialogHeader>

        <div className="min-h-0 overflow-y-auto px-6 py-5 space-y-5 bg-slate-50/60 dark:bg-slate-950/30">
          {/* Resumo do credor */}
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
            <Cartao rotulo="Total lançado" valor={formatCurrency(extrato.totalLancado)} apoio={`${extrato.qtdTitulos} ${extrato.qtdTitulos === 1 ? "título" : "títulos"} · valor original`} />
            <Cartao rotulo="Já pago" valor={formatCurrency(extrato.totalPago)} apoio={`${extrato.qtdPagas} de ${extrato.qtdParcelas} ${extrato.qtdParcelas === 1 ? "parcela quitada" : "parcelas quitadas"}`} tom="pago" />
            <Cartao rotulo="Em aberto" valor={formatCurrency(extrato.totalEmAberto)} apoio={`${extrato.emAberto.length} ${extrato.emAberto.length === 1 ? "parcela" : "parcelas"} a pagar`} tom="aberto" />
            <Cartao rotulo="Vencido" valor={formatCurrency(extrato.totalVencido)} apoio={extrato.totalVencido > 0 ? "parcelas já vencidas" : "nada em atraso"} tom={extrato.totalVencido > 0 ? "vencido" : "neutro"} />
            <Cartao rotulo="Próximo vencimento" valor={extrato.proxima ? formatCurrency(extrato.proxima.emAberto) : "—"} apoio={extrato.proxima ? `vence em ${formatDate(extrato.proxima.vencimento)}` : "sem parcela a vencer"} />
          </div>

          {/* Andamento */}
          <div className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-4 py-3">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">{extrato.pctQuitado.toFixed(1).replace(".", ",")}% do total lançado já quitado</span>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                {extrato.primeiroPagamento ? `1º pagamento em ${formatDate(extrato.primeiroPagamento)} · último em ${formatDate(extrato.ultimoPagamento || extrato.primeiroPagamento)}` : "nenhum pagamento registrado"}
              </span>
            </div>
            <div className="mt-2 h-2.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden" role="img" aria-label={`${extrato.pctQuitado.toFixed(0)}% do total lançado já quitado`}>
              <div className="h-full rounded-full bg-emerald-500" style={{ width: `${extrato.pctQuitado}%` }} />
            </div>
            <p className="mt-2 text-[11px] text-slate-500 dark:text-slate-400">
              Considera os títulos deste credor que o painel carrega (últimos 10 anos e a vencer). O valor pago pode diferir do original por juros, descontos e impostos retidos.
            </p>
          </div>

          {/* Em aberto × Pagas */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <section className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 overflow-hidden flex flex-col">
              <header className="flex items-center justify-between gap-2 px-4 py-2.5 border-b border-slate-200 dark:border-slate-700">
                <h3 className="flex items-center gap-1.5 text-sm font-bold text-slate-800 dark:text-slate-100"><Wallet className="h-4 w-4 text-sky-600" /> Parcelas em aberto</h3>
                <span className="text-xs font-semibold tabular-nums text-sky-700 dark:text-sky-300">{extrato.emAberto.length} {extrato.emAberto.length === 1 ? "parcela" : "parcelas"} · {formatCurrency(extrato.totalEmAberto)}</span>
              </header>
              {extrato.emAberto.length === 0 ? (
                <p className="px-4 py-8 text-center text-xs text-slate-500 dark:text-slate-400">Nenhuma parcela em aberto com este credor.</p>
              ) : (
                <div className="overflow-auto max-h-[42vh]">
                  <table className="w-full text-xs">
                    <thead className="sticky top-0 bg-slate-50 dark:bg-slate-800 z-10">
                      <tr className="border-b border-slate-200 dark:border-slate-700">
                        <th className={`${cabecalhoTabela} text-left`}>Vencimento</th>
                        <th className={`${cabecalhoTabela} text-left min-w-[130px]`}>Documento</th>
                        <th className={`${cabecalhoTabela} text-right`}>A pagar</th>
                        <th className={`${cabecalhoTabela} text-left`}>Situação</th>
                      </tr>
                    </thead>
                    <tbody>
                      {extrato.emAberto.map(p => (
                        <tr key={`${p.billId}-${p.installmentId}`} className={`border-b border-slate-100 dark:border-slate-800 last:border-b-0 ${ehClicada(p) ? "bg-amber-50 dark:bg-amber-950/20" : ""}`}>
                          <td className={`py-2 px-2.5 whitespace-nowrap text-slate-700 dark:text-slate-300 tabular-nums border-l-[3px] ${ehClicada(p) ? "border-l-amber-500 font-semibold" : "border-l-transparent"}`} title={ehClicada(p) ? "Título em que você clicou" : undefined}>
                            {formatDate(p.vencimento)}
                          </td>
                          <td className="py-2 px-2.5 w-full max-w-0"><Documento parcela={p} mostrarEmpresa={variasEmpresas} /></td>
                          <td className="py-2 px-2.5 text-right tabular-nums whitespace-nowrap">
                            <div className="font-semibold text-slate-800 dark:text-slate-100">{formatCurrency(p.emAberto)}</div>
                            {Math.abs(p.emAberto - p.valorOriginal) >= 0.01 && <div className="text-[10px] text-slate-500 dark:text-slate-400">original {formatCurrency(p.valorOriginal)}</div>}
                          </td>
                          <td className="py-2 px-2.5"><SeloSituacao parcela={p} /></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            <section className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 overflow-hidden flex flex-col">
              <header className="flex items-center justify-between gap-2 px-4 py-2.5 border-b border-slate-200 dark:border-slate-700">
                <h3 className="flex items-center gap-1.5 text-sm font-bold text-slate-800 dark:text-slate-100"><CheckCircle2 className="h-4 w-4 text-emerald-600" /> Parcelas pagas</h3>
                <span className="text-xs font-semibold tabular-nums text-emerald-700 dark:text-emerald-300">{extrato.qtdPagas} {extrato.qtdPagas === 1 ? "quitada" : "quitadas"} · {formatCurrency(extrato.pagas.reduce((s, p) => s + p.pago, 0))}</span>
              </header>
              {pagasRecentes.length === 0 ? (
                <p className="px-4 py-8 text-center text-xs text-slate-500 dark:text-slate-400">Nenhuma parcela quitada com este credor.</p>
              ) : (
                <div className="overflow-auto max-h-[42vh]">
                  <table className="w-full text-xs">
                    <thead className="sticky top-0 bg-slate-50 dark:bg-slate-800 z-10">
                      <tr className="border-b border-slate-200 dark:border-slate-700">
                        <th className={`${cabecalhoTabela} text-left`}>Pago em</th>
                        <th className={`${cabecalhoTabela} text-left min-w-[130px]`}>Documento</th>
                        <th className={`${cabecalhoTabela} text-left`}>Vencimento</th>
                        <th className={`${cabecalhoTabela} text-right`}>Valor pago</th>
                      </tr>
                    </thead>
                    <tbody>
                      {pagasRecentes.map(p => {
                        const ultimo = ultimoPagamento(p);
                        const baixas = p.pagamentos.filter(b => b.conta).length;
                        return (
                          <tr key={`${p.billId}-${p.installmentId}`} className={`border-b border-slate-100 dark:border-slate-800 last:border-b-0 ${ehClicada(p) ? "bg-amber-50 dark:bg-amber-950/20" : ""}`}>
                            <td className="py-2 px-2.5 whitespace-nowrap text-slate-700 dark:text-slate-300 tabular-nums">
                              {ultimo ? formatDate(ultimo.data) : "—"}
                              {baixas > 1 && <div className="text-[10px] text-slate-500 dark:text-slate-400">{baixas} baixas{p.pagamentos.some(b => b.conta && b.valor < 0) ? ", com estorno" : ""}</div>}
                            </td>
                            <td className="py-2 px-2.5 w-full max-w-0"><Documento parcela={p} mostrarEmpresa={variasEmpresas} /></td>
                            <td className="py-2 px-2.5 whitespace-nowrap text-slate-500 dark:text-slate-400 tabular-nums">{formatDate(p.vencimento)}</td>
                            <td className="py-2 px-2.5 text-right tabular-nums whitespace-nowrap">
                              <div className="font-semibold text-emerald-700 dark:text-emerald-300">{formatCurrency(p.pago)}</div>
                              {Math.abs(p.pago - p.valorOriginal) >= 0.01 && <div className="text-[10px] text-slate-500 dark:text-slate-400">original {formatCurrency(p.valorOriginal)}</div>}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </div>

          {extrato.semPagamento.length > 0 && (
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {extrato.semPagamento.length} {extrato.semPagamento.length === 1 ? "parcela foi baixada" : "parcelas foram baixadas"} sem saída de dinheiro
              ({Array.from(new Set(extrato.semPagamento.flatMap(p => p.pagamentos.map(b => b.operacao)))).join(", ") || "substituição"}),
              no total de {formatCurrency(extrato.semPagamento.reduce((s, p) => s + p.valorOriginal, 0))}. Não entram no total lançado nem no total já pago.
            </p>
          )}

          {/* Título clicado: detalhe recolhido */}
          {!semTituloClicado && <section className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900">
            <button
              type="button"
              onClick={() => setDetalheAberto(v => !v)}
              aria-expanded={detalheAberto}
              className="w-full flex items-center justify-between gap-3 px-4 py-2.5 text-left"
            >
              <span className="flex items-center gap-1.5 text-sm font-bold text-slate-800 dark:text-slate-100 min-w-0">
                <CircleDollarSign className="h-4 w-4 text-amber-600 flex-shrink-0" />
                <span className="truncate">
                  Título selecionado · {[item.documentIdentificationId?.trim(), item.documentNumber?.trim()].filter(Boolean).join(" ") || `nº ${item.billId}`} · vence em {formatDate(item.dueDate)}
                </span>
              </span>
              <span className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 flex-shrink-0">
                {detalheAberto ? "ocultar detalhes" : "ver datas, centro de custo e baixas"}
                <ChevronDown className={`h-4 w-4 transition-transform ${detalheAberto ? "rotate-180" : ""}`} />
              </span>
            </button>
            {detalheAberto && (
              <div className="px-4 pb-4 pt-1 border-t border-slate-200 dark:border-slate-700 grid grid-cols-1 lg:grid-cols-3 gap-x-8 gap-y-3">
                <div>
                  <h4 className={tituloSecao}>Datas e situação</h4>
                  <KV label="Vencimento" value={formatDate(item.dueDate)} />
                  {item.billDate && <KV label="Data da conta" value={formatDate(item.billDate)} />}
                  {item.issueDate && <KV label="Emissão" value={formatDate(item.issueDate)} />}
                  {item.registeredDate && <KV label="Registrado" value={`${formatDate(item.registeredDate)}${item.registeredBy ? ` · ${item.registeredBy}` : ""}`} />}
                  <KV label="Empresa" value={item.companyName} />
                  <KV label="Título no Sienge" value={`${item.billId}/${item.installmentId}`} />
                  {item.authorizationStatus && <KV label="Autorização" value={item.authorizationStatus === "S" ? "Autorizado" : item.authorizationStatus} />}
                  {item.forecastDocument === "S" && <KV label="Tipo" value="Previsão" />}
                </div>
                <div>
                  <h4 className={tituloSecao}>Valores</h4>
                  <KV label="Valor original" value={formatCurrency(item.originalAmount || 0)} />
                  <KV label="Saldo nominal" value={formatCurrency(item.balanceAmount || 0)} />
                  <KV label="Saldo corrigido" value={formatCurrency(item.correctedBalanceAmount || 0)} />
                  {(item.discountAmount || 0) > 0 && <KV label="Desconto" value={formatCurrency(item.discountAmount)} />}
                  {(item.taxAmount || 0) > 0 && <KV label="Imposto retido" value={formatCurrency(item.taxAmount)} />}
                  <KV label="Valor em aberto" value={<span className="font-bold">{formatCurrency(aberto)}</span>} />
                  {encargos > 0 && (
                    <>
                      <KV label="Encargos estimados (multa 2% + juros 1% a.m.)" value={formatCurrency(encargos)} />
                      <KV label="Total com encargos" value={<span className="font-bold text-red-700 dark:text-red-300">{formatCurrency(aberto + encargos)}</span>} />
                    </>
                  )}
                </div>
                <div>
                  <h4 className={tituloSecao}>Centro de custo e categoria</h4>
                  {cats.length === 0 ? (
                    <p className="text-xs text-slate-500 dark:text-slate-400 italic py-1">Sem rateio de centro de custo</p>
                  ) : cats.map((c, i) => (
                    <KV key={i} label={c.costCenterName || "-"} value={`${c.financialCategoryName} · ${(c.financialCategoryRate ?? 100).toFixed(0)}%`} />
                  ))}
                  {obras.length > 0 && (
                    <>
                      <h4 className={tituloSecao}>Empreendimentos e unidades</h4>
                      {obras.map((b, i) => (
                        <KV key={i} label={[b.buildingName, b.buildingUnitName].filter(Boolean).join(" · ") || "-"} value={`${b.costEstimationSheetName ? `${b.costEstimationSheetName} · ` : ""}${(b.rate ?? 100).toFixed(0)}%`} />
                      ))}
                    </>
                  )}
                </div>
                {baixasDoTitulo.length > 0 && (
                  <div className="lg:col-span-3">
                    <h4 className={tituloSecao}>Baixas deste título</h4>
                    <div className="overflow-x-auto">
                      <table className="w-full text-xs">
                        <thead>
                          <tr className="border-b border-slate-200 dark:border-slate-700">
                            <th className={`${cabecalhoTabela} text-left`}>Data</th>
                            <th className={`${cabecalhoTabela} text-left`}>Operação</th>
                            <th className={`${cabecalhoTabela} text-right`}>Bruto</th>
                            <th className={`${cabecalhoTabela} text-right`}>Juros</th>
                            <th className={`${cabecalhoTabela} text-right`}>Multa</th>
                            <th className={`${cabecalhoTabela} text-right`}>Desconto</th>
                            <th className={`${cabecalhoTabela} text-right`}>Imposto</th>
                            <th className={`${cabecalhoTabela} text-right`}>Líquido</th>
                          </tr>
                        </thead>
                        <tbody>
                          {baixasDoTitulo.map((p, i) => {
                            const estorno = (p.netAmount || 0) < 0;
                            return (
                              <tr key={i} className="border-b border-slate-100 dark:border-slate-800 last:border-b-0">
                                <td className="py-1.5 px-2.5 text-slate-700 dark:text-slate-300 tabular-nums">{formatDate(p.paymentDate)}</td>
                                <td className="py-1.5 px-2.5 text-slate-700 dark:text-slate-300">
                                  {estorno && <span className="text-red-600 dark:text-red-300 font-semibold mr-1">Estorno:</span>}
                                  {p.operationTypeName || "-"}
                                </td>
                                <td className="py-1.5 px-2.5 text-right tabular-nums text-slate-600 dark:text-slate-400">{formatCurrency(p.grossAmount || 0)}</td>
                                <td className="py-1.5 px-2.5 text-right tabular-nums text-slate-600 dark:text-slate-400">{(p.interestAmount || 0) > 0 ? formatCurrency(p.interestAmount) : "-"}</td>
                                <td className="py-1.5 px-2.5 text-right tabular-nums text-slate-600 dark:text-slate-400">{(p.fineAmount || 0) > 0 ? formatCurrency(p.fineAmount) : "-"}</td>
                                <td className="py-1.5 px-2.5 text-right tabular-nums text-slate-600 dark:text-slate-400">{(p.discountAmount || 0) > 0 ? formatCurrency(p.discountAmount) : "-"}</td>
                                <td className="py-1.5 px-2.5 text-right tabular-nums text-slate-600 dark:text-slate-400">{(p.taxAmount || 0) > 0 ? formatCurrency(p.taxAmount) : "-"}</td>
                                <td className={`py-1.5 px-2.5 text-right tabular-nums font-semibold ${estorno ? "text-red-600 dark:text-red-300" : "text-slate-800 dark:text-slate-200"}`}>{formatCurrency(p.netAmount || 0)}</td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
                {item.observation && item.observation.trim() && (
                  <div className="lg:col-span-3">
                    <h4 className={tituloSecao}>Observação</h4>
                    <p className="text-xs text-slate-700 dark:text-slate-300 whitespace-pre-wrap leading-relaxed">{item.observation}</p>
                  </div>
                )}
              </div>
            )}
          </section>}
        </div>

        <DialogFooter className="shrink-0 px-6 py-3 border-t border-slate-200 dark:border-slate-700">
          <Button variant="outline" onClick={onClose}>Fechar</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
