"use client";

// Extrato do cliente (16/12/2026): ao clicar num cliente no Calendário de
// Recebimentos, o modal mostra o contrato inteiro — quanto era, quanto já foi
// pago, o que falta, parcelas pagas de um lado e em aberto do outro. Os dados da
// parcela clicada (datas, centro de custo, baixas) ficam no fim, recolhidos.
// As contas estão em src/lib/extrato-cliente.ts.
import { useEffect, useMemo, useState } from "react";
import { CheckCircle2, ChevronDown, CircleDollarSign, Wallet } from "lucide-react";
import { CADASTRO_CLIENTE, quantosCadastros } from "@/lib/extrato-historico";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { CLASSE_FAIXA, CLASSE_JANELA, useFocoDeVolta } from "@/components/painel-detalhe";
import { Button } from "@/components/ui/button";
import { formatCurrency, formatDate } from "@/lib/dashboard-utils";
import { contratosDoCliente, extratoDoContrato, type ParcelaDoExtrato, type ParcelaDoSienge } from "@/lib/extrato-cliente";
import { useCompanyMode } from "@/lib/company-context";
import { SiengeIncome } from "@/types/sienge";

// Cor da tag por tipo de parcela (paymentTerm.id do Sienge).
function termBadgeClass(termId: string): string {
  switch (termId) {
    case "CH": // Entrega das chaves — destaque
      return "border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300";
    case "PA": // Parcela Anual
    case "PS": // Parcelas Semestrais
    case "PQ": // Parcelas Quadrimestrais
      return "border-violet-300 bg-violet-50 text-violet-700 dark:border-violet-700 dark:bg-violet-950/40 dark:text-violet-300";
    case "EN": // Entrada
    case "AT": // Ato
    case "PI": // Parcelas Iniciais
      return "border-amber-300 bg-amber-50 text-amber-700 dark:border-amber-700 dark:bg-amber-950/40 dark:text-amber-300";
    case "PE": // Permuta
      return "border-rose-300 bg-rose-50 text-rose-700 dark:border-rose-700 dark:bg-rose-950/40 dark:text-rose-300";
    case "FI": // Financiamento
      return "border-cyan-300 bg-cyan-50 text-cyan-700 dark:border-cyan-700 dark:bg-cyan-950/40 dark:text-cyan-300";
    case "PM": // Parcelas Mensais
    case "PD": // Parcelas 10 meses
      return "border-blue-300 bg-blue-50 text-blue-700 dark:border-blue-700 dark:bg-blue-950/40 dark:text-blue-300";
    default:
      return "border-slate-300 bg-slate-50 text-slate-600 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-300";
  }
}

interface Props {
  item: SiengeIncome | null;
  open: boolean;
  onClose: () => void;
  // Todos os títulos do mesmo cliente (abertos + pagos). Sem isso o extrato sai
  // só com a parcela clicada.
  clientHistory?: SiengeIncome[];
  // Aberto pela lista de clientes (Contas a Receber / Recebidas): não há parcela
  // clicada, então some o destaque e o bloco "Parcela selecionada".
  semParcelaClicada?: boolean;
}

const hojeIso = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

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

function SeloSituacao({ parcela }: { parcela: ParcelaDoExtrato }) {
  if (parcela.situacao === "vencida") {
    return <span className="inline-flex rounded-full bg-red-50 text-red-700 border border-red-200 px-2 py-0.5 text-[10px] font-semibold whitespace-nowrap dark:bg-red-950/40 dark:text-red-300 dark:border-red-800">Vencida há {parcela.dias} {parcela.dias === 1 ? "dia" : "dias"}</span>;
  }
  if (parcela.situacao === "parcial" && parcela.vencida) {
    return <span className="inline-flex rounded-full bg-red-50 text-red-700 border border-red-200 px-2 py-0.5 text-[10px] font-semibold whitespace-nowrap dark:bg-red-950/40 dark:text-red-300 dark:border-red-800" title="Paga em parte">Resto vencido há {parcela.dias} {parcela.dias === 1 ? "dia" : "dias"}</span>;
  }
  if (parcela.situacao === "parcial") {
    return <span className="inline-flex rounded-full bg-amber-50 text-amber-700 border border-amber-200 px-2 py-0.5 text-[10px] font-semibold whitespace-nowrap dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800">Paga em parte</span>;
  }
  const falta = -parcela.dias;
  const texto = falta === 0 ? "Vence hoje" : falta === 1 ? "Vence amanhã" : falta <= 60 ? `Vence em ${falta} dias` : "A vencer";
  return <span className="inline-flex rounded-full bg-slate-50 text-slate-600 border border-slate-200 px-2 py-0.5 text-[10px] font-medium whitespace-nowrap dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700">{texto}</span>;
}

