// Rodar: npx tsx src/__tests__/extrato-baixas.test.ts
import assert from "node:assert/strict";
import { classificaBaixaRecebida, ehOperacaoSemCaixa } from "../lib/extrato-baixas";

assert.deepEqual(classificaBaixaRecebida({ netAmount: 1000, grossAmount: 1000, operationTypeName: "Recebimento" }), { valor: 1000, conta: true, semBanco: false });
// Estorno vem negativo e abate do já pago.
assert.deepEqual(classificaBaixaRecebida({ netAmount: -1000, grossAmount: -1000, operationTypeName: "Recebimento" }), { valor: -1000, conta: true, semBanco: false });
// Sem movimento bancário: quita, mas não entra no já pago (como em Contas Recebidas).
assert.deepEqual(classificaBaixaRecebida({ netAmount: 0, grossAmount: 800, operationTypeName: "Recebimento" }), { valor: 800, conta: false, semBanco: true });
// Substituição, permuta etc.: nem dinheiro, nem "sem movimento no banco".
assert.deepEqual(classificaBaixaRecebida({ netAmount: 0, grossAmount: 800, operationTypeName: "Substituição" }), { valor: 800, conta: false, semBanco: false });
for (const op of ["Substituição", "Cancelamento", "Abatimento", "Devolução", "Por Bens", "Permuta"]) assert.equal(ehOperacaoSemCaixa(op), true, op);
for (const op of ["Pagamento", "Recebimento", "Adiantamento", "", null]) assert.equal(ehOperacaoSemCaixa(op), false, String(op));
console.log("extrato-baixas: ok");
