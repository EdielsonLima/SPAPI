// Rodar: npx tsx src/__tests__/anos-com-dado.test.ts
import assert from "node:assert/strict";
import { anosDesdeOPrimeiroDado } from "../lib/anos-com-dado";

// Primeiro pagamento em 2018 → 2016 e 2017 somem do filtro.
assert.deepEqual(anosDesdeOPrimeiroDado(["2020-05-01", "2018-01-31", "2026-12-01"], 2026), ["2018", "2019", "2020", "2021", "2022", "2023", "2024", "2025", "2026"]);
// Sem dado: a janela inteira, como antes.
assert.equal(anosDesdeOPrimeiroDado([], 2026).length, 11);
assert.equal(anosDesdeOPrimeiroDado([null, "", undefined], 2026)[0], "2016");
// Data anterior à janela ou futura não conta.
assert.deepEqual(anosDesdeOPrimeiroDado(["2010-01-01", "2030-01-01", "2025-03-03"], 2026), ["2025", "2026"]);
// Só dado no ano atual.
assert.deepEqual(anosDesdeOPrimeiroDado(["2026-02-02"], 2026), ["2026"]);
console.log("anos-com-dado: ok");
