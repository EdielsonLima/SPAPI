// Extrato do cliente (modal do Calendário de Recebimentos). Rodar:
//   npx tsx src/__tests__/extrato-cliente.test.ts
import assert from "node:assert/strict";
import { contratosDoCliente, extratoDoContrato, type ParcelaDoSienge } from "../lib/extrato-cliente";

const HOJE = "2026-12-11";
const parcela = (installmentId: number, dueDate: string, original: number, saldo: number, payments: ParcelaDoSienge["payments"] = [], extra: Partial<ParcelaDoSienge> = {}): ParcelaDoSienge => ({
  billId: 68, installmentId, companyName: "EMPRESA ALFA", documentNumber: "3301", dueDate,
  originalAmount: original, correctedBalanceAmount: saldo, indexerName: "CUB SC",
  installmentNumber: `${installmentId}/5`, paymentTerm: { id: "PM", descrition: "Parcelas Mensais" }, payments, ...extra,
});
const recebido = (paymentDate: string, valor: number) => ({ paymentDate, netAmount: valor, grossAmount: valor, operationTypeName: "Recebimento" });

const cliente: ParcelaDoSienge[] = [
  parcela(1, "2026-09-15", 1000, 0, [recebido("2026-09-16", 1100)]),
  parcela(2, "2026-10-15", 1000, 0, [recebido("2026-10-14", 1120)]),
  parcela(3, "2026-11-15", 1000, 1150),                                   // vencida, sem pagamento
  parcela(4, "2026-12-15", 1000, 600, [recebido("2026-12-01", 560)]),     // paga em parte
  parcela(5, "2027-01-15", 1000, 1160),                                   // a vencer
  // Trocada por outra: quitada sem dinheiro. Não é paga nem conta no valor do contrato.
  parcela(6, "2026-08-15", 9000, 0, [{ paymentDate: "2026-08-20", netAmount: 0, grossAmount: 9000, operationTypeName: "Substituição" }]),
  // Outro contrato do mesmo cliente.
  { billId: 90, installmentId: 1, dueDate: "2027-03-01", originalAmount: 500, correctedBalanceAmount: 500, payments: [] },
];

const e = extratoDoContrato(cliente, 68, HOJE);
assert.equal(e.empresa, "EMPRESA ALFA");
assert.equal(e.unidade, "3301");
assert.equal(e.indexador, "CUB SC");
// "REAL" é parcela em valor fixo: contrato só com ela não tem índice; misturado, vale o índice.
const emReal = cliente.map(p => ({ ...p, indexerName: "REAL" }));
assert.equal(extratoDoContrato(emReal, 68, HOJE).indexador, "");
assert.equal(extratoDoContrato([emReal[0], ...cliente.slice(1)], 68, HOJE).indexador, "CUB SC");
assert.equal(e.valorContrato, 5000, "valor do contrato = parcelas válidas (sem a substituída)");
assert.equal(e.totalPago, 1100 + 1120 + 560);
assert.equal(e.totalEmAberto, 1150 + 600 + 1160);
assert.equal(e.totalVencido, 1150, "só a parcela vencida");
assert.equal(e.qtdParcelas, 5);
assert.equal(e.qtdPagas, 2);
assert.equal(e.pctQuitado, 40);
assert.deepEqual(e.emAberto.map(p => [p.installmentId, p.situacao]), [[3, "vencida"], [4, "parcial"], [5, "a vencer"]]);
assert.deepEqual(e.pagas.map(p => p.installmentId), [1, 2]);
assert.deepEqual(e.substituidas.map(p => p.installmentId), [6]);
assert.equal(e.proxima?.installmentId, 4, "próxima = primeira em aberto que ainda não venceu");
assert.equal(e.emAberto[0].dias, 26, "dias de atraso da parcela de 15/11");
assert.equal(e.emAberto[2].dias, -35, "dias até vencer (negativo)");
assert.equal(e.primeiroPagamento, "2026-09-16");
assert.equal(e.ultimoPagamento, "2026-12-01");
assert.equal(e.parcelas[0].rotulo.startsWith("Parcelas Mensais"), true);

