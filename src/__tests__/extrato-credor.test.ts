// Extrato do credor (modal do Calendário de Pagamentos). Rodar:
//   npx tsx src/__tests__/extrato-credor.test.ts
import assert from "node:assert/strict";
import { extratoDoCredor, type ParcelaAPagarDoSienge } from "../lib/extrato-credor";

const HOJE = "2026-12-11";
const titulo = (billId: number, installmentId: number, dueDate: string, original: number, saldo: number, payments: ParcelaAPagarDoSienge["payments"] = [], extra: Partial<ParcelaAPagarDoSienge> = {}): ParcelaAPagarDoSienge => ({
  billId, installmentId, companyName: "EMPRESA ALFA", documentIdentificationId: "NFE ", documentNumber: String(1000 + billId),
  dueDate, originalAmount: original, correctedBalanceAmount: saldo, payments, ...extra,
});
const pago = (paymentDate: string, valor: number, operationTypeName = "Pagamento") => ({ paymentDate, netAmount: valor, operationTypeName });

const credor: ParcelaAPagarDoSienge[] = [
  titulo(10, 1, "2026-09-10", 1000, 0, [pago("2026-09-10", 1000)]),
  titulo(11, 1, "2026-10-10", 2000, 0, [pago("2026-10-09", 980), pago("2026-10-12", 1020)]),   // duas baixas
  titulo(12, 1, "2026-11-20", 500, 500),                                                     // vencida
  titulo(12, 2, "2026-12-20", 500, 500),                                                     // a vencer, 2ª parcela do mesmo título
  titulo(13, 1, "2026-11-01", 800, 300, [pago("2026-11-01", 500)], { companyName: "EMPRESA BETA" }), // parcial e vencida
  titulo(14, 1, "2026-08-01", 9000, 0, [pago("2026-08-05", 9000, "Substituição")]),          // baixada sem dinheiro
];

const e = extratoDoCredor(credor, HOJE);
assert.equal(e.totalLancado, 1000 + 2000 + 500 + 500 + 800, "sem o título substituído");
assert.equal(e.totalPago, 1000 + 2000 + 500);
assert.equal(e.totalEmAberto, 500 + 500 + 300);
assert.equal(e.totalVencido, 500 + 300, "vencida + resto vencido da parcial");
assert.equal(e.qtdTitulos, 4);
assert.equal(e.qtdParcelas, 5);
assert.equal(e.qtdPagas, 2);
assert.deepEqual(e.emAberto.map(p => [p.billId, p.installmentId, p.situacao, p.vencida]), [[13, 1, "parcial", true], [12, 1, "vencida", true], [12, 2, "a vencer", false]]);
assert.deepEqual(e.semPagamento.map(p => p.billId), [14]);
assert.equal(e.proxima?.vencimento, "2026-12-20");
assert.equal(e.emAberto[1].dias, 21);
assert.equal(e.emAberto[1].documento, "NFE 1012");
assert.equal(e.emAberto[1].parcela, "1/2", "título com duas parcelas");
assert.equal(e.pagas[0].parcela, "", "título de parcela única não mostra 1/1");
assert.equal(e.primeiroPagamento, "2026-09-10");
assert.equal(e.ultimoPagamento, "2026-11-01");
assert.deepEqual(e.empresas, ["EMPRESA ALFA", "EMPRESA BETA"]);
assert.equal(Math.round(e.pctQuitado * 10) / 10, 62.5);

// Estorno abate: pagamento, estorno e novo pagamento valem um só.
const estornado = extratoDoCredor([titulo(1, 1, "2026-03-10", 1000, 0, [pago("2026-03-10", 1000), pago("2026-03-11", -1000, "Estorno"), pago("2026-03-15", 1000)])], HOJE);
assert.equal(estornado.totalPago, 1000);
assert.equal(estornado.ultimoPagamento, "2026-03-15");
// Pagamento estornado e título em aberto: nada pago, vencido.
const devolvido = extratoDoCredor([titulo(1, 1, "2026-11-01", 1000, 1000, [pago("2026-11-01", 1000), pago("2026-11-02", -1000)])], HOJE);
assert.equal(devolvido.totalPago, 0);
assert.equal(devolvido.emAberto[0].situacao, "vencida");

// Imposto retido que ainda está no saldo sai do valor em aberto (como no painel).
const comImposto = extratoDoCredor([titulo(1, 1, "2027-01-10", 1000, 1000, [], { taxAmount: 50 })], HOJE);
assert.equal(comImposto.totalEmAberto, 950);

// Sem parcela: zerado, sem quebrar.
const vazio = extratoDoCredor([], HOJE);
assert.equal(vazio.totalLancado, 0);
assert.equal(vazio.pctQuitado, 0);
assert.equal(vazio.proxima, null);

console.log("extrato-credor: ok");
