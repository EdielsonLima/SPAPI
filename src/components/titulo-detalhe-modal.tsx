"use client";

/**
 * Janela de detalhe do título.
 *
 * Substitui a linha expandida das tabelas de contas. A expansão abria uma
 * SEGUNDA tabela, com cabeçalho próprio, dentro da primeira: dois grids
 * empilhados cujas colunas não alinhavam, e era fácil confundir as parcelas do
 * título aberto com as linhas dos títulos vizinhos.
 *
 * Janela grande no centro, do mesmo tamanho do extrato do credor e do cliente
 * (pedido do Edielson, 16/12/2026; antes era um painel na lateral). Em tela
 * larga, a parcela clicada fica à esquerda e todas as parcelas do título à
 * direita; em tela estreita, uma embaixo da outra.
 *
 * As duas tabelas internas são ordenáveis em TODAS as colunas, pelo mesmo
 * useTableSort das demais telas.
 */

import { Loader2 } from "lucide-react";
import {
  CABECALHO_TABELA,
  CabecalhoJanela,
  Campo,
  CorpoJanela,
  JanelaDetalhe,
  Secao,
  ThOrdenavel as Th,
} from "@/components/painel-detalhe";
import { Badge } from "@/components/ui/badge";
import { useTableSort } from "@/components/ui/sortable-head";
import { formatCurrency, formatDate, effectiveOpenAmount } from "@/lib/dashboard-utils";
import { cn } from "@/lib/utils";
import type { SiengeIncome, SiengeOutcome } from "@/types/sienge";

type ContasItem = SiengeOutcome | SiengeIncome;

function nomeContraparte(item: ContasItem): string {
  return (
    ("creditorName" in item ? item.creditorName : (item as SiengeIncome).clientName) || "—"
  );
}

function diasAtraso(vencimento: string, hoje: Date): number {
  const d = new Date(`${(vencimento || "").slice(0, 10)}T12:00:00`);
  if (Number.isNaN(d.getTime())) return 0;
  return Math.round((hoje.getTime() - d.getTime()) / 86_400_000);
}

type CampoPagamento = "data" | "operacao" | "liquido" | "juros" | "multa" | "desconto";
type CampoParcela = "parcela" | "vencimento" | "emissao" | "valor" | "saldo" | "status";

/** Até quantos pagamentos a coluna da esquerda cabe inteira na janela. */
const PAGAMENTOS_COLUNA_CURTA = 6;
/** E até quantas letras de observação. */
const OBSERVACAO_CURTA = 300;

