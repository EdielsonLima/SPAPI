"use client";

/**
 * Vocabulário da janela de detalhe.
 *
 * O padrão do sistema é: linha de tabela NÃO expande e detalhe NÃO abre na
 * lateral. Clicar abre uma janela grande no centro da tela, do mesmo tamanho
 * do extrato do credor e do cliente (`payment-detail-modal.tsx`). A linha
 * expandida abria uma segunda tabela dentro da primeira e era fácil confundir
 * o conteúdo aberto com as linhas vizinhas; o painel lateral apertava as
 * tabelas (pedido do Edielson, 16/12/2026).
 *
 * Estas peças ficam aqui para que toda janela nova saia igual: mesma largura,
 * mesmo cabeçalho sempre visível, mesma tipografia de rótulo, mesmas tabelas
 * internas ordenáveis em todas as colunas.
 *
 * Consumidores: `titulo-detalhe-modal.tsx` (detalhe de um título) e
 * `tabela-precos-view.tsx` (histórico de preços de uma unidade).
 */

import { useMemo, useRef } from "react";
import { ArrowDown, ArrowUp, ArrowUpDown, X } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { useTableSort, type SortProps } from "@/components/ui/sortable-head";
import { cn } from "@/lib/utils";
import type { SiengeIncome, SiengeOutcome } from "@/types/sienge";

export type ItemDetalhe = SiengeOutcome | SiengeIncome;

export interface ColunaDetalhe {
  label: string;
  align?: "left" | "center" | "right";
  render: (item: ItemDetalhe) => React.ReactNode;
  /**
   * Valor usado para ordenar a coluna. Sem ele a coluna nao ordena — nao da
   * para ordenar pelo texto renderizado, porque "R$ 9.000,00" viria depois de
   * "R$ 100.000,00" na comparacao alfabetica.
   */
  sortValue?: (item: ItemDetalhe) => string | number | null | undefined;
}

/** Tamanho único das janelas de detalhe. Só o corpo rola; cabeçalho e rodapé ficam à vista. */
export const CLASSE_JANELA = "flex w-[96vw] max-w-6xl max-h-[92vh] flex-col gap-0 overflow-hidden p-0";

/**
 * Faixa de etiquetas e botões do cabeçalho (empresas, contratos). Com muitos, ela
 * rola sozinha: o cabeçalho é fixo e, sem o teto, tomaria o lugar do extrato no celular.
 */
export const CLASSE_FAIXA = "-mx-1 mt-1 flex max-h-[20vh] flex-wrap items-center gap-2 overflow-y-auto p-1";

/**
 * Devolve o foco a quem abriu a janela (a linha ou o botão). O Radix só faz isso
 * sozinho quando a janela tem um DialogTrigger, e as daqui abrem por estado.
 * Uso: `<DialogContent {...useFocoDeVolta()}>`.
 */
export function useFocoDeVolta() {
  const origem = useRef<HTMLElement | null>(null);
  return {
    onOpenAutoFocus: () => {
      origem.current = document.activeElement as HTMLElement | null;
    },
    onCloseAutoFocus: (e: Event) => {
      e.preventDefault();
      origem.current?.focus({ preventScroll: true });
    },
  };
}

/**
 * Casca da janela: central, grande, com a rolagem só no corpo (`CorpoJanela`),
 * para o cabeçalho não sair da vista. Fecha no X, no Esc e clicando fora.
 */
export function JanelaDetalhe({
  aberto,
  onFechar,
  children,
}: {
  aberto: boolean;
  onFechar: () => void;
  children: React.ReactNode;
}) {
  const foco = useFocoDeVolta();
  // Quem usa a janela zera o registro ao fechar. Sem guardar o último conteúdo,
  // ela murcharia vazia durante a animação de saída.
  const conteudo = useRef<React.ReactNode>(null);
  if (aberto) conteudo.current = children;

  return (
    <Dialog open={aberto} onOpenChange={(v) => !v && onFechar()}>
      <DialogContent
        semFechar
        className={CLASSE_JANELA}
        {...foco}
      >
        {conteudo.current}
      </DialogContent>
    </Dialog>
  );
}

/** Corpo da janela: a única parte que rola. */
export function CorpoJanela({ children }: { children: React.ReactNode }) {
  return <div className="min-h-0 overflow-y-auto px-4 py-5 sm:px-6">{children}</div>;
}

/**
 * Cabeçalho da janela: diz de qual linha o conteúdo veio e não sai da vista
 * enquanto se rola o corpo.
 */
export function CabecalhoJanela({
  rotulo,
  titulo,
  subtitulo,
  badges,
  acoes,
  onFechar,
}: {
  rotulo: string;
  titulo: string;
  subtitulo?: React.ReactNode;
  badges?: React.ReactNode;
  /** Botoes de acao da janela (ex.: gerar o extrato em PDF). */
  acoes?: React.ReactNode;
  onFechar: () => void;
}) {
  return (
    <div className="shrink-0 border-b border-slate-200 dark:border-slate-800 px-4 py-4 sm:px-6">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <Rotulo>{rotulo}</Rotulo>
          {/* DialogTitle/DialogDescription no lugar de <h2>/<p> soltos: o Radix
              exige um titulo no dialogo para o leitor de tela anunciar de onde
              a janela veio (sem isso ele reclama no console). */}
          <DialogTitle className="mt-0.5 text-lg font-bold text-slate-900 dark:text-slate-50 font-marca leading-tight">
            {titulo}
          </DialogTitle>
          {subtitulo && (
            <DialogDescription className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {subtitulo}
            </DialogDescription>
          )}
        </div>
        <div className="flex shrink-0 items-center gap-2 -mt-1">
          {acoes}
          <Button variant="ghost" size="sm" className="-mr-3" onClick={onFechar} aria-label="Fechar" title="Fechar">
            <X className="h-4 w-4" />
          </Button>
        </div>
      </div>
      {badges && <div className="mt-3 flex flex-wrap items-center gap-1.5">{badges}</div>}
    </div>
  );
}