// Baixa sem movimento bancário, operação comum: conta pelo valor da baixa.
const semBanco = extratoDoContrato([parcela(1, "2026-01-10", 800, 0, [{ paymentDate: "2026-01-10", netAmount: 0, grossAmount: 800, operationTypeName: "Recebimento" }])], 68, HOJE);
// Como na aba Contas Recebidas: sem movimento bancário não entra no total pago, mas
// a parcela continua quitada (não vira "substituída") e o valor sai à parte.
assert.equal(semBanco.totalPago, 0);
assert.equal(semBanco.totalSemBanco, 800);
assert.equal(semBanco.substituidas.length, 0);
assert.equal(semBanco.pagas.length, 1);
assert.equal(semBanco.pagas[0].pagamentos[0].semBanco, true);

// Estorno abate: pagamento, estorno e novo pagamento valem um pagamento só.
const estornada = extratoDoContrato([parcela(1, "2026-03-10", 1000, 0, [recebido("2026-03-10", 1000), recebido("2026-03-12", -1000), recebido("2026-03-15", 1000)])], 68, HOJE);
assert.equal(estornada.totalPago, 1000);
assert.equal(estornada.pagas.length, 1);
assert.equal(estornada.ultimoPagamento, "2026-03-15");
// Pagamento estornado e parcela ainda em aberto: nada pago, e ela está vencida (não "paga em parte").
const devolvida = extratoDoContrato([parcela(1, "2026-11-01", 1000, 1050, [recebido("2026-11-01", 1000), recebido("2026-11-03", -1000)])], 68, HOJE);
assert.equal(devolvida.totalPago, 0);
assert.equal(devolvida.emAberto[0].situacao, "vencida");
assert.equal(devolvida.totalVencido, 1050);
// Paga em parte e já vencida: continua "parcial", mas marcada como vencida.
const parcialVencida = extratoDoContrato([parcela(1, "2026-11-01", 1000, 500, [recebido("2026-11-01", 520)])], 68, HOJE);
assert.equal(parcialVencida.emAberto[0].situacao, "parcial");
assert.equal(parcialVencida.emAberto[0].vencida, true);
assert.equal(parcialVencida.emAberto[0].dias, 40);
assert.equal(e.emAberto[1].vencida, false, "parcial que ainda não venceu");

// Contratos: o de maior saldo em aberto primeiro.
assert.deepEqual(contratosDoCliente(cliente), [68, 90]);

// Contrato sem parcela: tudo zerado, sem quebrar.
const vazio = extratoDoContrato(cliente, 999, HOJE);
assert.equal(vazio.valorContrato, 0);
assert.equal(vazio.pctQuitado, 0);
assert.equal(vazio.proxima, null);

// Parcela quitada com 100% de desconto: a baixa chega com valor zero. Não é substituição.
const comDesconto = extratoDoContrato([parcela(1, "2026-01-10", 5337, 0, [{ paymentDate: "2026-01-10", netAmount: 0, grossAmount: 0, operationTypeName: "Recebimento" }])], 68, HOJE);
assert.equal(comDesconto.totalPago, 0);
assert.equal(comDesconto.substituidas.length, 1);
assert.equal(comDesconto.substituidas[0].soDesconto, true);
const trocada = extratoDoContrato([parcela(1, "2026-01-10", 5337, 0, [{ paymentDate: "2026-01-10", netAmount: 0, grossAmount: 5337, operationTypeName: "Substituição" }])], 68, HOJE);
assert.equal(trocada.substituidas[0].soDesconto, false);

// Permuta em aberto não é dinheiro a receber: fica à parte, como no A Receber e na
// Inadimplência. Na Holding as duas abas contam a permuta, então o extrato também.
const comPermuta = [
  parcela(1, "2026-11-15", 1000, 1000),
  parcela(2, "2026-11-20", 7000, 7000, [], { paymentTerm: { id: "PE", descrition: "Permuta" } }),
  parcela(3, "2026-10-20", 400, 100, [recebido("2026-10-20", 300)], { paymentTerm: { id: "PE", descrition: "Permuta" } }),
];
const p1 = extratoDoContrato(comPermuta, 68, HOJE);
assert.equal(p1.totalVencido, 1000);
assert.equal(p1.totalEmAberto, 1000);
assert.equal(p1.valorContrato, 1000);
assert.equal(p1.totalPago, 300, "dinheiro recebido numa parcela de permuta continua contando");
assert.deepEqual(p1.permutasEmAberto.map(p => p.emAberto), [100, 7000]);
const p2 = extratoDoContrato(comPermuta, 68, HOJE, true);
assert.equal(p2.totalVencido, 8100);
assert.equal(p2.permutasEmAberto.length, 0);

console.log("extrato-cliente: ok");