/** Conteudo da janela. Separado para os hooks nao ficarem sob condicional. */
function Conteudo({
  item,
  parcelas,
  observacao,
  carregandoObs,
  isIncome,
  onFechar,
}: {
  item: ContasItem;
  parcelas: ContasItem[];
  observacao?: string | null;
  carregandoObs?: boolean;
  isIncome: boolean;
  onFechar: () => void;
}) {
  const hoje = new Date();
  hoje.setHours(12, 0, 0, 0);

  const pagamentos = (item.payments || []).filter((p) => (p.netAmount || 0) !== 0);

  const { sorted: pagamentosOrdenados, sortProps: sortPag } = useTableSort<
    (typeof pagamentos)[number],
    CampoPagamento
  >(
    pagamentos,
    {
      data: (p) => p.paymentDate,
      operacao: (p) => p.operationTypeName,
      liquido: (p) => p.netAmount || 0,
      juros: (p) => p.interestAmount || 0,
      multa: (p) => p.fineAmount || 0,
      desconto: (p) => p.discountAmount || 0,
    },
    "data"
  );

  const { sorted: parcelasOrdenadas, sortProps: sortParc } = useTableSort<ContasItem, CampoParcela>(
    parcelas,
    {
      parcela: (p) => p.installmentId,
      vencimento: (p) => p.dueDate,
      emissao: (p) => p.issueDate,
      valor: (p) => p.originalAmount || 0,
      saldo: (p) => Math.max(0, effectiveOpenAmount(p, isIncome)),
      // ordena por saldo em aberto para "Aberto" e "Quitado" agruparem
      status: (p) => (effectiveOpenAmount(p, isIncome) > 0.005 ? 1 : 0),
    },
    "vencimento"
  );

  const totalPago = pagamentos.reduce((s, p) => s + (p.netAmount || 0), 0);
  const totalParcelas = parcelas.reduce((s, p) => s + (p.originalAmount || 0), 0);
  const totalAberto = parcelas.reduce((s, p) => s + Math.max(0, effectiveOpenAmount(p, isIncome)), 0);
  const atraso = diasAtraso(item.dueDate, hoje);
  const emAberto = effectiveOpenAmount(item, isIncome) > 0.005;

  return (
    <>
      <CabecalhoJanela
        rotulo={isIncome ? "Cliente" : "Credor"}
        titulo={nomeContraparte(item)}
        subtitulo={`Título ${item.billId} · ${item.companyName}`}
        onFechar={onFechar}
        badges={
          <>
            {item.documentIdentificationId?.trim() && (
              <Badge variant="outline" className="text-[10px]">
                {item.documentIdentificationId.trim()}
              </Badge>
            )}
            {emAberto && atraso > 0 && (
              <Badge variant="destructive" className="text-[10px] tabular-nums">
                {atraso} dias em atraso
              </Badge>
            )}
            {!emAberto && (
              <Badge className="text-[10px] bg-emerald-100 text-emerald-700 hover:bg-emerald-100">
                Quitado
              </Badge>
            )}
            <Badge variant="secondary" className="text-[10px] tabular-nums">
              {parcelas.length} {parcelas.length === 1 ? "parcela" : "parcelas"}
            </Badge>
          </>
        }
      />

      <CorpoJanela>
        <div className={cn("grid grid-cols-1 gap-x-8 gap-y-6", parcelas.length > 0 && "lg:grid-cols-2")}>
          {/* Com muitas parcelas à direita, os dados do título continuam à vista na
              rolagem. Só quando a coluna é curta: fixa e mais alta que a janela,
              ela esconderia os próprios pagamentos até o fim da rolagem. */}
          <div
            className={cn(
              "min-w-0 space-y-6",
              pagamentos.length <= PAGAMENTOS_COLUNA_CURTA && (observacao?.length ?? 0) <= OBSERVACAO_CURTA && "lg:sticky lg:top-0 lg:self-start"
            )}
          >
            <Secao titulo="Título">
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-4 gap-y-3">
                <Campo rotulo="Vencimento">{formatDate(item.dueDate)}</Campo>
                <Campo rotulo="Emissão">{formatDate(item.issueDate)}</Campo>
                <Campo rotulo="Valor original">{formatCurrency(item.originalAmount || 0)}</Campo>
                <Campo rotulo="Saldo em aberto">
                  {formatCurrency(Math.max(0, effectiveOpenAmount(item, isIncome)))}
                </Campo>
                <Campo rotulo="Desconto">{formatCurrency(item.discountAmount || 0)}</Campo>
                {!isIncome && <Campo rotulo="Imposto retido">{formatCurrency(item.taxAmount || 0)}</Campo>}
              </div>
            </Secao>

            {(carregandoObs || observacao) && (
              <Secao titulo="Observação">
                {carregandoObs ? (
                  <p className="flex items-center gap-2 text-sm text-slate-500 dark:text-slate-400">
                    <Loader2 className="h-4 w-4 animate-spin" /> Carregando...
                  </p>
                ) : (
                  <p className="text-sm text-slate-600 dark:text-slate-300">{observacao}</p>
                )}
              </Secao>
            )}

            {pagamentos.length > 0 && (
              <Secao
                titulo={isIncome ? "Recebimentos" : "Pagamentos"}
                extra={
                  <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums ml-auto">
                    Total {formatCurrency(totalPago)}
                  </span>
                }
              >
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className={CABECALHO_TABELA}>
                        <Th campo="data" {...sortPag}>Data</Th>
                        <Th campo="operacao" {...sortPag}>Operação</Th>
                        <Th campo="liquido" alinhamento="right" {...sortPag}>Líquido</Th>
                        <Th campo="juros" alinhamento="right" {...sortPag}>Juros</Th>
                        <Th campo="multa" alinhamento="right" {...sortPag}>Multa</Th>
                        <Th campo="desconto" alinhamento="right" {...sortPag}>Desconto</Th>
                      </tr>
                    </thead>
                    <tbody>
                      {pagamentosOrdenados.map((p, i) => (
                        <tr key={i} className="border-b border-slate-50 dark:border-slate-800/60">
                          <td className="py-1.5 pr-3 tabular-nums">{formatDate(p.paymentDate)}</td>
                          <td className="py-1.5 pr-3 text-slate-500 dark:text-slate-400">{p.operationTypeName || "—"}</td>
                          <td className="py-1.5 pl-2 text-right tabular-nums font-medium text-emerald-700 dark:text-emerald-400">
                            {formatCurrency(p.netAmount || 0)}
                          </td>
                          <td className="py-1.5 pl-2 text-right tabular-nums">{formatCurrency(p.interestAmount || 0)}</td>
                          <td className="py-1.5 pl-2 text-right tabular-nums">{formatCurrency(p.fineAmount || 0)}</td>
                          <td className="py-1.5 pl-2 text-right tabular-nums">{formatCurrency(p.discountAmount || 0)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </Secao>
            )}
          </div>

          {parcelas.length > 0 && (
            <div className="min-w-0">
              <Secao
                titulo="Parcelas do título"
                extra={
                  <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums ml-auto">
                    {formatCurrency(totalParcelas)} · em aberto {formatCurrency(totalAberto)}
                  </span>
                }
              >
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className={CABECALHO_TABELA}>
                        <Th campo="parcela" {...sortParc}>Parc.</Th>
                        <Th campo="vencimento" {...sortParc}>Vencimento</Th>
                        <Th campo="emissao" {...sortParc}>Emissão</Th>
                        <Th campo="valor" alinhamento="right" {...sortParc}>Valor</Th>
                        <Th campo="saldo" alinhamento="right" {...sortParc}>Saldo</Th>
                        <Th campo="status" alinhamento="center" {...sortParc}>Status</Th>
                      </tr>
                    </thead>
                    <tbody>
                      {parcelasOrdenadas.map((p) => {
                        const saldo = Math.max(0, effectiveOpenAmount(p, isIncome));
                        const aberta = saldo > 0.005;
                        const dias = diasAtraso(p.dueDate, hoje);
                        const atual = p.installmentId === item.installmentId;
                        return (
                          <tr
                            key={`${p.billId}-${p.installmentId}`}
                            className={
                              atual
                                ? "bg-slate-100 dark:bg-slate-800/60 font-semibold"
                                : "border-b border-slate-50 dark:border-slate-800/60"
                            }
                          >
                            <td className="py-1.5 pr-3 tabular-nums">{p.installmentId}</td>
                            <td className="py-1.5 pr-3 tabular-nums">
                              {formatDate(p.dueDate)}
                              {aberta && dias > 0 && (
                                <span className="ml-1.5 text-[10px] text-red-600 dark:text-red-300/80 tabular-nums">
                                  {dias}d
                                </span>
                              )}
                            </td>
                            <td className="py-1.5 pr-3 tabular-nums text-slate-500 dark:text-slate-400">{formatDate(p.issueDate)}</td>
                            <td className="py-1.5 pl-2 text-right tabular-nums">{formatCurrency(p.originalAmount || 0)}</td>
                            <td className="py-1.5 pl-2 text-right tabular-nums">{formatCurrency(saldo)}</td>
                            <td className="py-1.5 px-2 text-center">
                              <span
                                className={
                                  aberta
                                    ? "text-[10px] rounded-full px-2 py-0.5 bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-400"
                                    : "text-[10px] rounded-full px-2 py-0.5 bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400"
                                }
                              >
                                {aberta ? "Aberto" : "Quitado"}
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  A linha destacada é a parcela que você clicou na lista.
                </p>
              </Secao>
            </div>
          )}
        </div>
      </CorpoJanela>
    </>
  );
}

export function TituloDetalheModal({
  aberto,
  onFechar,
  item,
  parcelas,
  observacao,
  carregandoObs,
  isIncome,
}: {
  aberto: boolean;
  onFechar: () => void;
  item: ContasItem | null;
  /** Todas as parcelas do mesmo titulo (billId). */
  parcelas: ContasItem[];
  observacao?: string | null;
  carregandoObs?: boolean;
  isIncome: boolean;
}) {
  return (
    <JanelaDetalhe aberto={aberto} onFechar={onFechar}>
      {item && (
        <Conteudo
          item={item}
          parcelas={parcelas}
          observacao={observacao}
          carregandoObs={carregandoObs}
          isIncome={isIncome}
          onFechar={onFechar}
        />
      )}
    </JanelaDetalhe>
  );
}
