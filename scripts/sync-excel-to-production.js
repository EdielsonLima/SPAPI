/**
 * Sync DRE Excel data to production database.
 * Reads the local Excel file (updated daily by automation),
 * parses all years, and sends per-company data to the production API.
 *
 * Usage:  node scripts/sync-excel-to-production.js [--local] [--ano=2026]
 * Agendado no Windows (tarefa "DRE Excel Sync", 08:00) por
 * scripts/dre-sync-oculto.vbs, que roda sem janela e devolve o código de
 * saída ao agendador (o conhost --headless de antes sempre devolvia 0).
 * Sai com código 1 em qualquer falha.
 */

const fs = require("fs");
const os = require("os");
const path = require("path");

// Cada Excel é autoritativo para o SEU escopo de empresas. Ambos os arquivos
// contêm TODAS as empresas, mas com valores diferentes: o "COMPLETO" (SP) tem os
// valores corretos das operacionais; o "HOLDING" tem os valores corretos da
// Holding. Por isso filtramos por empresa em cada um — senão o segundo a
// sincronizar sobrescreve o primeiro (bug 2026-07-07: Holding zerava o SP).
const isHoldingCompany = (name) => /HOLDING|ADMINISTRADORA/i.test(name || "");
// Pasta do OneDrive da DT sem usuário fixo (03/12/2026): o PC novo é do
// usuário "Desktop" e o caminho antigo (C:/Users/Usuario/...) deixou o sync
// parado desde set/2026. Ordem: DRE_EXCEL_ONEDRIVE (manual) > OneDriveCommercial
// > OneDrive > <perfil>/OneDrive - DTCONSULTORIAS.
function pastaOneDrive() {
  const candidatas = [
    process.env.DRE_EXCEL_ONEDRIVE,
    process.env.OneDriveCommercial,
    process.env.OneDrive,
    path.join(os.homedir(), "OneDrive - DTCONSULTORIAS"),
  ].filter(Boolean);
  const comDre = candidatas.find((p) => fs.existsSync(path.join(p, "SILVA PACKER", "DRE")));
  return comDre || candidatas[0];
}
const ONEDRIVE = pastaOneDrive();
const EXCEL_PATHS = [
  {
    label: "Silva Packer",
    path: path.join(ONEDRIVE, "SILVA PACKER", "DRE", "SP", "DEMOSTRATIVO RESULTADO COMPLETO.xlsx"),
    keep: (name) => !isHoldingCompany(name), // só operacionais
  },
  {
    label: "Holding",
    path: path.join(ONEDRIVE, "SILVA PACKER", "DRE", "HOLDING", "DEMOSTRATIVO RESULTADO HOLDING.xlsx"),
    keep: (name) => isHoldingCompany(name), // só a Holding
  },
];

// Produção no EasyPanel desde a saída do Railway (o endereço antigo dá 404).
const PROD_URL = process.env.DRE_SYNC_URL || "https://silva-packer-spapi.qtnzls.easypanel.host";
const LOCAL_URL = "http://localhost:3000";

