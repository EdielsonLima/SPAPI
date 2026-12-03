/** npx tsx src/__tests__/dre-api-acesso.test.ts */
import assert from "node:assert/strict";
import { podeVerDreApi } from "../lib/dre-api-acesso";

const lista = " Edielson@DTconsultorias.com , outro@x.com ";
assert.equal(podeVerDreApi("edielson@dtconsultorias.com", lista), true);
assert.equal(podeVerDreApi("EDIELSON@dtconsultorias.com ", lista), true);
assert.equal(podeVerDreApi("carloshumberto@silvapacker.com.br", lista), false);
assert.equal(podeVerDreApi("", lista), false);
assert.equal(podeVerDreApi(null, lista), false);
assert.equal(podeVerDreApi("edielson@dtconsultorias.com", ""), false); // sem a variável, ninguém
assert.equal(podeVerDreApi("dtconsultorias.com", lista), false); // só e-mail inteiro
console.log("dre-api-acesso: ok");
