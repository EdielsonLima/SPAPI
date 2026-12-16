// Regra das baixas nos extratos do credor e do cliente da Silva Packer (16/12/2026).
//
// O "já pago" do extrato tem de ser o mesmo dinheiro das abas Contas Pagas e Contas
// Recebidas, que somam só o valor líquido (`netAmount`). No recebimento, a baixa sem
// movimento bancário chega com líquido 0 e o valor em `grossAmount`: ela quita a
// parcela no Sienge, mas fica fora do "Recebido" do painel. No extrato ela aparece à
// parte ("sem movimento no banco"), para a parcela não parecer trocada por outra.

/** Operações que baixam a parcela sem dinheiro nenhum (as mesmas fora do padrão das Contas Pagas). */
export const OPS_SEM_CAIXA = ["substitui", "cancelamento", "abatimento", "devolu", "por bens", "permuta"];

export function ehOperacaoSemCaixa(operationTypeName: string | null | undefined): boolean {
  const op = (operationTypeName || "").toLowerCase();
  return OPS_SEM_CAIXA.some(x => op.includes(x));
}

export type BaixaClassificada = {
  valor: number;
  /** Entra no "já pago": tem líquido e a operação é de dinheiro (estorno vem negativo e abate). */
  conta: boolean;
  /** Recebimento comum sem movimento bancário: quita a parcela, mas fica fora do "já pago". */
  semBanco: boolean;
};

/** Baixa de um recebimento. */
export function classificaBaixaRecebida(b: { netAmount?: number | null; grossAmount?: number | null; operationTypeName?: string | null }): BaixaClassificada {
  const liquido = b.netAmount || 0;
  const semCaixa = ehOperacaoSemCaixa(b.operationTypeName);
  if (liquido !== 0) return { valor: liquido, conta: !semCaixa, semBanco: false };
  return { valor: b.grossAmount || 0, conta: false, semBanco: !semCaixa };
}
