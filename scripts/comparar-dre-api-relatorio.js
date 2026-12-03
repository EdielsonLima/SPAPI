/**
 * DRE pelo relatório (Excel do Sienge, fonte padrão do painel) × DRE pela API
 * (movimentos do Sienge), conta a conta e mês a mês, por empresa. Gera o
 * relatório em markdown com o resumo, as linhas do DRE, o de-para e as maiores
 * diferenças. Não muda nada no painel: só lê.
 *
 *   node scripts/comparar-dre-api-relatorio.js [--ano=2026] [--meses=01-11]
 *        [--escopo=sp,holding] [--tolerancia=1] [--saida=relatorio.md] [--json=bruto.json]
 *        [--url=https://...]   (padrão: produção no EasyPanel; DRE_SYNC_URL também vale)
 *
 * Usa a ferramenta `dre_comparar_api_relatorio` do /api/mcp, com o MCP_API_TOKEN
 * (variável de ambiente ou linha do .env.dre-sync.local, fora do git).
 * Sai com código 1 se não conseguir comparar (não por haver diferença).
 */
const fs = require("fs");
const path = require("path");

const arg = (nome, padrao) => {
  const a = process.argv.find((x) => x.startsWith(`--${nome}=`));
  return a ? a.slice(nome.length + 3) : padrao;
};
const ano = arg("ano", String(new Date().getFullYear()));
const tolerancia = Number(arg("tolerancia", "1"));
const escopos = arg("escopo", "sp,holding").split(",").map((s) => s.trim()).filter(Boolean);
const saida = arg("saida", "");
const saidaJson = arg("json", "");
const URL_BASE = (arg("url", "") || process.env.DRE_SYNC_URL || "https://silva-packer-spapi.qtnzls.easypanel.host").replace(/\/$/, "");

function mesesDoArgumento(txt) {
  if (!txt) return undefined;
  const out = [];
  for (const parte of txt.split(",")) {
    const m = parte.match(/^(\d{1,2})-(\d{1,2})$/);
    if (m) for (let i = Number(m[1]); i <= Number(m[2]); i++) out.push(String(i).padStart(2, "0"));
    else out.push(parte.trim().padStart(2, "0"));
  }
  return out;
}
const meses = mesesDoArgumento(arg("meses", ""));

function lerToken() {
  if (process.env.MCP_API_TOKEN) return process.env.MCP_API_TOKEN.trim();
  const p = path.join(__dirname, "..", ".env.dre-sync.local");
  if (fs.existsSync(p)) {
    const l = fs.readFileSync(p, "utf8").split(/\r?\n/).find((x) => x.startsWith("MCP_API_TOKEN="));
    if (l) return l.slice("MCP_API_TOKEN=".length).trim().replace(/^"|"$/g, "");
  }
  throw new Error("MCP_API_TOKEN não encontrado (variável de ambiente ou .env.dre-sync.local)");
}

async function comparar(escopo, token) {
  const corpo = {
    jsonrpc: "2.0", id: 1, method: "tools/call",
    params: { name: "dre_comparar_api_relatorio", arguments: { ano, escopo, meses, tolerancia, limite: 100000 } },
  };
  const r = await fetch(`${URL_BASE}/api/mcp`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-api-token": token },
    body: JSON.stringify(corpo),
    signal: AbortSignal.timeout(280000),
  });
  if (!r.ok) throw new Error(`${escopo}: HTTP ${r.status}`);
  const j = await r.json();
  const txt = j?.result?.content?.[0]?.text || "";
  if (j?.result?.isError || !txt.startsWith("{")) throw new Error(`${escopo}: ${txt.slice(0, 300) || JSON.stringify(j).slice(0, 300)}`);
  return JSON.parse(txt);
}

const LINHAS = {
  receita_operacional: "Receita operacional",
  custo_variavel: "Custo variável",
  custo_fixo: "Custo fixo",
  despesas_tributarias: "Despesas tributárias",
  despesas_financeiras: "Despesas financeiras",
  receitas_financeiras: "Receitas financeiras",
  entradas_nao_operacionais: "Entradas não operacionais",
  saidas_nao_operacionais: "Saídas não operacionais",
  retiradas: "Retiradas",
  imobilizacoes: "Imobilizações",
};
const nomeLinha = (l) => LINHAS[l] || l || "—";
const brl = (v) => (v < 0 ? "−" : "") + "R$ " + Math.abs(v).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const pipe = (s) => String(s).replace(/\|/g, "/");

function causaProvavel(d) {
  switch (d.situacao) {
    case "só no relatório": return "a API não tem movimento nesta conta (lançamento que não passa por título nem por movimento bancário, ou empresa/plano fora do cache)";
    case "só na API": return "o relatório não traz a conta (conta fora do demonstrativo, ou empresa sem DRE no relatório)";
    case "sem mapeamento na API": return "conta sem linha no dre_mappings: o valor bate no caixa, mas fica fora do DRE da API";
    case "linha diferente": return `mapeamento da API põe a conta em "${nomeLinha(d.linhaApi)}" e o relatório em "${nomeLinha(d.linhaRelatorio)}"`;
    default: return Math.abs(d.diferenca) > tolerancia ? "mesma linha, valor diferente nos meses listados (data de competência × data do caixa, rateio ou filtro de tipo)" : "bate";
  }
}

