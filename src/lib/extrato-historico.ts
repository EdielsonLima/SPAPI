// Quais títulos entram no extrato aberto pela linha de um credor ou cliente.
//
// Os detalhamentos juntam por NOME, e o Sienge pode ter mais de um cadastro com o mesmo
// nome: a linha soma todos, então o extrato também abre com todos eles.
// Movimento bancário avulso (originId "BM": tarifa, transferência) não é título, não tem
// credor nem cliente no Sienge e não abre extrato.

import { ehDocumentoTransferencia } from "./a-receber-regra";

type Titulo = { originId?: string | null };

export type Cadastro<T> = { id: (i: T) => number | null | undefined; nome: (i: T) => string | null | undefined };

export const CADASTRO_CREDOR: Cadastro<{ creditorId?: number | null; creditorName?: string | null }> = {
  id: i => i.creditorId,
  nome: i => i.creditorName,
};

export const CADASTRO_CLIENTE: Cadastro<{ clientId?: number | null; clientName?: string | null }> = {
  id: i => i.clientId,
  nome: i => i.clientName,
};

export function titulosDoGrupo<T extends Titulo>(itens: T[]): T[] {
  return itens.filter(i => i.originId !== "BM");
}

/**
 * Todos os títulos da base que são do credor (ou cliente) da linha: os cadastros dela e
 * qualquer outro cadastro com o mesmo nome. A linha só mostra o que passou no filtro da
 * tela, então um homônimo sem parcela ali ficaria fora do histórico sem ninguém saber.
 */
export function historicoDoGrupo<C, T extends C & Titulo>(base: T[], grupo: T[], cadastro: Cadastro<C>): T[] {
  const nomeDe = (i: T) => (cadastro.nome(i) || "").trim();
  const ids = new Set<number>();
  const nomes = new Set<string>();
  let semNome = false;
  for (const i of titulosDoGrupo(grupo)) {
    const id = cadastro.id(i);
    if (id) ids.add(id);
    const nome = nomeDe(i);
    if (nome) nomes.add(nome);
    else if (!id) semNome = true;
  }
  return titulosDoGrupo(base).filter(i => {
    const id = cadastro.id(i);
    if (id && ids.has(id)) return true;
    const nome = nomeDe(i);
    return nome ? nomes.has(nome) : !id && semNome;
  });
}

/**
 * Entra no extrato do cliente? Documento de transferência entre contas ("TRAN") fica fora
 * das Contas Recebidas, então fica fora do extrato também; só aparece se tiver saldo em
 * aberto (aí ele está no A Receber). Na Holding a regra das Recebidas olha só o tipo.
 */
export function entraNoExtratoDoCliente(
  i: { correctedBalanceAmount: number; documentIdentificationId?: string | null; documentNumber?: string | null },
  holding: boolean,
): boolean {
  if (i.correctedBalanceAmount > 0) return true;
  return holding
    ? (i.documentIdentificationId || "").trim().toUpperCase() !== "TRAN"
    : !ehDocumentoTransferencia(i);
}

/** Quantos cadastros diferentes do Sienge há na lista. */
export function quantosCadastros<C, T extends C>(itens: T[], cadastro: Cadastro<C>): number {
  return new Set(itens.map(i => cadastro.id(i) || 0).filter(Boolean)).size;
}
