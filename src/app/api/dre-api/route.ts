import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { calcularDreApi } from "@/lib/dre-api-calculo";

// DRE API — calcula DRE em runtime a partir das movimentações financeiras do
// Sienge. A regra fica em src/lib/dre-api-calculo.ts (desde 03/12/2026); aqui
// só os filtros da URL e a soma por conta, no mesmo formato do
// /api/dre-supplementary, pra que a DreTab consuma ambos sem mudar o resto.
export async function GET(request: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const year = searchParams.get("year") || String(new Date().getFullYear());
  const excludeParam = searchParams.get("excludeCompanies");
  const companiesParam = searchParams.get("companies");
  const monthsParam = searchParams.get("months");
  const monthly = searchParams.get("monthly") === "true";

  const excludeCompanies = excludeParam
    ? new Set(excludeParam.split(",").map(s => s.trim().toUpperCase()))
    : new Set<string>();
  const companiesFilter = companiesParam
    ? new Set(companiesParam.split(",").map(s => s.trim().toUpperCase()))
    : null;
  const monthsFilter = monthsParam
    ? new Set(monthsParam.split(",").map(s => s.trim().padStart(2, "0")))
    : null;

  try {
    const linhas = await calcularDreApi({ year, companiesFilter, excludeCompanies, monthsFilter });

    // Acumulador: { financialPlanId: { name, dreCategory, months: { "01": amount } } }
    const acc: Record<string, { name: string; dreCategory: string; months: Record<string, number> }> = {};
    for (const l of linhas) {
      if (!acc[l.financialPlanId]) acc[l.financialPlanId] = { name: l.name, dreCategory: l.dreCategory, months: {} };
      acc[l.financialPlanId].months[l.month] = (acc[l.financialPlanId].months[l.month] || 0) + l.amount;
    }

    if (monthly) {
      return NextResponse.json({ data: acc, year, monthly: true, rowCount: Object.keys(acc).length });
    }

    // Default: agrega meses no total anual
    const byAccount: Record<string, { name: string; amount: number; dreCategory: string }> = {};
    for (const [fcId, data] of Object.entries(acc)) {
      const total = Object.values(data.months).reduce((s, v) => s + v, 0);
      byAccount[fcId] = { name: data.name, amount: total, dreCategory: data.dreCategory };
    }
    return NextResponse.json({ data: byAccount, year, rowCount: Object.keys(byAccount).length });
  } catch (error) {
    console.error("Error computing DRE API:", error);
    return NextResponse.json({ data: {}, year, error: error instanceof Error ? error.message : "Unknown" });
  }
}
