/**
 * Trava da comparação DRE relatório × API (src/lib/dre-comparacao.ts).
 *   npx tsx src/__tests__/dre-comparacao.test.ts
 */
import assert from "node:assert/strict";
import { compararLinhas, chaveEmpresa, type LinhaRelatorio, type LinhaApi } from "../lib/dre-comparacao";

const rel = (companyName: string, financialPlanId: string, month: string, amount: number, dreCategory = "receita_operacional"): LinhaRelatorio =>
  ({ companyName, financialPlanId, financialPlanName: `Conta ${financialPlanId}`, dreCategory, month, amount });
const api = (companyName: string, financialPlanId: string, month: string, caixa: number, dreCategory = "receita_operacional"): LinhaApi =>
  ({ companyName, financialPlanId, name: `Conta ${financialPlanId}`, dreCategory, month, caixa });

// 1. Nome de empresa casa sem acento, caixa e espaço duplo.
assert.equal(chaveEmpresa("Edifício  135 jardins"), "EDIFICIO 135 JARDINS");

// 2. Tolerância de R$ 1,00 por célula; diferença acima dela aparece, a maior primeiro.
{
  const r = compararLinhas(
    [rel("A", "101", "10", 1000), rel("A", "101", "11", 500), rel("B", "201", "10", -300, "custo_variavel")],
    [api("A", "101", "10", 1000.8), api("A", "101", "11", 400), api("B", "201", "10", -310, "custo_variavel")],
  );
  assert.equal(r.celulas.total, 3);
  assert.equal(r.celulas.iguais, 1);
  assert.equal(r.celulas.diferentes, 2);
  assert.equal(r.diferentes[0].diferenca, -100);
  assert.equal(r.diferentes[1].diferenca, -10);
}

// 3. De-para: mesma linha, linha diferente, sem mapeamento, só de um lado.
{
  const r = compararLinhas(
    [rel("A", "1", "10", 10), rel("A", "2", "10", 20), rel("A", "3", "10", 30), rel("A", "4", "10", 40)],
    [api("A", "1", "10", 10), api("A", "2", "10", 20, "custo_fixo"), api("A", "3", "10", 30, ""), api("A", "5", "10", 50, "custo_fixo")],
  );
  const sit = Object.fromEntries(r.dePara.map((d) => [d.conta, d.situacao]));
  assert.deepEqual(sit, { "1": "mesma linha", "2": "linha diferente", "3": "sem mapeamento na API", "4": "só no relatório", "5": "só na API" });
  // Por linha do DRE a API põe a conta 2 em custo_fixo e a 3 em "(sem mapeamento)".
  const cf = r.linhas.find((l) => l.linha === "custo_fixo" && l.mes === "10")!;
  assert.equal(cf.api, 70);
  assert.equal(cf.relatorio, 0);
  assert.ok(r.linhas.some((l) => l.linha === "(sem mapeamento)" && l.api === 30));
  // As 5 contas têm linha em pelo menos um lado (relatório ou mapeamento), então todas entram no DRE.
  assert.equal(r.celulasNoDre.total, 5);
}

// 3b. Conta sem linha em nenhum dos lados (aluguel na SP) não conta em celulasNoDre.
{
  const r = compararLinhas([rel("A", "1", "10", 10)], [api("A", "1", "10", 10), api("A", "9", "10", 99, "")]);
  assert.equal(r.celulas.total, 2);
  assert.equal(r.celulas.diferentes, 1);
  assert.deepEqual(r.celulasNoDre, { total: 1, iguais: 1, diferentes: 0 });
}

// 4. Filtro de meses e empresas de um lado só.
{
  const r = compararLinhas(
    [rel("A", "1", "09", 10), rel("A", "1", "10", 10), rel("Só Rel", "1", "10", 5)],
    [api("A", "1", "10", 10), api("Só Api", "1", "10", 7)],
    { meses: ["10"] },
  );
  assert.deepEqual(r.meses, ["10"]);
  assert.deepEqual(r.empresasSoRelatorio, ["Só Rel"]);
  assert.deepEqual(r.empresasSoApi, ["Só Api"]);
}

console.log("dre-comparacao: ok");