function markdown(resultados) {
  const out = [];
  const agora = new Date().toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" });
  out.push(`# DRE: relatório × API — ${ano}`);
  out.push("");
  out.push(`Gerado por \`scripts/comparar-dre-api-relatorio.js\` em ${agora} (Brasília), contra ${URL_BASE}. Tolerância ${brl(tolerancia)} por célula (empresa × conta × mês). Sinal: receita +, custo −; na API vale o sinal do caixa (entrada +, saída −).`);
  out.push("");
  for (const r of resultados) {
    const titulo = r.escopo === "holding" ? "Holding" : "Silva Packer (sem a Holding)";
    out.push(`## ${titulo}`);
    out.push("");
    out.push(`Meses com dado: ${r.meses.join(", ") || "—"}. Células das contas do DRE: ${r.celulasNoDre.total} · iguais ${r.celulasNoDre.iguais} · diferentes ${r.celulasNoDre.diferentes}. Todas as células (inclui contas que não entram no DRE de nenhum lado): ${r.celulas.total} · iguais ${r.celulas.iguais} · diferentes ${r.celulas.diferentes}.`);
    if (r.empresasSoRelatorio.length) out.push(`Empresas só no relatório: ${r.empresasSoRelatorio.join("; ")}.`);
    if (r.empresasSoApi.length) out.push(`Empresas só na API: ${r.empresasSoApi.join("; ")}.`);
    out.push("");

    // Linha do DRE × mês
    const linhas = [...new Set(r.linhas.map((l) => l.linha))];
    const ms = r.meses;
    out.push(`### Linha do DRE × mês (diferença API − relatório)`);
    out.push("");
    out.push(`| Linha | ${ms.join(" | ")} | Total relatório | Total API |`);
    out.push(`|---|${ms.map(() => "---:").join("|")}|---:|---:|`);
    for (const ln of linhas) {
      const cel = ms.map((m) => {
        const x = r.linhas.find((l) => l.linha === ln && l.mes === m);
        return x && Math.abs(x.diferenca) > tolerancia ? brl(x.diferenca) : "ok";
      });
      const tr = r.linhas.filter((l) => l.linha === ln).reduce((s, l) => s + l.relatorio, 0);
      const ta = r.linhas.filter((l) => l.linha === ln).reduce((s, l) => s + l.api, 0);
      out.push(`| ${nomeLinha(ln)} | ${cel.join(" | ")} | ${brl(tr)} | ${brl(ta)} |`);
    }
    out.push("");

    // De-para
    const grupos = [
      ["mesma linha", "De-para: contas na mesma linha nos dois"],
      ["linha diferente", "Contas em linha diferente"],
      ["sem mapeamento na API", "Contas sem mapeamento na API"],
      ["só no relatório", "Só no relatório"],
      ["só na API", "Só na API"],
    ];
    for (const [sit, tit] of grupos) {
      const itens = r.dePara.filter((d) => d.situacao === sit);
      if (!itens.length) continue;
      out.push(`### ${tit} (${itens.length})`);
      out.push("");
      out.push("| Conta | Nome | Linha no relatório | Linha na API | Relatório | API | Diferença | Meses que diferem | Causa provável |");
      out.push("|---|---|---|---|---:|---:|---:|---|---|");
      for (const d of itens) {
        out.push(`| ${d.conta} | ${pipe(d.nome)} | ${nomeLinha(d.linhaRelatorio)} | ${nomeLinha(d.linhaApi)} | ${brl(d.relatorio)} | ${brl(d.api)} | ${brl(d.diferenca)} | ${d.mesesDiferentes.join(", ") || "—"} | ${causaProvavel(d)} |`);
      }
      out.push("");
    }

    out.push(`### Maiores diferenças por célula (até 40)`);
    out.push("");
    out.push("| Empresa | Conta | Nome | Mês | Relatório | API | Diferença |");
    out.push("|---|---|---|---|---:|---:|---:|");
    for (const c of r.diferentes.slice(0, 40)) out.push(`| ${pipe(c.empresa)} | ${c.conta} | ${pipe(c.nome)} | ${c.mes} | ${brl(c.relatorio)} | ${brl(c.api)} | ${brl(c.diferenca)} |`);
    out.push("");
  }
  return out.join("\n");
}

async function main() {
  const token = lerToken();
  const resultados = [];
  for (const e of escopos) {
    const r = await comparar(e === "holding" ? "holding" : "sp", token);
    resultados.push(r);
    const ln = r.linhas.filter((l) => l.linha !== "(sem mapeamento)");
    console.log(`${r.escopo}: contas do DRE ${r.celulasNoDre.total} células, ${r.celulasNoDre.iguais} iguais, ${r.celulasNoDre.diferentes} diferentes · linha×mês ${ln.filter((l) => Math.abs(l.diferenca) <= tolerancia).length} de ${ln.length} iguais · todas as células ${r.celulas.iguais}/${r.celulas.total} (meses ${r.meses.join(",")})`);
  }
  if (saidaJson) fs.writeFileSync(path.resolve(saidaJson), JSON.stringify(resultados));
  const md = markdown(resultados);
  if (saida) { fs.writeFileSync(path.resolve(saida), md); console.log(`gravado ${saida}`); }
  else if (!saidaJson) console.log(md);
}

if (require.main === module) {
  main().catch((e) => { console.error("ERRO:", e.message || e); process.exitCode = 1; });
}
module.exports = { mesesDoArgumento };