const TagParcela = ({ parcela }: { parcela: ParcelaDoExtrato }) => (
  <span className={`inline-block rounded-full border px-2 py-0.5 text-[10px] font-medium whitespace-nowrap ${termBadgeClass(parcela.tipoId)}`}>{parcela.rotulo}</span>
);

const cabecalhoTabela = "text-[10px] uppercase tracking-wider font-semibold text-slate-500 dark:text-slate-400 py-2 px-2.5";
const KV = ({ label, value }: { label: string; value: React.ReactNode }) => (
  <div className="flex items-center justify-between gap-3 py-1">
    <span className="text-xs text-slate-500 dark:text-slate-400">{label}</span>
    <span className="text-xs font-medium text-slate-800 dark:text-slate-200 tabular-nums text-right">{value}</span>
  </div>
);

export function ReceiptDetailModal({ item, open, onClose, clientHistory, semParcelaClicada = false }: Props) {
  const { isHolding } = useCompanyMode();
  const [contrato, setContrato] = useState<number | null>(null);
  const foco = useFocoDeVolta();
  const [detalheAberto, setDetalheAberto] = useState(false);
  // Outro cliente/parcela clicado: volta ao contrato da parcela e recolhe o detalhe.
  useEffect(() => { setContrato(null); setDetalheAberto(false); }, [item?.billId, item?.installmentId]);

  const hoje = useMemo(() => hojeIso(), []);
  const historico = useMemo<ParcelaDoSienge[]>(() => {
    const base = clientHistory && clientHistory.length > 0 ? clientHistory : item ? [item] : [];
    return base as unknown as ParcelaDoSienge[];
  }, [clientHistory, item]);
  const contratos = useMemo(() => contratosDoCliente(historico), [historico]);
  const billAtual = contrato != null && contratos.includes(contrato) ? contrato : item?.billId ?? contratos[0] ?? 0;
  const extrato = useMemo(() => extratoDoContrato(historico, billAtual, hoje, isHolding), [historico, billAtual, hoje, isHolding]);

  const cadastros = useMemo(() => quantosCadastros(clientHistory ?? [], CADASTRO_CLIENTE), [clientHistory]);

  if (!item) return null;

  const ehParcelaClicada = (p: ParcelaDoExtrato) => !semParcelaClicada && p.billId === item.billId && p.installmentId === item.installmentId;
  // Empresas em que o cliente tem contrato: clicar numa leva ao contrato dela.
  const empresaDoContrato = (bill: number) => (historico.find(p => p.billId === bill)?.companyName || "").trim();
  const empresasDoCliente = Array.from(new Set(contratos.map(empresaDoContrato).filter(Boolean))).sort();
  const empresaAtual = extrato.empresa || item.companyName;
  const contratosDaEmpresa = contratos.filter(bill => empresaDoContrato(bill) === empresaAtual);
  const pagasRecentes = [...extrato.pagas].sort((a, b) => {
    const da = a.pagamentos[a.pagamentos.length - 1]?.data || a.vencimento;
    const db = b.pagamentos[b.pagamentos.length - 1]?.data || b.vencimento;
    return db.localeCompare(da);
  });
  const cats = item.paymentsCategories || [];
  const baixasDaParcela = [...(item.payments || [])].sort((a, b) => (b.paymentDate || "").localeCompare(a.paymentDate || ""));
  const unidadeDoContrato = (bill: number) => (historico.find(p => p.billId === bill)?.documentNumber || "").trim();
  // Dois contratos da mesma unidade: o número do título separa um do outro.
  const rotuloDoContrato = (bill: number) => {
    const unidade = unidadeDoContrato(bill);
    if (!unidade) return `nº ${bill}`;
    const repetida = contratosDaEmpresa.some(outro => outro !== bill && unidadeDoContrato(outro).toLowerCase() === unidade.toLowerCase());
    return repetida ? `Un. ${unidade} · nº ${bill}` : `Un. ${unidade}`;
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className={CLASSE_JANELA} {...foco}>
        <DialogHeader className="shrink-0 px-6 pt-5 pb-4 border-b border-slate-200 dark:border-slate-700">
          <div className="text-[11px] font-medium text-slate-600 dark:text-slate-400">Extrato do cliente</div>
          <DialogTitle className="text-xl font-semibold text-slate-800 dark:text-slate-100">
            {item.clientName || "(sem cliente)"}
          </DialogTitle>
          <DialogDescription asChild>
            <div className={CLASSE_FAIXA}>
              {empresasDoCliente.length > 1 ? empresasDoCliente.map(e => (
                <button
                  key={e}
                  type="button"
                  aria-pressed={e === empresaAtual}
                  onClick={() => { const primeiro = contratos.find(bill => empresaDoContrato(bill) === e); if (primeiro != null) setContrato(primeiro); }}
                  title={e === empresaAtual ? e : `Ver o contrato em ${e}`}
                  className={chip(e === empresaAtual)}
                >
                  {e}
                </button>
              )) : (
                <span className={etiqueta}>{empresaAtual}</span>
              )}
              {extrato.unidade && (
                <span className={etiqueta}>Unidade {extrato.unidade}</span>
              )}
              <span className={etiqueta}>Contrato nº {extrato.billId}</span>
              {extrato.indexador && (
                <span className={etiqueta}>Corrigido por {extrato.indexador}</span>
              )}
              {cadastros > 1 && (
                <span className="text-[11px] text-slate-600 dark:text-slate-400">Soma {cadastros} cadastros com este nome no Sienge</span>
              )}
              {contratosDaEmpresa.length > 1 && (
                <span className="flex flex-wrap items-center gap-1 ml-auto">
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 mr-1">{contratosDaEmpresa.length} contratos:</span>
                  {contratosDaEmpresa.map(bill => (
                    <button
                      key={bill}
                      type="button"
                      onClick={() => setContrato(bill)}
                      className={chip(bill === billAtual)}
                    >
                      {rotuloDoContrato(bill)}
                    </button>
                  ))}
                </span>
              )}
            </div>
          </DialogDescription>
        </DialogHeader>

        <div className="min-h-0 overflow-y-auto px-6 py-5 space-y-5 bg-slate-50/60 dark:bg-slate-950/30">
          {/* Resumo do contrato */}
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
            <Cartao rotulo="Valor do contrato" valor={formatCurrency(extrato.valorContrato)} apoio={`${extrato.qtdParcelas} ${extrato.qtdParcelas === 1 ? "parcela" : "parcelas"} · valor original`} />
            <Cartao rotulo="Já pago" valor={formatCurrency(extrato.totalPago)} apoio={`${extrato.qtdPagas} de ${extrato.qtdParcelas} ${extrato.qtdParcelas === 1 ? "parcela quitada" : "parcelas quitadas"}`} tom="pago" />
            <Cartao rotulo="Em aberto" valor={formatCurrency(extrato.totalEmAberto)} apoio={`${extrato.emAberto.length} ${extrato.emAberto.length === 1 ? "parcela" : "parcelas"} · ${extrato.indexador ? "saldo corrigido" : "a receber"}`} tom="aberto" />
            <Cartao rotulo="Vencido" valor={formatCurrency(extrato.totalVencido)} apoio={extrato.totalVencido > 0 ? "parcelas já vencidas" : "nada em atraso"} tom={extrato.totalVencido > 0 ? "vencido" : "neutro"} />
            <Cartao rotulo="Próxima parcela" valor={extrato.proxima ? formatCurrency(extrato.proxima.emAberto) : "—"} apoio={extrato.proxima ? `vence em ${formatDate(extrato.proxima.vencimento)}` : "sem parcela a vencer"} />
          </div>

          {/* Andamento */}
          <div className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-4 py-3">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">{extrato.pctQuitado.toFixed(1).replace(".", ",")}% do contrato quitado</span>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                {extrato.primeiroPagamento ? `1º pagamento em ${formatDate(extrato.primeiroPagamento)} · último em ${formatDate(extrato.ultimoPagamento || extrato.primeiroPagamento)}` : "nenhum pagamento registrado"}
              </span>
            </div>
            <div className="mt-2 h-2.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden" role="img" aria-label={`${extrato.pctQuitado.toFixed(0)}% do contrato quitado`}>
              <div className="h-full rounded-full bg-emerald-500" style={{ width: `${extrato.pctQuitado}%` }} />
            </div>
            <p className="mt-2 text-[11px] text-slate-500 dark:text-slate-400">
              O percentual compara o valor original das parcelas quitadas com o valor original do contrato.
              {extrato.indexador ? ` "Já pago" e "Em aberto" trazem a correção pelo ${extrato.indexador}, por isso somados passam do valor do contrato.` : ""}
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
                <p className="px-4 py-8 text-center text-xs text-slate-500 dark:text-slate-400">Nenhuma parcela em aberto neste contrato.</p>
              ) : (
                <div className="overflow-auto max-h-[42vh]">
                  <table className="w-full text-xs">
                    <thead className="sticky top-0 bg-slate-50 dark:bg-slate-800 z-10">
                      <tr className="border-b border-slate-200 dark:border-slate-700">
                        <th className={`${cabecalhoTabela} text-left`}>Vencimento</th>
                        <th className={`${cabecalhoTabela} text-left`}>Parcela</th>
                        <th className={`${cabecalhoTabela} text-right`}>A pagar hoje</th>
                        <th className={`${cabecalhoTabela} text-left`}>Situação</th>
                      </tr>
                    </thead>
                    <tbody>
                      {extrato.emAberto.map(p => (
                        <tr key={`${p.billId}-${p.installmentId}`} className={`border-b border-slate-100 dark:border-slate-800 last:border-b-0 ${ehParcelaClicada(p) ? "bg-amber-50 dark:bg-amber-950/20" : ""}`}>
                          <td className={`py-2 px-2.5 whitespace-nowrap text-slate-700 dark:text-slate-300 tabular-nums border-l-[3px] ${ehParcelaClicada(p) ? "border-l-amber-500 font-semibold" : "border-l-transparent"}`} title={ehParcelaClicada(p) ? "Parcela em que você clicou" : undefined}>
                            {formatDate(p.vencimento)}
                          </td>
                          <td className="py-2 px-2.5"><TagParcela parcela={p} /></td>
                          <td className="py-2 px-2.5 text-right tabular-nums whitespace-nowrap">
                            <div className="font-semibold text-slate-800 dark:text-slate-100">{formatCurrency(p.emAberto)}</div>
                            <div className="text-[10px] text-slate-500 dark:text-slate-400">original {formatCurrency(p.valorOriginal)}</div>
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
                <p className="px-4 py-8 text-center text-xs text-slate-500 dark:text-slate-400">Nenhuma parcela quitada neste contrato.</p>
              ) : (
                <div className="overflow-auto max-h-[42vh]">
                  <table className="w-full text-xs">
                    <thead className="sticky top-0 bg-slate-50 dark:bg-slate-800 z-10">
                      <tr className="border-b border-slate-200 dark:border-slate-700">
                        <th className={`${cabecalhoTabela} text-left`}>Pago em</th>
                        <th className={`${cabecalhoTabela} text-left`}>Parcela</th>
                        <th className={`${cabecalhoTabela} text-left`}>Vencimento</th>
                        <th className={`${cabecalhoTabela} text-right`}>Valor pago</th>
                      </tr>
                    </thead>
                    <tbody>
                      {pagasRecentes.map(p => {
                        const ultimo = [...p.pagamentos].reverse().find(b => b.conta && b.valor > 0) ?? p.pagamentos[p.pagamentos.length - 1];
                        const semBanco = p.semBanco >= 0.01;
                        return (
                          <tr key={`${p.billId}-${p.installmentId}`} className="border-b border-slate-100 dark:border-slate-800 last:border-b-0">
                            <td className="py-2 px-2.5 whitespace-nowrap text-slate-700 dark:text-slate-300 tabular-nums">
                              {ultimo ? formatDate(ultimo.data) : "—"}
                              {p.pagamentos.filter(b => b.conta).length > 1 && <div className="text-[10px] text-slate-500 dark:text-slate-400">{p.pagamentos.filter(b => b.conta).length} baixas{p.pagamentos.some(b => b.conta && b.valor < 0) ? ", com estorno" : ""}</div>}
                            </td>
                            <td className="py-2 px-2.5"><TagParcela parcela={p} /></td>
                            <td className="py-2 px-2.5 whitespace-nowrap text-slate-500 dark:text-slate-400 tabular-nums">{formatDate(p.vencimento)}</td>
                            <td className="py-2 px-2.5 text-right tabular-nums whitespace-nowrap">
                              <div className="font-semibold text-emerald-700 dark:text-emerald-300">{formatCurrency(p.pago)}</div>
                              {semBanco && <div className="text-[10px] text-amber-700 dark:text-amber-300">{formatCurrency(p.semBanco)} sem movimento no banco</div>}
                              <div className="text-[10px] text-slate-500 dark:text-slate-400">original {formatCurrency(p.valorOriginal)}</div>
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

          {extrato.totalSemBanco >= 0.01 && (
            <p className="text-[11px] text-slate-600 dark:text-slate-400">
              {formatCurrency(extrato.totalSemBanco)} foram baixados no Sienge sem movimento no banco. A parcela conta como quitada, mas
              o valor fica fora do total já pago, como em Contas Recebidas.
            </p>
          )}

          {extrato.permutasEmAberto.length > 0 && (
            <div className="text-[11px] text-slate-600 dark:text-slate-400">
              {extrato.permutasEmAberto.length} {extrato.permutasEmAberto.length === 1 ? "parcela de permuta está aberta" : "parcelas de permuta estão abertas"} no Sienge,
              no total de {formatCurrency(extrato.permutasEmAberto.reduce((s, p) => s + p.emAberto, 0))}. Como nas abas A Receber e Inadimplência
              do Painel Executivo, não entram no valor do contrato, no em aberto nem no vencido:
              <ul className="mt-1 max-h-32 overflow-auto tabular-nums">
                {extrato.permutasEmAberto.map(p => (
                  <li key={p.installmentId} className={ehParcelaClicada(p) ? "font-semibold text-slate-800 dark:text-slate-100" : ""}>
                    {p.rotulo} · vencimento {formatDate(p.vencimento)} · {formatCurrency(p.emAberto)}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {extrato.substituidas.length > 0 && (
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {extrato.substituidas.length} {extrato.substituidas.length === 1 ? "parcela foi baixada" : "parcelas foram baixadas"} sem entrada de dinheiro
              ({Array.from(new Set(extrato.substituidas.flatMap(p => p.soDesconto ? ["desconto total"] : p.pagamentos.map(b => b.operacao)))).join(", ") || "substituição"}),
              no total de {formatCurrency(extrato.substituidas.reduce((s, p) => s + p.valorOriginal, 0))}. Não entram no valor do contrato nem no total já pago.
            </p>
          )}

          {/* Parcela clicada: detalhe recolhido */}
          {!semParcelaClicada && <section className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900">
            <button
              type="button"
              onClick={() => setDetalheAberto(v => !v)}
              aria-expanded={detalheAberto}
              className="w-full flex items-center justify-between gap-3 px-4 py-2.5 text-left"
            >
              <span className="flex items-center gap-1.5 text-sm font-bold text-slate-800 dark:text-slate-100">
                <CircleDollarSign className="h-4 w-4 text-amber-600" />
                Parcela selecionada · vence em {formatDate(item.dueDate)}
              </span>
              <span className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                {detalheAberto ? "ocultar detalhes" : "ver datas, centro de custo e baixas"}
                <ChevronDown className={`h-4 w-4 transition-transform ${detalheAberto ? "rotate-180" : ""}`} />
              </span>
            </button>
            {detalheAberto && (
              <div className="px-4 pb-4 pt-1 border-t border-slate-200 dark:border-slate-700 grid grid-cols-1 lg:grid-cols-3 gap-x-8 gap-y-3">
                <div>
                  <h4 className="text-[10px] font-bold uppercase tracking-widest text-slate-500 dark:text-slate-400 mt-2 mb-1">Datas</h4>
                  <KV label="Vencimento" value={formatDate(item.dueDate)} />
                  {item.billDate && <KV label="Data da conta" value={formatDate(item.billDate)} />}
                  {item.issueDate && <KV label="Emissão" value={formatDate(item.issueDate)} />}
                  <KV label="Título no Sienge" value={`${item.billId}/${item.installmentId}`} />
                </div>
                <div>
                  <h4 className="text-[10px] font-bold uppercase tracking-widest text-slate-500 dark:text-slate-400 mt-2 mb-1">Valores</h4>
                  <KV label="Valor original" value={formatCurrency(item.originalAmount || 0)} />
                  <KV label="Saldo nominal" value={formatCurrency(item.balanceAmount || 0)} />
                  <KV label="Saldo corrigido" value={formatCurrency(item.correctedBalanceAmount || 0)} />
                  {(item.discountAmount || 0) > 0 && <KV label="Desconto" value={formatCurrency(item.discountAmount)} />}
                </div>
                <div>
                  <h4 className="text-[10px] font-bold uppercase tracking-widest text-slate-500 dark:text-slate-400 mt-2 mb-1">Centro de custo e categoria</h4>
                  {cats.length === 0 ? (
                    <p className="text-xs text-slate-500 dark:text-slate-400 italic py-1">Sem rateio de centro de custo</p>
                  ) : cats.map((c, i) => (
                    <KV key={i} label={c.costCenterName || "-"} value={`${c.financialCategoryName} · ${(c.financialCategoryRate ?? 100).toFixed(0)}%`} />
                  ))}
                </div>
                {baixasDaParcela.length > 0 && (
                  <div className="lg:col-span-3">
                    <h4 className="text-[10px] font-bold uppercase tracking-widest text-slate-500 dark:text-slate-400 mt-1 mb-1">Baixas desta parcela</h4>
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
                            <th className={`${cabecalhoTabela} text-right`}>Líquido</th>
                          </tr>
                        </thead>
                        <tbody>
                          {baixasDaParcela.map((p, i) => (
                            <tr key={i} className="border-b border-slate-100 dark:border-slate-800 last:border-b-0">
                              <td className="py-1.5 px-2.5 text-slate-700 dark:text-slate-300 tabular-nums">{formatDate(p.paymentDate)}</td>
                              <td className="py-1.5 px-2.5 text-slate-700 dark:text-slate-300">{p.operationTypeName || "-"}</td>
                              <td className="py-1.5 px-2.5 text-right tabular-nums text-slate-600 dark:text-slate-400">{formatCurrency(p.grossAmount || 0)}</td>
                              <td className="py-1.5 px-2.5 text-right tabular-nums text-slate-600 dark:text-slate-400">{(p.interestAmount || 0) > 0 ? formatCurrency(p.interestAmount) : "-"}</td>
                              <td className="py-1.5 px-2.5 text-right tabular-nums text-slate-600 dark:text-slate-400">{(p.fineAmount || 0) > 0 ? formatCurrency(p.fineAmount) : "-"}</td>
                              <td className="py-1.5 px-2.5 text-right tabular-nums text-slate-600 dark:text-slate-400">{(p.discountAmount || 0) > 0 ? formatCurrency(p.discountAmount) : "-"}</td>
                              <td className="py-1.5 px-2.5 text-right tabular-nums font-semibold text-slate-800 dark:text-slate-200">{formatCurrency(p.netAmount || 0)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
                {item.observation && item.observation.trim() && (
                  <div className="lg:col-span-3">
                    <h4 className="text-[10px] font-bold uppercase tracking-widest text-slate-500 dark:text-slate-400 mt-1 mb-1">Observação</h4>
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