// Chave do POST /api/dre-supplementary (cabeçalho x-dre-sync-key). Mesmo valor
// da variável DRE_SYNC_KEY do serviço spapi no EasyPanel. Fica na variável de
// ambiente ou no arquivo .env.dre-sync.local da raiz do repo (fora do git).
function lerChave() {
  if (process.env.DRE_SYNC_KEY) return process.env.DRE_SYNC_KEY.trim();
  const arq = path.join(__dirname, "..", ".env.dre-sync.local");
  if (!fs.existsSync(arq)) return "";
  for (const linha of fs.readFileSync(arq, "utf8").split(/\r?\n/)) {
    const m = linha.match(/^\s*DRE_SYNC_KEY\s*=\s*(.+?)\s*$/);
    if (m) return m[1].replace(/^["']|["']$/g, "");
  }
  return "";
}

const DATA_COLS = [6, 8, 9, 11, 12, 14, 15, 16, 17];

const MONTH_MAP = {
  Janeiro: 0, Fevereiro: 1, "Março": 2, Abril: 3,
  Maio: 4, Junho: 5, Julho: 6, Agosto: 7,
  Setembro: 8, Outubro: 9, Novembro: 10, Dezembro: 11,
};

const GROUP_TO_CATEGORY = {
  "01": "receita_operacional", "02": "custo_variavel", "03": "lucro_bruto",
  "04": "custo_fixo", "05": "lucro_operacional", "06": "despesas_financeiras",
  "07": "despesas_tributarias", "08": "lucro_liquido", "09": "imobilizacoes",
  "10": "retiradas", "11": "saldo", "12": "entradas_nao_operacionais",
  "13": "saidas_nao_operacionais", "14": "variacao_caixa",
};

function log(msg) {
  const ts = new Date().toISOString().replace("T", " ").slice(0, 19);
  console.log(`[${ts}] ${msg}`);
}

function parseExcel(year, excelPath) {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const XLSX = require("xlsx");
  const fileBuffer = fs.readFileSync(excelPath);
  const wb = XLSX.read(fileBuffer);
  const ws = wb.Sheets[wb.SheetNames[0]];
  const data = XLSX.utils.sheet_to_json(ws, { header: 1, defval: "" });

  const companyAccounts = [];

  for (let i = 0; i < data.length; i++) {
    const row = data[i];
    if (String(row[0]).trim() !== "Código") continue;

    const colMappings = [];
    for (const col of DATA_COLS) {
      const header = String(row[col]).trim();
      const match = header.match(/^([^/]+)\/(\d{4})$/);
      if (match && match[2] === year) {
        const monthIdx = MONTH_MAP[match[1]];
        if (monthIdx !== undefined) {
          colMappings.push({ colIndex: col, monthIndex: monthIdx });
        }
      }
    }
    if (colMappings.length === 0) continue;

    let companyId = "";
    let companyName = "";
    for (let j = i - 1; j >= Math.max(0, i - 10); j--) {
      if (String(data[j][0]).startsWith("Empresa")) {
        const full = String(data[j][4]);
        const m = full.match(/^(\d+)\s*-\s*(.+)/);
        if (m) { companyId = m[1]; companyName = m[2].trim(); }
        else { companyName = full; }
        break;
      }
    }

    let currentDreCategory = "";
    for (let r = i + 1; r < Math.min(i + 300, data.length); r++) {
      const rowData = data[r];
      if (!rowData) break;
      const code = String(rowData[0]).trim();
      if (code === "Código" || code === "Agrupado por") break;

      const groupMatch = code.match(/^(\d{2})\s*$/);
      if (groupMatch) {
        currentDreCategory = GROUP_TO_CATEGORY[groupMatch[1]] || groupMatch[1];
        continue;
      }

      const accountFullName = String(rowData[3]).trim();
      if (!accountFullName) continue;
      const accMatch = accountFullName.match(/^([\d.]+)\s*-\s*(.+)/);
      if (!accMatch) continue;

      const accountId = accMatch[1].trim();
      const accountName = accMatch[2].trim();

      for (const cm of colMappings) {
        const val = parseFloat(String(rowData[cm.colIndex])) || 0;
        if (val !== 0) {
          companyAccounts.push({
            companyId,
            companyName,
            financialPlanId: accountId.replace(/\./g, ""),
            financialPlanName: accountName,
            dreCategory: currentDreCategory,
            amount: val,
            month: String(cm.monthIndex + 1).padStart(2, "0"),
          });
        }
      }
    }
  }

  return companyAccounts;
}

async function syncYear(year, targetUrl, excelPath, keep, chave) {
  let accounts = parseExcel(year, excelPath);
  if (keep) accounts = accounts.filter((a) => keep(a.companyName));
  if (accounts.length === 0) {
    log(`  ${year}: no data`);
    return 0;
  }

  const resp = await fetch(`${targetUrl}/api/dre-supplementary`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-dre-sync-key": chave },
    body: JSON.stringify({ year, accounts }),
  });

  if (!resp.ok) {
    const text = await resp.text();
    // Falha de um ano derruba o sync inteiro (saída != 0): antes o erro só
    // ia para o log e a tarefa do Windows aparecia como sucesso.
    throw new Error(`${year}: HTTP ${resp.status} - ${text.slice(0, 300)}`);
  }

  const result = await resp.json();
  log(`  ${year}: ${result.message}`);
  return accounts.length;
}

// Grava o resultado (ok ou erro) em last-excel-sync.json na raiz do repo,
// para conferir a última rodada sem abrir o agendador.
function gravarStatus(info) {
  const arq = path.join(__dirname, "..", "last-excel-sync.json");
  try {
    fs.writeFileSync(arq, JSON.stringify({ quando: new Date().toISOString(), ...info }, null, 2));
  } catch (e) {
    log(`WARN: não gravou ${arq}: ${e.message}`);
  }
}

async function main() {
  log("=== DRE Excel Sync Started ===");

  // Determine target URL (production by default, local with --local flag)
  const isLocal = process.argv.includes("--local");
  const targetUrl = isLocal ? LOCAL_URL : PROD_URL;
  log(`Target: ${targetUrl}`);
  log(`OneDrive: ${ONEDRIVE}`);

  const chave = lerChave();
  if (!chave) throw new Error("DRE_SYNC_KEY não definida (variável de ambiente ou .env.dre-sync.local)");

  // Check target is reachable (/api/health não pede login)
  try {
    const check = await fetch(`${targetUrl}/api/health`);
    if (!check.ok) throw new Error(`HTTP ${check.status}`);
    log("Target is reachable");
  } catch (e) {
    throw new Error(`Cannot reach ${targetUrl} - ${e.message}`);
  }

  // --ano=2026 envia só esse ano; sem ele, 2020 até o ano corrente.
  const anoArg = process.argv.find((a) => a.startsWith("--ano="));
  const currentYear = new Date().getFullYear();
  const years = [];
  if (anoArg) years.push(anoArg.slice(6));
  else for (let y = 2020; y <= currentYear; y++) years.push(String(y));

  let grandTotal = 0;
  const excelStats = [];
  const faltando = [];

  for (const { label, path: excelPath, keep } of EXCEL_PATHS) {
    if (!fs.existsSync(excelPath)) {
      log(`ERROR: Excel "${label}" not found: ${excelPath}`);
      faltando.push(excelPath);
      continue;
    }

    const stat = fs.statSync(excelPath);
    log(`--- ${label} (modified: ${stat.mtime.toISOString()}) ---`);

    let subtotal = 0;
    for (const year of years) {
      subtotal += await syncYear(year, targetUrl, excelPath, keep, chave);
    }
    log(`  ${label}: ${subtotal} records`);
    grandTotal += subtotal;
    excelStats.push({ label, modified: stat.mtime.toISOString(), records: subtotal });
  }

  if (faltando.length) throw new Error(`Excel não encontrado: ${faltando.join(" | ")}`);

  log(`=== Sync Complete: ${grandTotal} total records across ${years.length} years ===`);
  gravarStatus({ ok: true, target: targetUrl, totalRecords: grandTotal, years, sources: excelStats });

  // Comparação diária relatório × API no DT JARVIS (Edielson, 03/12/2026),
  // enquanto os dois correm em paralelo. Falha aqui não derruba o sync.
  if (!isLocal && !process.argv.includes("--sem-comparacao")) {
    try {
      const { resumoDiario, avisarJarvis } = require("./comparar-dre-api-relatorio.js");
      const r = await resumoDiario();
      log(r.texto.split("\n").join(" | "));
      await avisarJarvis(r.texto);
      log("Comparação enviada ao DT JARVIS");
    } catch (e) {
      log(`Comparação relatório × API falhou: ${e.message}`);
    }
  }
}

// Rodado direto (tarefa do Windows) sincroniza; com require() só expõe as regras
// de leitura do Excel (usadas por scripts/conferir-dre-excel.js).
module.exports = { EXCEL_PATHS, DATA_COLS, MONTH_MAP, GROUP_TO_CATEGORY, parseExcel };
if (require.main === module) main().catch(async (e) => {
  log(`FATAL ERROR: ${e.message}`);
  gravarStatus({ ok: false, erro: e.message });
  if (!process.argv.includes("--local")) {
    try {
      const { avisarJarvis } = require("./comparar-dre-api-relatorio.js");
      await avisarJarvis(`⚠️ DRE Excel Sync falhou: ${e.message}\nO DRE do painel fica com a planilha anterior. Log: SPAPI/logs/dre-sync.log`);
    } catch { /* sem gateway: fica o log e o código 1 da tarefa */ }
  }
  // exitCode em vez de process.exit(1): no Windows, sair com o fetch ainda
  // fechando a conexão derrubava o node numa assertion do libuv (código 127).
  process.exitCode = 1;
});
