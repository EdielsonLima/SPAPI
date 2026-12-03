import { getDreExcelData } from "@/lib/db";
import { calcularDreApi } from "@/lib/dre-api-calculo";
import { compararLinhas, type ResultadoComparacao } from "@/lib/dre-comparacao";

export const EMPRESA_HOLDING = "SILVA ADMINISTRADORA HOLDING LTDA";

/**
 * Busca os dois DRE do mesmo ano e escopo e compara (regras em dre-comparacao.ts).
 * Escopo "sp" = todas menos a Holding (como o painel no modo Silva Packer);
 * "holding" = só a Holding, com os mapeamentos do modo Holding.
 */
export async function compararDre(args: { ano: string; escopo: "sp" | "holding"; meses?: string[]; tolerancia?: number }): Promise<ResultadoComparacao & { ano: string; escopo: string }> {
  const { ano, escopo } = args;
  const holding = escopo === "holding";
  const [relatorio, api] = await Promise.all([
    holding ? getDreExcelData(ano, [EMPRESA_HOLDING]) : getDreExcelData(ano, undefined, undefined, [EMPRESA_HOLDING]),
    holding
      ? calcularDreApi({ year: ano, companiesFilter: new Set([EMPRESA_HOLDING]) })
      : calcularDreApi({ year: ano, excludeCompanies: new Set([EMPRESA_HOLDING]) }),
  ]);
  const r = compararLinhas(
    relatorio,
    api,
    { tolerancia: args.tolerancia, meses: args.meses },
  );
  return { ano, escopo, ...r };
}
