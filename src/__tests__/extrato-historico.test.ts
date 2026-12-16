// Rodar: npx tsx src/__tests__/extrato-historico.test.ts
import assert from "node:assert/strict";
import { CADASTRO_CREDOR, entraNoExtratoDoCliente, historicoDoGrupo, quantosCadastros, titulosDoGrupo } from "../lib/extrato-historico";

const t = (billId: number, creditorId: number | null, creditorName: string, originId = "CP") => ({ billId, creditorId, creditorName, originId });
const a1 = t(1, 10, "TINTAS SUL"), a2 = t(2, 10, "TINTAS SUL"), b1 = t(3, 20, "TINTAS SUL"), c1 = t(4, 30, "OUTRO");
const semId = t(5, 0, "SEM CADASTRO"), semId2 = t(6, null, "SEM CADASTRO"), semIdOutro = t(7, 0, "TINTAS SUL");
const avulso = t(8, 0, "SEM CADASTRO", "BM");
const base = [a1, a2, b1, c1, semId, semId2, semIdOutro, avulso];

// Linha com dois cadastros de mesmo nome: o extrato abre com os dois.
assert.deepEqual(historicoDoGrupo(base, [a1, b1], CADASTRO_CREDOR), [a1, a2, b1, semIdOutro]);
assert.equal(quantosCadastros([a1, a2, b1], CADASTRO_CREDOR), 2);
// A linha só tem um dos cadastros (o outro não passou no filtro): o extrato traz os dois.
assert.deepEqual(historicoDoGrupo(base, [a1], CADASTRO_CREDOR), [a1, a2, b1, semIdOutro]);
// Mesmo cadastro com o nome escrito diferente continua junto; nome diferente não entra.
const a3 = t(9, 10, "TINTAS SUL LTDA");
assert.deepEqual(historicoDoGrupo([...base, a3], [c1], CADASTRO_CREDOR), [c1]);
assert.ok(historicoDoGrupo([...base, a3], [a1], CADASTRO_CREDOR).includes(a3));
// Sem nome e sem cadastro: não puxa quem tem cadastro.
const vazio = t(10, 0, ""), comIdSemNome = t(11, 50, "");
assert.deepEqual(historicoDoGrupo([...base, vazio, comIdSemNome], [vazio], CADASTRO_CREDOR), [vazio]);
assert.equal(quantosCadastros([a1, a2], CADASTRO_CREDOR), 1);
// Sem cadastro (id 0 ou nulo): casa pelo nome e nunca junta nomes diferentes.
assert.deepEqual(historicoDoGrupo(base, [semId], CADASTRO_CREDOR), [semId, semId2]);
// Movimento bancário avulso não é título: não abre extrato nem entra nele.
assert.deepEqual(titulosDoGrupo([avulso]), []);
assert.deepEqual(historicoDoGrupo(base, [avulso], CADASTRO_CREDOR), []);

// Transferência entre contas: fora quando já baixada, dentro se tem saldo em aberto.
const doc = (id: string, numero: string, saldo: number) => ({ documentIdentificationId: id, documentNumber: numero, correctedBalanceAmount: saldo });
for (const holding of [false, true]) {
  assert.equal(entraNoExtratoDoCliente(doc("TRAN", "REPASSE", 0), holding), false);
  assert.equal(entraNoExtratoDoCliente(doc("TRAN", "REPASSE", 100), holding), true);
  assert.equal(entraNoExtratoDoCliente(doc("CT", "0801", 0), holding), true);
}
console.log("extrato-historico: ok");
