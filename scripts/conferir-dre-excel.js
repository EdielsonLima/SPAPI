/**
 * Confere a planilha do DRE (relatório do Sienge) contra ela mesma e devolve o
 * que o painel deveria mostrar.
 *
 *   node scripts/conferir-dre-excel.js [--ano=2026] [--saida=arquivo.json]
 *
 * 1. Em cada empresa, mês e grupo (01 RECEITA OPERACIONAL, 02 CUSTO VARIAVEL...),
 *    a soma das contas que o sync lê tem de bater com a linha do grupo no próprio
 *    relatório (tolerância R$ 0,05: o relatório arredonda o grupo e erra 1 a 2 centavos). Diferença = conta que o sync deixa de fora.
 * 2. Com --saida, grava { sp: {conta: {mes: valor}}, holding: {...} } no escopo de
 *    cada arquivo (o mesmo filtro do sync), para comparar com
 *    /api/dre-supplementary?year=AAAA&monthly=true.
 * Sai com código 1 se algum grupo não fechar.
 */
const fs = require("fs");
const path = require("path");
const { EXCEL_PATHS, DATA_COLS, MONTH_MAP } = require("./sync-excel-to-production.js");

const ano = (process.argv.find((a) => a.startsWith("--ano=")) || "--ano=" + new Date().getFullYear()).slice(6);
const saida = (process.argv.find((a) => a.startsWith("--saida=")) || "").slice(8);
const r2 = (v) => Math.round(v * 100) / 100;

function lerRelatorio(arquivo) {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const XLSX = require("xlsx");
  const wb = XLSX.read(fs.readFileSync(arquivo));
  const ws = wb.Sheets[wb.SheetNames[0]];
  return XLSX.utils.sheet_to_json(ws, { header: 1, defval: "" });
}

function conferir(arquivo, keep) {
  const d = lerRelatorio(arquivo);
  const grupos = []; // { empresa, grupo, mes, relatorio, contas }
  const contas = {}; // conta -> mes -> valor (no escopo do arquivo)
  for (let i = 0; i < d.length; i++) {
    if (String(d[i][0]).trim() !== "Código") continue;
    const cols = [];
    for (const c of DATA_COLS) {
      const m = String(d[i][c]).trim().match(/^([^/]+)\/(\d{4})$/);
      if (m && m[2] === ano && MONTH_MAP[m[1]] !== undefined) cols.push({ c, mes: String(MONTH_MAP[m[1]] + 1).padStart(2, "0") });
    }
    if (!cols.length) continue;
    let empresa = "";
    for (let j = i - 1; j >= Math.max(0, i - 10); j--) {
      if (String(d[j][0]).startsWith("Empresa")) { empresa = String(d[j][4]).replace(/^\d+\s*-\s*/, "").trim(); break; }
    }
    const dentro = keep(empresa);
    let atual = null;
    const fechar = () => { if (atual) grupos.push(...atual); atual = null; };
    for (let r = i + 1; r < Math.min(i + 300, d.length); r++) {
      const row = d[r];
      const code = String(row[0]).trim();
      if (code === "Código" || code === "Agrupado por") break;
      if (/^\d{2}$/.test(code)) {
        fechar();
        atual = cols.map(({ c, mes }) => ({ empresa, grupo: code, mes, relatorio: parseFloat(String(row[c])) || 0, contas: 0, temConta: false }));
        continue;
      }
      const m = String(row[3]).trim().match(/^([\d.]+)\s*-\s*(.+)/);
      if (!m || !atual) continue;
      const conta = m[1].replace(/\./g, "");
      cols.forEach(({ c, mes }, k) => {
        const v = parseFloat(String(row[c])) || 0;
        atual[k].contas += v;
        atual[k].temConta = true;
        if (dentro && v !== 0) {
          contas[conta] = contas[conta] || {};
          contas[conta][mes] = (contas[conta][mes] || 0) + v;
        }
      });
    }
    fechar();
  }
  return { grupos, contas };
}

let falhou = false;
const resultado = {};
for (const { label, path: arquivo, keep } of EXCEL_PATHS) {
  const { grupos, contas } = conferir(arquivo, keep);
  const comConta = grupos.filter((g) => g.temConta);
  const diferentes = comConta.filter((g) => Math.abs(g.contas - g.relatorio) > 0.05);
  const meses = new Set(comConta.map((g) => g.mes));
  console.log(`${label}: ${comConta.length} células grupo×mês×empresa com contas em ${ano} (meses ${[...meses].sort().join(",")}); fecham ${comConta.length - diferentes.length}, não fecham ${diferentes.length}`);
  for (const g of diferentes.slice(0, 20)) console.log(`  ${g.empresa} grupo ${g.grupo} mês ${g.mes}: relatório ${r2(g.relatorio)} × contas ${r2(g.contas)}`);
  if (diferentes.length) falhou = true;
  for (const c of Object.values(contas)) for (const m of Object.keys(c)) c[m] = r2(c[m]);
  resultado[label === "Holding" ? "holding" : "sp"] = contas;
}
if (saida) {
  fs.writeFileSync(path.resolve(saida), JSON.stringify(resultado));
  console.log(`gravado ${saida}`);
}
if (falhou) process.exitCode = 1;