export function Rotulo({ children }: { children: React.ReactNode }) {
  return (
    <p className="text-[10px] uppercase tracking-widest text-slate-500 dark:text-slate-400 font-semibold">{children}</p>
  );
}

export function Campo({ rotulo, children }: { rotulo: string; children: React.ReactNode }) {
  return (
    <div>
      <Rotulo>{rotulo}</Rotulo>
      <p className="mt-0.5 text-sm text-slate-800 dark:text-slate-100 tabular-nums">{children}</p>
    </div>
  );
}

export function Secao({
  titulo,
  extra,
  children,
}: {
  titulo: string;
  extra?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="space-y-2">
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 dark:border-slate-700 pb-1.5">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 font-marca">
          {titulo}
        </h3>
        {extra}
      </div>
      {children}
    </section>
  );
}

export const CABECALHO_TABELA =
  "text-[10px] uppercase tracking-wider text-slate-500 dark:text-slate-400 border-b border-slate-100 dark:border-slate-800";

/**
 * Cabeçalho ordenável das tabelas internas da janela.
 *
 * Não usa o SortableHead de ui/, porque aquele renderiza um <TableHead> com o
 * estilo das tabelas grandes. Aqui as tabelas são <th> simples e menores. A
 * lógica de ordenação é a mesma (useTableSort).
 */
export function ThOrdenavel<C extends string>({
  campo,
  campoAtivo,
  dir,
  onSort,
  alinhamento = "left",
  children,
}: SortProps<C> & {
  campo: C;
  alinhamento?: "left" | "center" | "right";
  children: React.ReactNode;
}) {
  const ativo = campoAtivo === campo;
  return (
    <th
      className={cn(
        "py-1.5 font-semibold",
        alinhamento === "right" && "text-right pl-2",
        alinhamento === "center" && "text-center px-2",
        alinhamento === "left" && "text-left pr-3"
      )}
    >
      <button
        type="button"
        onClick={() => onSort(campo)}
        title="Ordenar por esta coluna"
        className={cn(
          "inline-flex items-center gap-1 transition-colors hover:text-slate-700 dark:hover:text-slate-200",
          alinhamento === "right" && "flex-row-reverse",
          ativo && "text-slate-700 dark:text-slate-200"
        )}
      >
        {children}
        {!ativo ? (
          <ArrowUpDown className="h-3 w-3 opacity-40" />
        ) : dir === "asc" ? (
          <ArrowUp className="h-3 w-3" />
        ) : (
          <ArrowDown className="h-3 w-3" />
        )}
      </button>
    </th>
  );
}

const CLASSE_CELULA = {
  left: "py-1.5 pr-3 text-left",
  center: "py-1.5 px-2 text-center",
  right: "py-1.5 pl-2 text-right tabular-nums",
} as const;

const alinhamentoDe = (a?: string): "left" | "center" | "right" =>
  a === "right" ? "right" : a === "center" ? "center" : "left";

/**
 * Tabela interna da janela: a mesma lista de colunas rende o mesmo grid em toda
 * janela que passar por aqui.
 */
export function TabelaDetalhe({
  itens,
  colunas,
  ordemPadrao,
  destacar,
  rodape,
}: {
  itens: ItemDetalhe[];
  colunas: ColunaDetalhe[];
  /** Ordem inicial, antes de o usuario clicar em alguma coluna. */
  ordemPadrao?: (a: ItemDetalhe, b: ItemDetalhe) => number;
  /** Linha em destaque (a parcela de onde a janela foi aberta). */
  destacar?: (item: ItemDetalhe) => boolean;
  rodape?: React.ReactNode;
}) {
  const base = useMemo(
    () => (ordemPadrao ? [...itens].sort(ordemPadrao) : itens),
    [itens, ordemPadrao]
  );

  // Chaves de ordenacao derivadas das colunas: "c0", "c1"… Coluna sem
  // `sortValue` entra com uma chave neutra e o cabecalho dela nao vira botao.
  const chaves = useMemo(() => {
    const map: Record<string, (i: ItemDetalhe) => string | number | null | undefined> = {};
    colunas.forEach((c, i) => {
      map[`c${i}`] = c.sortValue ?? (() => null);
    });
    return map;
  }, [colunas]);

  const { sorted, sortProps } = useTableSort<ItemDetalhe, string>(base, chaves);

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-xs font-marca">
        <thead>
          <tr className={CABECALHO_TABELA}>
            {colunas.map((c, i) => {
              const al = alinhamentoDe(c.align);
              if (!c.sortValue) {
                return (
                  <th
                    key={i}
                    className={cn(
                      "py-1.5 font-semibold",
                      al === "right" && "text-right pl-2",
                      al === "center" && "text-center px-2",
                      al === "left" && "text-left pr-3"
                    )}
                  >
                    {c.label}
                  </th>
                );
              }
              return (
                <ThOrdenavel key={i} campo={`c${i}`} alinhamento={al} {...sortProps}>
                  {c.label}
                </ThOrdenavel>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {sorted.map((item, idx) => (
            <tr
              key={`${item.billId}-${item.installmentId}-${idx}`}
              className={
                destacar?.(item)
                  ? "bg-slate-100 dark:bg-slate-800/60 font-semibold"
                  : "border-b border-slate-50 dark:border-slate-800/60"
              }
            >
              {colunas.map((c, i) => (
                <td key={i} className={CLASSE_CELULA[alinhamentoDe(c.align)]}>
                  {c.render(item)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {rodape}
    </div>
  );
}
