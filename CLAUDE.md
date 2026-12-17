# CLAUDE.md — Regras do Projeto DTSIENGE

## Controle de Locações / Aluguéis — SÓ HOLDING (Validado em 2026-07-31)

Página exclusiva do modo Holding: `Financeiro > Locações > Aluguéis` (`/financeiro/alugueis`).
Réplica do Power BI `FINANCEIRO HOLDING.pbix` (páginas "ALUGUEIS À RECEBER" / "ALUGUEIS REALIZADO").

### NAO ALTERAR sem pedido explicito do usuario:
- Regra do que é aluguel em `src/lib/alugueis-utils.ts`:
  - `documentIdentificationId` ∈ {LOC, LNC} **E** alguma `paymentsCategories[].financialCategoryId` ∈ {10513, 10514}
  - 10513 = Receita de locação Pessoa Física · 10514 = Receita de locação Pessoa Jurídica
- Imóvel = `documentNumber` do título (é onde o Sienge guarda o nome do imóvel)
- Realizado = soma de `payments[].netAmount` por `paymentDate`
- A Receber = `correctedBalanceAmount - discountAmount` (NÃO subtrair taxAmount — isso é regra de CP)
- Escopo: 3 empresas (Holding, Silva Packer, Sul Brasil) — as que têm contrato de locação

### Perfil de pagamento do cliente (coluna "Perfil") — Criado em 2026-07-31
- Classifica o CLIENTE (não o imóvel): agrupar por `clientName` é o pagador real
  e ainda contorna variações de grafia do mesmo imóvel ("casa rua 3000" vs "CASA RUA 3000")
- **Tolerância de baixa** (`TOLERANCIA_BAIXA_PADRAO = 5` dias, ajustável na tela para 3/5/7):
  atraso até esse limite NÃO conta como atraso. Motivo: quase sempre é o financeiro
  que ainda não deu baixa no Sienge, não inadimplência do inquilino
- Base do número (1.403 parcelas quitadas): 61,9% sem atraso · 1 a 5 dias = 24,1% ·
  acima de 5 dias = 14,0%
- Crônico = `PCT_CRONICO` (30%) ou mais das parcelas pagas com atraso acima da
  tolerância, com no mínimo `MIN_PARCELAS_PERFIL` (5) parcelas pagas
- Em dia = nenhuma acima da tolerância · Pontual = tem, mas abaixo do corte
- O tooltip do badge sempre mostra quantas parcelas ficaram de fora pela tolerância

### Aba Contratos — vencimento e renovação (Criado em 2026-07-31)
- Um contrato = um `billId` do Sienge (o lote de parcelas criado junto)
- Sucessor é casado pela chave NORMALIZADA do imóvel (`chaveImovel`): sem tirar
  acento/zero à esquerda, "GALPÃO 01 CANELINHA" e "GALPAO 1 CANELINHA" viram
  imóveis diferentes e a taxa de renovação cai de 48% para 30% (erro real cometido)
- Status: `renovado` (tem sucessor) · `vencido` (venceu, sem sucessor) ·
  `vence-breve` (≤ `DIAS_ALERTA_VENCIMENTO` = 90 dias) · `vigente` ·
  `encerrado` (venceu há mais de `MESES_ATE_ENCERRADO` = 6 meses sem sucessor)
- Filtro padrão da tabela: vencido + vence-breve + vigente. "Renovado" fora por
  padrão porque o sucessor já aparece como linha própria — incluir os dois
  duplicaria o imóvel e inflaria a soma do rodapé
- `taxaRenovacao` só conta contratos encerrados há 6+ meses (carência), senão um
  contrato que venceu semana passada contaria como "não renovado"
- **Nunca usar `setMonth()` direto sobre data com dia 31** — usar `deslocarMes`/
  `competencia`. O bug fez setembro e novembro sumirem do cronograma
- Números validados em 31/07/2026: 97 contratos · 18 vencidos (R$ 220.514,68/mês) ·
  5 vencendo em 90d (R$ 20.673,08/mês) · 33 vigentes (R$ 211.390,39/mês) ·
  renovação histórica 49% (22 de 45) com reajuste mediano +6,5%

### Isolamento (regra dura)
- `alugueis-utils.ts` e `alugueis-view.tsx` NÃO são importados por nenhuma tela das demais
  empresas. As fórmulas são duplicadas de propósito (não reutilizam `dashboard-utils`)
- Sidebar: item adicionado só quando `isHolding` — em modo SP o menu volta intacto
- Snapshot em `validations/holding/alugueis.json` (subdiretório de propósito:
  `check-validations.js` só lê `validations/*.json` da raiz)
- Conferência: `node scripts/valida-alugueis.js` → deve dar 0 divergências

Validado contra o Power BI (recorte 01/01/2026 a 11/06/2026, última baixa do CSV do BI):
Total R$ 2.328.855,21 · Silva Packer R$ 1.444.930,96 · Holding R$ 473.940,83 · Sul Brasil R$ 409.983,42

## Módulo Comercial no menu lateral (Criado em 2026-10-22)

- Pedido do Edielson (22/10): replicar o Comercial do Financeiro da Leven
  (`Leven-Construtora/financeiro-leven`, mesma base). Etapa 1 = só mudar de
  lugar, sem alterar cálculo: a aba "Comercial" saiu do Painel Executivo e
  virou o grupo **Comercial** no menu, uma rota por tela: `/comercial/visao-geral`,
  `/vendas`, `/clientes`, `/unidades`, `/quadro-espelho`. Some no modo Holding.
- Peças: `src/lib/comercial-utils.ts` (funções puras + `ABAS_COMERCIAL`),
  `comercial-provider.tsx` (estado, fetch e filtros, montado uma vez em
  `(authenticated)/comercial/layout.tsx`), `comercial-view.tsx` (corpo das
  cinco telas, idêntico ao da aba antiga). `MultiSelectFilter`/`CustomTooltip`
  foram para `multi-select-filter.tsx`, compartilhado com o Painel.
- Chaves de localStorage são as da aba antiga (`dashboard_*_comercial`).
- Opções do filtro Empresas saem dos contratos/unidades (não mais de 15 anos
  de `/outcome`); nenhuma marcada = todas, como a aba antiga ao entrar nela.
- Conferência 22/10 (mesmos dados nas duas versões, Playwright): texto das 5
  telas idêntico entre a aba antiga e as rotas novas.
- **Valor por unidade = parte dela no contrato (22/10)** —
  `valorDaUnidadeNoContrato` em `comercial-utils.ts` (mesma regra da Leven):
  `participationPercentage` do Sienge; se não fechar 100%, divide igual. Até
  22/10 cada unidade recebia o contrato inteiro e o "VGV vendido" do Quadro
  Espelho e da tela Unidades somava o mesmo contrato N vezes (apto + vaga).
  Visão Geral, Vendas e Clientes somam por contrato e não mudaram.
  Trava: `npx tsx src/__tests__/comercial-utils.test.ts`.
- **Corretores e Imobiliárias (22/10)** — `/comercial/corretores`, trazida da
  Leven (`corretores-view.tsx`). Lê quem vendeu nas **comissões** do Sienge
  (`/commissions` → `/api/sienge/commissions`, cache `cached_commissions`, 7 dias
  ou "Atualizar"), não no contrato. Regra única `rankingParceiros` em
  `comercial-utils.ts` (casa comissão e contrato por empreendimento + número sem
  espaços; contrato sem comissão = venda direta); `tipoParceiro` separa
  imobiliária (PJ pelo nome) de corretor autônomo. Com mais de 12 meses o
  gráfico soma por ano. Ainda não conferida com dado real da Silva Packer.
- **Corretor da casa (Edielson, 22/10):** GILBERTO BOING é corretor da casa e
  gerente comercial. `CORRETORES_DA_CASA` em `comercial-utils.ts`: fica no
  ranking com a etiqueta "Da casa"; "Vendido com parceiros" conta só contratos
  com imobiliária/corretor de fora, e o da casa tem cartão próprio.
- **Vendas: Contar por Unidades | Contratos (22/10, da Leven).** Abre em
  Unidades (estado local, sem preferência salva). Cada unidade dos contratos
  filtrados conta (`unidadesVendidas`), com a parte dela no valor
  (`valorDaUnidadeNoContrato`); o tipo vem do cadastro do Sienge
  (`propertyType`), senão do nome. Com Tipo Imóvel marcado, só as unidades do
  tipo contam. Modo Contratos = números de antes.
- **Exportar Excel (Vendas, 22/10):** `src/lib/excel-unidades-vendidas.ts`
  (exceljs; o `xlsx` grátis não grava estilo), uma linha por unidade + aba
  "Estoque no Sienge" por situação.
- **Quadro Espelho: situação e botão Valores (22/10, da Leven).** Regra única
  `situacaoDaUnidade` em `src/lib/situacao-unidade.ts` (trava
  `situacao-unidade.test.ts`): Vendido vermelho · Disponível verde ·
  Permutante roxo (unidade vendida em contrato todo PE, `ehPermuta`) ·
  Reservado amarelo (Reserva Técnica) · Proposta cinza · Vendido/Terceiros
  rosa. Sem Investidor/Permuta de serviço (classificação manual que a Silva
  Packer não usa). "Vendidas", "% vendido" e VGV = Vendido + Permutante (o
  mesmo estoque Vendida de antes). Filtro Situação do Quadro é estado próprio
  (`selectedSituacoes`), separado do status da tela Unidades. Botão **Valores**
  desligado por padrão (`quadro_espelho_mostrar_valores`, "1"/"0"): desligado
  = nenhum R$ no Quadro (célula, dica, VGV, cartão da Grade).
- **Maquete 3D do Quadro (23/10, piloto Palácio Elizabeth).** Terceira visão
  do Quadro (Espelho · **3D** · Grade). Estudo de massa gerado dos dados do
  Sienge, sem maquete do arquiteto: cada apartamento é um bloco do pavimento
  tingido pela situação; a sacada leva a cor forte. Geometria toda em
  `src/lib/torre-3d.ts` (trava `torre-3d.test.ts`): `CONFIG_PALACIO` (2 por
  andar, espelhados, sacadas encostadas no meio da frente; medidas estimadas
  pela planta), `andarEFinal` lê andar/final do nome (AP3001 → 30/"01"),
  `ordenarFinais` decide o lado (ajuste de lado só ali). Embasamento = os
  pavimentos abaixo do 1º andar de apartamentos. `torre-3d.tsx` (three.js via
  `next/dynamic`, só baixa ao abrir o 3D): clique abre o card da unidade
  (cliente só com dono, valor só com Valores ligado). Só apartamentos; vagas
  ficam na Torre. Outro empreendimento usa `CONFIG_PADRAO`.
- **Maquete detalhada (23/10, pedido do Edielson: "não ficar um pavimento reto
  sem janelas").** Torre pela **planta baixa tipo** (arquitetônico 1/50,
  mar/2022, "tipo 9º ao 42º", 34×): lâmina 32,5 × 10 m, final 01 à esquerda,
  sacada única de 14,1 × 3 m no meio da frente (dividida ao meio), núcleo de
  6,1 m saindo 4,3 m pelos fundos. Janelas uma a uma em
  `CONFIG_PALACIO.janelasTipo` (posição medida da quina; o final 02 é o
  espelho), desenhadas por `janelasDaUnidade` e instanciadas (clique na janela
  também abre a unidade). Pilastras de pastilha nas quinas, cinta a cada 10
  andares, coroamento. Base (`ConfigBase`, desenho em
  `src/components/torre-3d-predio.ts`): contorno tirado da planta do lazer,
  frente com lojas, toldos, friso
  ornamental, garagens com veneziana em arco e portal de vidro no eixo da
  torre; laterais só garagens; planta humanizada do lazer
  (`public/modelos/palacio-lazer.webp`) deitada na cobertura. Texturas
  desenhadas em canvas, sem arquivo. Pelas fotos da galeria do
  site (23/10): coroamento pela perspectiva da fachada (Edielson, 24/10: as
  duas cúpulas da foto aérea estavam erradas, e não há nada nos fundos) =
  torre branca no meio da frente, sobre a prumada das sacadas, subindo ~2
  pavimentos acima da platibanda com o logo (`/logo-icon.jpg`) na face da
  frente, e de cada lado dela uma abóbada escura (meia-cana com eixo
  frente-fundos) até a quina; guarda-corpo do lazer com pilaretes + vidro escuro + floreira na frente, e
  alambrado de 4 m na quadra (`ConfigBase.quadra`).
- **Medidas pelos projetos do Rodrigo (engenheiro, 23/10, WhatsApp):** cortes
  AA/BB e plantas térreo/mezanino/garagens 1–4 (1/75, mar/2022). Cotas:
  salas comerciais com mezanino 0,00–5,40 · garagens +5,40/+8,05/+10,70/
  +13,35 · lazer +16,00 · **7º e 8º "tipo diferenciado"** +21,04/+24,28 ·
  tipo 9º–42º, **3,24 m piso a piso** (42º a +134,44); casa de máquinas e
  reservatórios ~7 m acima da cobertura. **O Sienge numera do 1º:** AP101 = 7º
  pavimento do projeto, AP3602 = 42º (quadro espelho do Sienge, 23/10) — os
  andares do 3D e do card são os do Sienge. `CONFIG_PALACIO.cotaRef` = andar 1
  a +21,04 e `cotaDoAndar` conta dali. `primeiroAndar` (opcional) desenha sem
  situação andares do projeto que o Sienge não tenha; o Palácio não usa. Base em L de **60,24 × 22,7 m + 24 × 16 m** nos fundos (a
  quadra); a planta do lazer é **33,28 px/m** (a escala antiga, 18,55 pela
  quadra, deixava a base 1,8× maior). Torre a 35,9 m da divisa esquerda, com
  a frente a 3,3 m da Rua 2.950. PDFs fora do repositório (WhatsApp do
  Rodrigo e arquivos do projeto, `comercial/projetos-palacio/`).
- **Espelho ao lado do 3D, tela cheia e Ficha do contrato (23/10, Edielson).**
  No 3D, o painel da esquerda tem o "Espelho por pavimento" (andares do
  Sienge, decrescentes): clicar numa unidade seleciona e leva a câmera até
  ela (voo suave, cancelado se o usuário arrastar). Botão Home volta à vista
  inicial; **Tela cheia** usa a Fullscreen API no contêiner (sem ela, cobre
  a janela com `fixed inset-0`); Esc sai. Antes o botão com ícone de tela
  cheia só reposicionava a câmera. **Ficha do contrato**
  (`ficha-contrato.tsx`, da Leven, sem classificação): abre por "Ver
  contrato" no card do 3D e pelo clique na unidade no Espelho 2D e na Grade
  (só unidade com contrato ativo, o mais recente não cancelado). Mostra
  compradores, unidades do contrato com a parte de cada uma, posição
  financeira e condições de pagamento; cada condição expande nas parcelas
  reais do `/income` (casadas por `receivableBillId` do contrato, paga /
  atrasada / a vencer). Com Valores desligado todo R$ vira "R$ ••••".
- **3D para apresentação (23/10, Edielson).** (1) Ficha do contrato na tela
  cheia abre DENTRO dela (`DialogContent container=`; o portal no body fazia o
  navegador sair da tela cheia). (2) Unidade selecionada: as demais esmaecem
  para o tom da fachada, moldura amarela pulsando e etiqueta "1202 · 12º
  andar" presa ao prédio (posição projetada no laço). (3) Legenda do 3D é
  filtro clicável (estado local, vale na tela cheia, onde os filtros da página
  somem); filtrar limpa a seleção. (4) **Entorno** (ruas com nome, quadras,
  verde, areia, mar) do OpenStreetMap: `CONFIG_PALACIO.local` (Rua 2950 nº 255
  e Rua 2970, carimbo das plantas). O SERVIDOR baixa do Overpass uma vez
  (`/api/entorno-3d`, tabela `entorno_3d`; `?refazer=1` baixa de novo) e acha
  o lote pela rua: nº = metros desde a ponta da orla, lado = o da rua dos
  fundos (`localizarLote` em `entorno-osm.ts`, trava `entorno-osm.test.ts`).
  Errou a posição ao longo da rua → `local.ajusteX` (m). Leve: cada camada
  é uma malha, Lambert, sem sombra; nomes de rua deitados no asfalto a cada
  ~300 m (`torre-3d-entorno.ts`). O contêiner de nuvem do Claude não alcança o
  OSM: conferido só com cidade sintética.
  Na 1ª publicação (23/10) o mapa não apareceu e a tela não avisava: agora
  mostra "Carregando…"/"indisponível", o nome da rua casa qualquer grafia
  com o número (`Rua 2.950`, `Rua 2950 - Centro`; o ponto vai como `[.]`,
  nunca `\.`, que o Overpass recusa) e `/api/entorno-3d?chave=…&diag=1`
  devolve a última falha (etapa, erro, tentativa por servidor).
  **Praia e bússola (Edielson, 23/10, "o pessoal quer saber onde fica a
  praia"):** prédios só até `RAIO_PREDIOS` (900 m); ruas principais, verde,
  areia e mar até `RAIO_LONGE` (1,8 km); neblina de 1 a 2,1 km esconde a
  borda. Bússola N/S/L/O no canto (gira com a câmera; `norte` vem no dado
  do entorno). `VERSAO_ENTORNO` no dado: versão antiga no banco é servida
  na hora e refeita em segundo plano (a próxima abertura já vem nova); o
  cliente pede com `&v=` para não pegar a resposta antiga do navegador.
  A tela pergunta de novo a cada 20 s (até 10 min) enquanto a versão não é a
  atual e troca o mapa na cena na hora ("Atualizando o mapa da cidade…"); a
  bússola só existe com o dado novo (`norte`). Depois de uma falha o servidor
  espera 2 min para tentar de novo; a espera do fetch (200 s) tem de ser
  maior que o `timeout` da consulta Overpass (180 s).
  **Ver planta:** botão no card da unidade abre a planta humanizada do tipo
  (`CONFIG_PALACIO.planta`, imagem do site `SIL_ELI_PH_TIPO` em
  `public/modelos/palacio-planta-tipo.webp`), dentro da tela cheia. A imagem
  é o final 01; o 02 sai espelhado. Andares 1–2 do Sienge (7º e 8º
  diferenciados) mostram a planta tipo com aviso. Desde 24/10 o diálogo tem
  abas: **Planta** (imagem), **Tour 3D** (`planta-dollhouse.tsx`: a imagem
  vira o piso, as paredes vêm de `palacio-planta-tipo.paredes.json` gerado
  por `scripts/extrair-paredes-planta.py`, ambientes marcados em px em
  `CONFIG_PALACIO.planta.tour`, final 02 = maquete invertida em x) e
  **Fotos** (`planta-fotos.tsx`): ficam na tabela `plantas_fotos` do banco
  (chave = `local.chave`), gerenciadas na própria aba por qualquer usuário
  logado (enviar JPG/PNG/WebP até 8 MB, renomear, mover, apagar) via
  `/api/plantas/fotos`. Os 6 renders de `public/modelos/palacio-fotos/`
  entram UMA vez pelo `scripts/migrate.js` (só enquanto a sequência da
  tabela nunca foi usada); apagar tudo não faz o seed voltar.
  Planta de outro empreendimento: rodar o script, marcar os ambientes e
  cadastrar `planta.tour` na config dele; as fotos entram pela tela.
  **Valor e condições** (Edielson, 24/10; botão verde no card da unidade
  sem dono): modal com preço de tabela (`u.preco`), R$/m², condições de
  pagamento do empreendimento e fluxo (quando/quanto). Regras puras em
  `src/lib/condicoes-pagamento.ts` (trava `condicoes-pagamento.test.ts`):
  sinal + mensais até as chaves + balões anuais + chaves + saldo (calculado,
  fecha 100%) em N parcelas após as chaves; mês das chaves vem das condições
  salvas, senão de `ConfigTorre.entrega` ("2029-12" no Palácio), senão é
  estimado. Guardadas em `condicoes_pagamento` (chave = `local.chave` ou
  nome do Sienge em slug) via `/api/condicoes-pagamento`; qualquer um simula
  na tela, salva quem edita a tabela de preços (`TABELA_PRECOS_EMAILS`).
  "Copiar resumo" gera texto para WhatsApp/e-mail. Sem preço de tabela o
  modal avisa e manda cadastrar em Comercial › Tabela de preços.
  **Tabela comercial manual** (Edielson, 24/10; PDF do Guberto, diretor
  comercial): tabela `tabela_comercial` (chave = slug do nome do Sienge ou
  chave contida nele — `tabelaComercialPara`; unidade sem prefixo "AP" e
  só dígitos/letras — `nomeUnidade`, porque no Sienge da SP a unidade é
  "102"), JSON com `disponiveis` (unidades à venda),
  `precos` por unidade, `referencia` e `entrega`. Regra
  (`src/lib/tabela-comercial.ts`, trava `tabela-comercial.test.ts`): listada =
  Disponível; não listada e Disponível/Reservado/Proposta no Sienge = Vendido;
  Vendido/Permutante do Sienge ficam. Aplicada em `comercial-view.tsx`
  (Quadro, Espelho, 3D, contagens) e o preço do painel cai no da tabela
  comercial quando a unidade não tem preço. Edição na tela Tabela de preços
  (card âmbar + coluna "Tabela comercial", só editores), com "Aplicar preços
  à tabela de preços" (grava com histórico; desde 17/12/2026 só depois de uma janela
  de confirmação com unidade, preço atual, preço novo e diferença total, montada por
  `previaAplicacaoTabela`; "Cancelar" vem com o foco, Esc e clique fora fecham sem gravar,
  e "Confirmar e gravar" fica desabilitado enquanto grava. Pedido do Edielson depois de um
  clique de teste gravar 13 preços do Palácio em 16/12. NÃO voltar a gravar com um clique só).
  Seed único do Palácio em
  `scripts/dados/tabela-comercial-palacio-2026-10.json` pelo `migrate.js`
  (12 à venda: 102, 201, 301, 401, 402, 501, 502, 601, 602, 1202, 3102, 3202; **desde
  10/11/2026 são 11**, ver "Planilha de disponibilidade do comercial × painel").
  Condições reais da mesma tabela em `CONFIG_PALACIO.condicoes` (10% +
  saldo em 100×, entrega 2030-12) = referência do modal até alguém salvar.
  **Resumo** (Edielson, 26/10; botão de gráfico na barra, também na tela
  cheia, desligado por padrão): cards no topo (`resumo-3d.tsx`, números em
  `src/lib/resumo-vendas.ts`, trava `resumo-vendas.test.ts`): Unidades (%
  comercializadas), Vendidas, Disponíveis (estoque à tabela), Permuta, VGV
  vendido, Ticket médio e R$/m² vendido (com R$/m² da tabela). **VGV, ticket e
  m² só com situação "Vendido"** (permuta e vendido por terceiros ficam fora
  do R$, mas contam nas quantidades); só contratos com valor; m² só das que
  têm valor e área. Clicar em Vendidas/Disponíveis/Permuta liga o filtro da
  legenda. Os R$ aparecem independentemente do botão "Valores" (o Resumo é
  uma ação explícita do usuário).
  **Modo noite** (Edielson, 24/10, ideia do vídeo da AVVA): botão lua/sol na
  barra do 3D (vale na tela cheia; lembrado em `localStorage.quadro3d_noite`).
  À noite: céu `#060d1f`, hemisfério/sol azulados e fracos, fachada neutra
  escura, sacadas de vidro escuro e as JANELAS das unidades vendidas e
  permutadas (`temDono`) acesas em amarelo quente; as à venda apagadas. O
  vidro (`matVidroJ`) tem `emissive` branco × cor da instância
  (`onBeforeCompile` multiplica `totalEmissiveRadiance` por `vColor`) ×
  `emissiveMap` de "interior" (canvas: centro quente, bordas escuras,
  cortina), com `emissiveIntensity` 1,15 só à noite. Cada janela tem um
  fator determinístico (0,55–1; ~12 % apagadas, nunca a primeira da
  unidade; ~20 % em luz fria; porta da sacada × 0,55) para não virar bloco
  chapado (Edielson, 24/10: "parece lâmpada lá dentro" no vídeo da AVVA).
  À noite o render passa pelo `EffectComposer` com `UnrealBloomPass`
  (0,6 / 0,5 / limiar 0,7) + `OutputPass`; de dia é direto. `pintar()`
  cuida das duas versões; seleção/filtro continuam valendo.
  **Música de fundo** (Edielson, 24/10): `public/audio/quadro-3d-ambiente.mp3`
  ("Elegant Piano", leberch, Pixabay Content License — fonte e termos em
  `public/audio/LEIA-ME.md`). Toca em loop a 70% (faixa normalizada a -16 LUFS) ao entrar na tela cheia
  (navegador só libera áudio após um clique), para ao sair; botão de
  alto-falante liga/desliga a qualquer hora e grava a escolha em
  `localStorage.quadro3d_musica` (`off` = não entra sozinha). Aba escondida
  pausa e volta. Trocar a faixa = trocar o arquivo e o LEIA-ME. Em 11/11/2026 o
  degradê do volume (`fade`) ganhou piso em 0: o 1º quadro podia vir com a hora
  antes do início, o volume saía negativo, o navegador recusava e a música
  ficava muda naquela entrada. (5) **Andamento da obra** (anéis no
  rodapé do 3D): `/api/andamento-obra` relê a página do site
  (`local.site`) a cada 6 h e só aceita se achar as 9 etapas
  (`lerAndamentoDoHtml`, trava `andamento-obra.test.ts`); senão vale o
  gravado (tabela `andamento_obra`, partida = site em 23/10: 100/100/55/15/
  2/2/0/0/0). Edita à mão quem edita a Tabela de Preços (lápis no card).
- **Maquete do projeto no 3D: 135 Jardins (Edielson, 10/11/2026).** Pedido: "fazer a
  maquete do prédio" com o SketchUp que a Lilian mandou
  (`457_EM_3D_PRE EXECUTIVO_R01.skp`, estudo de 2019 do escritório de arquitetura;
  original, vistas e scripts em `OneDrive\SILVA PACKER\135 JARDINS\Maquete 3D\`).
  Diferente do Palácio (estudo de massa desenhado por código), aqui o prédio
  inteiro vem do arquivo.
  - **Conversão:** `py -I scripts/skp-para-maquete.py <arquivo.skp>
    public/modelos/135-jardins.m3d` (o nome da saída escolhe o `CONFIG` do script).
    Lê o .skp pelo `SketchUpAPI.dll` que vem com o Autodesk (não há SketchUp na
    máquina), tira paredes internas e cortinas, troca por caixa o que é pequeno e
    pesado (placa solar, chapa perfurada, arbusto) e corta cada componente
    `TIPO`/`DIFERENCIADO` no eixo da torre. 1,84 milhão de triângulos → 273 mil,
    1,2 MB (gzip por dentro; o navegador abre com `DecompressionStream`).
    **Triângulo sem área sai na conversão:** a normal zero dele vira pixel inválido
    e o bloom do modo noite deixava a tela preta (9.934 tirados).
  - **Formato e leitura:** `src/lib/modelo-3d.ts` (puro; trava
    `modelo-3d.test.ts`, que lê o arquivo publicado: 31 pavimentos × 2 lados = 62
    fatias, 3,24 m piso a piso, faixas sem buraco). Metros, origem no eixo da
    torre e na rua, frente (sacadas) em +z. `torre-3d-modelo.ts` baixa (uma vez
    por aba) e monta a geometria.
  - **No 3D:** `ConfigTorre.modelo` (`CONFIG_135` em `torre-3d.ts`). Com ele,
    `torre-3d.tsx` pula todo o desenho por código e põe a casca (base, lazer,
    topo, rua) e uma fatia por apartamento: o corpo multiplica a cor do projeto
    por um tom da situação, o vidro leva a cor da situação; à noite o vidro de
    quem tem dono acende pano a pano (cor por vértice, uniforme `uNoite`).
    Clique, card, espelho ao lado, filtro da legenda, resumo e tela cheia são os
    mesmos do Palácio; o mapa da cidade entrou em 11/11 (último item desta lista).
  - **Qual fatia é qual unidade:** andar pelo NÚMERO (`andarNoModelo`: "2802" →
    28º pavimento de apartamentos), porque o andar do cadastro do Sienge é o
    pavimento do projeto (101 = 10º, 3102 = 40º); lado por `ordenarFinais`.
    **Final 01 à esquerda e 02 à direita, olhando a frente: confirmado pelo
    Edielson em 11/11/2026** ("Sim, à esquerda"; a planta do site não numera os
    apartamentos; mesma convenção do Palácio). O lado se ajusta só em
    `ordemFinais` de `CONFIG_135`. "135 JARDINS - PERMUTA" (imóveis de outros
    prédios) não usa a maquete.
  - **Situação = a do Resumo** (Edielson, 10/11: "pegue as unidades que estão
    disponíveis dali"): o 3D recebe as unidades do Quadro, que já passam por
    ajuste manual > tabela comercial > Sienge. Em produção em 10/11: 101, 201,
    2802, 2901 e 2902 disponíveis.
  - Conferido local (Playwright, Chrome sem GPU): dia, noite, filtro, clique, card
    da 2802 ("37º andar · lado direito") e o Palácio igual a antes. 127 chamadas
    de desenho.
  - **Andamento da obra, planta e fotos, do site (Edielson, 11/11/2026: "Momento
    da obra: vamos pegar do site. E também as fotos da galeria").** A chave do
    banco é `135-jardins`: `obraDaConfig`/`obraDaChave` em `torre-3d.ts` devolvem
    a do mapa (`local`) ou, para empreendimento sem mapa, a de `ConfigTorre.obra`;
    é o que o 3D, o cartão de andamento, a aba Fotos, as condições e
    `/api/andamento-obra` usam (a chave é a mesma que as condições já usavam
    para "135 JARDINS").
    **Andamento:** mesma leitura do Palácio (`lerAndamentoDoHtml`; no 135 os
    anéis são `jet-circle-progress`, com o número em `data-value` e
    `data-to-value`, coberto no teste). Partida em `ANDAMENTO_INICIAL` = site em
    11/11: 100/100/100/100/96/94/65/63/0.
    **Planta:** `public/modelos/135-jardins-planta-tipo.webp` (do site,
    `135-IMG-PLH-TIPOS`): o pavimento inteiro, os dois apartamentos, frente
    embaixo; não espelha, e `planta.lados` diz no título qual é o da unidade
    ("este é o apartamento da direita").
    **Fotos:** as 25 da galeria do site, na ordem de lá, em
    `scripts/dados/fotos-135-jardins/` (`fotos.json` = arquivo + título). Carga
    única do `migrate.js` em `plantas_fotos` (marca `fotos-135-jardins-2026-11-11`
    em `ajustes_aplicados`, com os ids criados); fica DEPOIS do seed do Palácio,
    que só roda com a sequência da tabela intocada. Depois quem manda é a aba
    (renomear, mover, apagar). `planta-fotos.tsx` ganhou `min-w-0`: com 25
    miniaturas a fila alargava o diálogo e jogava a foto grande para fora.
    Conferido local: andamento "site · 11/11/2026" com os 9 números, planta da
    2802 e as 25 fotos carregadas; migração rodada duas vezes sem duplicar.
    O cartão de andamento some ao trocar de prédio até chegar o dele (mostrava
    por um instante os números do anterior).
  - **Mapa da cidade no 135 Jardins e mar refeito nos dois mapas (Edielson,
    11/11/2026: "um mapa da cidade de uma forma igual à que foi feita com o
    Palácio, que fique uma coisa leve [...] que fique bonito").**
    **Onde fica:** esquina da Rua 3420 com a Av. Brasil, do lado do mar da
    avenida e a leste da 3420 (fundos para a Rua 3500). A frente (sacadas) olha
    para a Rua 3420, a OESTE, e o lazer fica do lado da Av. Brasil. Tirado do
    terreno que veio no SketchUp (rua na frente, avenida em diagonal à direita,
    rua 47 m atrás = a 3500, que no mapa fica a 54 m) e das vistas aéreas da
    galeria do site; o SketchUp não tem norte gravado. `CONFIG_135.local`.
    **Lote pela esquina:** a 3420 curva perto da orla, e a régua do Palácio
    ("número = metros em linha reta desde a ponta") erra 39 m. `LocalEntorno`
    ganhou `esquina: { rua, distancia }` (a origem fica a `distancia` m do
    cruzamento, andando pela rua da frente para o lado do mar, acompanhando as
    curvas; aqui 30 m) e `lote: { x0, x1, fundo }` (caixa do lote de onde saem
    os prédios do mapa; o padrão é o do Palácio). `localizarPelaEsquina` em
    `entorno-osm.ts`.
    **Na maquete do projeto:** `ModeloTorre.zRua` (12,1 m) é o eixo da rua da
    frente, onde o mapa encosta. O conversor passou a gravar o terreno desenhado
    pelo arquiteto em faixa própria (`terreno` no cabeçalho do .m3d) e o y = 0 na
    calçada: o 3D mostra esse terreno só enquanto o mapa não chega e esconde
    quando chega. O carregador do mapa (`carregarMapa` em `torre-3d.tsx`) serve
    aos dois caminhos (estudo de massa e maquete do projeto).
    **Mar refeito (versão 3 do mapa, vale para o Palácio também):** até a
    versão 2 o mar era uma faixa de 3 km à direita de cada trecho da costa. Com
    a ilha, a ponta da Barra Sul e a foz do rio, as faixas passavam por cima da
    cidade (o 135 ficava inteiro no azul; o Palácio tinha riscos azuis). Agora
    `marDaCosta`: grade de 20 m, as células cortadas pela costa viram muro e a
    água se espalha a partir de pontos logo à direita da costa, dentro do raio
    da consulta; sai em retângulos + uma faixa exata de 48 m junto à costa.
    Costa aberta é prolongada reta para fora do raio; se a água alcançar um
    ponto que é terra (costa com buraco), fica só a faixa. **A areia nunca tinha
    aparecido:** a Praia Central é uma relação (multipolígono) e a consulta só
    pedia ways; agora pede `relation["natural"~"beach|sand|water"]` com
    `out geom` e junta os trechos em anéis. Trava: `entorno-osm.test.ts` (ilha,
    rio, canal estreito, costa curta, costa contraditória, praia em dois trechos).
    **Mapas prontos no deploy:** `scripts/dados/entorno/<chave>.json` (135 e
    Palácio, versão 3, gerados no servidor local). O `migrate.js` grava em
    `entorno_3d` só se o banco não tem o mapa ou tem versão menor. Motivo: os
    servidores do Overpass estavam sobrecarregados em 11/11 (502/429/504; o
    servidor local levou 9 min). Ao subir `VERSAO_ENTORNO`, gerar de novo esses
    arquivos (abrir o 3D no local e copiar `dados` da tabela) ou apagá-los.
    Conferido local: prédio assentado na esquina, ruas com nome, praia, mar e
    bússola (norte à esquerda de quem olha a frente), de dia e à noite; 191
    chamadas de desenho e 344 mil triângulos com o mapa. A foto aérea no chão
    entrou no mesmo dia (item seguinte); a malha 3D do Google foi só conversada.
  - **Foto aérea no chão do mapa (Edielson, 11/11/2026: "Sim, testar" e, vendo
    as quatro versões do teste, "B, foto recente").**
    **DESLIGADA em produção no mesmo dia.** Depois de testar no ar, o Edielson
    reprovou: "não foi isso que eu imaginava. Eu imaginei que iriam aparecer
    realmente os prédios ali, reais da cidade, e aparece só uma foto achatada
    [...] Fica muito feio. Os blocos estão melhores". A variável
    `ARCGIS_API_KEY` saiu do serviço `spapi` no EasyPanel (o botão some sem
    ela); o código e a trava ficaram no repositório, dormindo, e a chave segue
    no `.env.local` e na conta da Esri (vence em 11/11/2027). NÃO religar sem
    pedido dele. O que ele imaginava é a cidade em 3D de verdade (a malha
    fotorrealista do Google), que não está feita. O resto deste item descreve
    como a foto funciona, para o caso de voltar. Botão do satélite na barra
    do 3D (vale na tela cheia; desligado por padrão; lembrado em
    `localStorage.quadro3d_foto`), nos prédios com mapa (135 Jardins e Palácio).
    Ligado, o chão em 900 m em volta do lote vira a imagem de satélite recente
    (World Imagery da Esri) na terra e na areia. O MAR continua o desenhado do
    mapa (na foto ele vem com nuvem e água escura) e os vizinhos continuam
    blocos. O mapa desenhado segue sendo a vista normal: a foto ganha vista do
    alto; de perto do prédio aparece como manchas entre os blocos.
    **Licença, por que é ao vivo e tem chave:** a imagem da Esri pede conta e
    chave (ArcGIS Location Platform, location.arcgis.com, permissão Location
    services > Basemaps; 2 milhões de tiles grátis por mês, cada foto gasta ~50)
    e não pode ir guardada no repositório. O navegador pede os tiles do zoom 17
    a `/api/foto-aerea/z/y/x`; o servidor confere a sessão e a região (`bbox` dos
    prédios com mapa, `tileNaArea`), busca na Esri com **`ARCGIS_API_KEY`** e
    repassa (nada guardado no servidor; o navegador guarda 1 dia). **Sem a
    variável o botão não aparece** (`/api/foto-aerea` → `disponivel`).
    `/api/foto-aerea?diag=1` diz se a chave é aceita pela conta (`conta.ok`) e
    se um tile de teste veio (`teste.ok`). Vale o `conta.ok`: em 11/11 o serviço
    de imagens devolveu tile até com token inventado (só recusa quando não vem
    token nenhum), então tile chegando não prova chave boa. A chave vence (até
    1 ano): se a Esri recusar, a tela avisa "Foto aérea indisponível agora" e
    volta sozinha ao mapa desenhado. NÃO usar o endereço sem chave da Esri nem
    embutir a imagem.
    **Montagem** (`torre-3d-foto.ts`): mosaico dos tiles → gira para o
    referencial da rua (`gradeDaFoto` em `src/lib/foto-aerea.ts`, trava
    `foto-aerea.test.ts`: lote no centro, erro abaixo de 1 pixel até a borda,
    sem espelhar, tiles só do círculo, ~50 por foto) → o mar sai pelos polígonos
    do mapa → borda redonda em degradê → uma textura de 2048 px numa chapa só
    (`foto` do `montarEntorno`, por cima do chão e por baixo dos nomes de rua).
    Crédito exigido pela Esri (`CREDITO_FOTO`) entra na linha do © OpenStreetMap,
    com fundo para ficar legível.
    **Blocos dos vizinhos com a foto ligada (Edielson, 11/11/2026, vendo a
    1ª versão no ar: "um sobrepondo o outro [...] ficou esquisito").** Brancos,
    por cima da foto, os blocos tapavam a cidade que a própria foto mostra.
    Agora cada bloco recebe a foto do lugar onde está: o telhado inteiro e a
    parede em 55 % (`PAREDE_FOTO`), mais escura (`TOM_PAREDE`), para o volume
    continuar se lendo; na borda da foto e sobre o mar (onde ela é
    transparente) o bloco volta à cor do mapa. `prepararParaFoto` e
    `materialDosBlocosComFoto` em `torre-3d-entorno.ts`, `uvDaFoto` em
    `foto-aerea.ts` (trava no mesmo teste). Com a foto desligada os blocos são
    os do mapa, como antes. NÃO voltar aos blocos brancos sobre a foto. A
    alternativa "sem blocos, só a foto no chão" foi mostrada a ele na mesma
    comparação (`teste-foto-aerea\blocos\comparacao-blocos.jpg`).
    Conferido local nos dois prédios com a chave SIMULADA no navegador de teste
    (as respostas de `/api/foto-aerea` trocadas por tiles baixados uma vez, só
    para o teste): 49 tiles e 0,81 MB no 135, 51 tiles e 0,97 MB no Palácio,
    foto alinhada com ruas e praia, de dia e à noite, desligar volta ao mapa,
    religar não baixa de novo, falha simulada avisa e desliga; sem chave, botão
    ausente e rota em 503 (400 fora da região ou em outro zoom).
    **Chave criada pelo Edielson em 11/11/2026 e no ar no mesmo dia:** conta da
    DT no ArcGIS Location Platform (portal `dtconsultorias.maps.arcgis.com`,
    cobrança "pay-as-you-go" desligada), item "SPAPI foto aerea", chave de API
    com o privilégio Mapas Base, sem URL de referência, **vence em 11/11/2027**
    (renovar antes: gerar outra no mesmo item, trocar `ARCGIS_API_KEY` no
    EasyPanel e publicar). Com a chave real: local, 49 tiles com 200 e a foto
    na cena; produção, `diag` com `conta.ok` e `teste.ok`, botão na barra, 49
    tiles com 200 (786 kB) e foto na cena em menos de 1 s, mar igual ao do mapa
    com a foto ligada e desligada, sem tremor entre as camadas. A tela de
    produção foi conferida por medida dentro da página, não por imagem (a
    captura de tela do Chrome falha). O teste de 11/11 comparou também a ortofoto do Estado
    (2010–2012, dado público) e a foto inteira com o mar; material em
    `OneDrive\SILVA PACKER\135 JARDINS\Maquete 3D\teste-foto-aerea\`.
- **Tabela de Preços (23/10, da Leven).** `/comercial/tabela-precos`
  (`tabela-precos-view.tsx`): preço de tabela por unidade cadastrado no painel
  (não no Sienge), reajuste em lote por %, valor fixo ou CUB (calculado no
  servidor, `/api/tabela-precos/reajuste`) e histórico. Regras em
  `src/lib/tabela-precos.ts` (trava `tabela-precos.test.ts`). Tabelas
  `tabela_precos_unidades` e `tabela_precos_historico` nascem na 1ª chamada
  (`ensureTabelaPrecos` em `db.ts`); toda gravação passa por `gravarPrecos`
  (preço + histórico na mesma transação). **Quem edita:** só quem está em
  `TABELA_PRECOS_EMAILS` (senão `RESERVA_UNIDADE_EMAILS`; sem as duas,
  ninguém). Desde 09/11/2026: Edielson, `admin@silvapacker.com.br` e o Carlos
  Humberto (`carloshumberto@silvapacker.com.br`); administradores do Portal
  também editam (ver "Administradores editam"). Com Valores ligado, o Quadro e o 3D mostram o preço de
  tabela nas unidades sem venda.
- **Escopo do Comercial na Silva Packer (Edielson, 23/10): só visualização.**
  Nada de reserva nem de proposta/contrato pelo painel (diferente da Leven):
  o painel mostra o que já está vendido (com a ficha do contrato) e o que
  está disponível. A única coisa que se edita é a Tabela de Preços (preços e
  reajustes), que fica no banco do painel e não escreve no Sienge.
- **Suprimentos removido deste app (Edielson, 22/10):** aqui ficam só Financeiro
  e Comercial. Telas `/suprimentos/*` apagadas e redirecionadas ao Dashboard
  (`next.config.mjs`); as rotas `/api/sienge/purchase-*` e
  `/api/arrival-confirmations` continuam no código.

## Painel Executivo CP/CR — tela única e interação Power BI (Edielson, 06/11/2026)

Motivo: Carlos Humberto (Silva Packer) passa a usar o painel todo dia e vem de anos no
Power BI "CONTAS À PAGAR" (anos e meses em botões, clique na empresa filtra tudo).

- **Padrão visual Silva Packer** (mesmo do Portal, GED, Metas e Pedidos): `slate` virou
  cinza quente em `tailwind.config.ts`, fundo papel/tinta/bordas em `globals.css`
  (`--background 0 25% 98%`, `--border 348 20% 91%`), títulos 600/-0.02em. Carmim
  (`primary`) só para estado ativo (chip, pílula, card filtrado). Vale no app todo.
- **Abas CP/CR** (`a-pagar`, `pagas`, `atrasadas`, `a-receber`, `recebidas`,
  `inadimplencia`) ocupam exatamente a janela: raiz `md:h-[calc(100vh-7rem)]`
  (header 64 px + padding 48 px), gráficos em `flex-1 min-h-0` com
  `ResponsiveContainer height="100%"`. Sem barra de rolagem a 100% de zoom com a
  sidebar aberta (1920×~950). Nada de altura fixa nos gráficos dessas abas.
- **Cards**: borda fina, sem sombra/ícone, ponto de estado; valor em
  `text-[clamp(1rem,1.15vw,1.5rem)] whitespace-nowrap` — nunca `truncate`.
  Grade `grid-cols-2 md:grid-cols-3 2xl:grid-cols-N` (N = nº de cards; mapa `colsXl`).
- **Período em botões** (`isCpCrTab`): anos de `availableYears` e os 12 meses
  (`MONTH_OPTIONS`; mês sem dado fica esmaecido) e os trimestres 1T–4T (`TRIMESTRES`,
  pedido do Edielson em 06/11). **Cada clique marca ou desmarca, acumulando** (Edielson:
  "vai clicando, vai selecionando; clica de novo, tira"), sem Ctrl. **"Todos" alterna**:
  marca todos, e o clique seguinte desmarca todos; nenhum marcado = sem filtro (mostra
  tudo), e o "Todos" fica aceso nos dois estados. Desmarcar o último ano visível zera
  o filtro de ano (= todos). Os dropdowns Anos/Meses continuam só nas demais abas
  (Geral, Saldos, Resumo, DRE…). Mesmo estado `selectedYears`/`selectedMonths`.
- **Filtro cruzado**: `drillCompany` (clique na barra de "Por Empresa") entra em
  `applyFilters`, `filtrarPagas`/`filtrarRecebidas`; os gráficos usam variantes
  `{ semDrill }` (Por Empresa mostra todas as barras, a clicada em cor cheia) e
  `{ semMes }` / `itemsPagasSemMes` + `matchesPaymentYearOnly` (Evolução Mensal mostra
  os 12 meses, o escolhido em cor cheia, os outros em `dimBar`). KPIs e tabelas
  continuam saindo de `filteredX` — as fórmulas validadas não mudaram.
- Cards "Vence Hoje/7/15/30" ligam `selectedDuePeriods`; o total limpa.
  Detalhamentos (Credores/Clientes, Atrasadas, Inadimplentes) abrem em `Dialog`
  (`semFechar`, o card tem o próprio X) em vez de empurrar a tela.
- **Demais abas (06/11, "Geral também"):** a raiz do painel é sempre
  `flex flex-col md:h-[calc(100vh-7rem)]`. **Geral**: 6 cards + Fluxo de Caixa
  (`flex-1`) + 3 cards de insight cabem na janela. **Orçamento**: CUB e totais numa
  linha de 6 cards; a tabela rola dentro do card se precisar. **DRE, Saldos, Resumo,
  Indicadores, Comparativo e Calendários**: moldura fixa (cabeçalho, seções e
  filtros não saem do lugar) e o conteúdo rola dentro de `flex-1 min-h-0
  overflow-y-auto` — tabelas longas não cabem numa tela, então a rolagem é interna,
  nunca da página. Cards dessas abas usam `CardPainel` (fim do arquivo).
- **Visual minimalista em TODAS as abas (Edielson, 06/11, "pode fazer em todas"):**
  DRE (`dre-tab.tsx`), Saldos, Resumo, Indicadores (`indicadores/*`), Comparativo
  (`comparativo-tab.tsx`) e Calendários (`calendario-*-tab.tsx`) seguem o mesmo padrão:
  card branco com borda fina e sem sombra, sem degradê, sem card colorido (a cor vai
  para o ponto antes do rótulo e, quando faz sentido, para o valor), cabeçalho de tabela
  claro (`bg-slate-50 dark:bg-slate-800`, texto cinza em caixa alta — nunca o escuro
  `bg-slate-800 text-slate-100`), seletores ativos em carmim. Tela de carregamento idem.
  Ao criar card novo no painel, use `CardPainel` ou copie essas classes.
- **Modo escuro neutro (Edielson, 06/11: "esse meio marrom não está bonito"):** o `slate`
  quente vale só nos tons 50–200 (papel); de 300 para cima é cinza neutro (zinc), com
  950 = `#111113` ("um preto, mas não absoluto"). Tokens `.dark` em `globals.css` são
  neutros (`--background 240 6% 7%`). Contraste mínimo 4,5:1 em todo texto, nos dois
  temas: pílula ativa no escuro tem texto branco (`dark:text-white`), pílula inativa é
  `text-slate-600 dark:text-slate-400`, chip "fraco" é `text-slate-500 dark:text-slate-400`,
  eixos dos gráficos usam `chartColors.mutedText`. Há uma auditoria por JS (razão de
  contraste de cada texto contra o fundo) — rodar nos dois temas antes de subir mudança
  de cor; nenhum elemento abaixo de 4,5:1 em 06/11.
- Rodar local: `.env.local` (gerado do env do serviço `spapi` no EasyPanel, com banco
  Docker `spapi-sp-db` na porta 5447 e login `admin-local`); `node scripts/migrate.js`
  com `DATABASE_URL` exportada. Primeira carga puxa 10 anos do Sienge (~3 min).

## Extrato do credor e do cliente, nas listas e nos calendários (Edielson, 16/12/2026)

- Pedido: ter no painel da Silva Packer o extrato que mostra, de um credor ou de um
  cliente, tudo o que foi lançado, o que já foi pago, o que falta e o que venceu.
- **Onde abre:** botão "Extrato" em cada linha do detalhamento (A Pagar, Pagas, A Receber,
  Recebidas), de Contas em Atraso e de Inadimplência no Painel Executivo; ícone ao lado do
  nome nas páginas de contas (`contas-table.tsx`); clique no nome nos dois Calendários.
  Movimento bancário avulso (`originId "BM"`) não é título e não tem botão.
- `payment-detail-modal.tsx` = extrato do credor (todas as parcelas de todos os títulos).
  `receipt-detail-modal.tsx` = extrato do cliente, um contrato por vez (contrato = `billId`;
  contratos da mesma unidade aparecem com "nº <título>"). O extrato é sempre do histórico
  inteiro, não só do que está filtrado na aba, com os cortes de base da aba (modo Holding ou
  Silva Packer, títulos excluídos, não consistidos). No do cliente, aluguel entra e `TRAN`
  já baixada não.
- **Homônimos somados:** o Sienge tem credor com vários cadastros de mesmo nome. O extrato
  junta todos (`historicoDoGrupo`, `src/lib/extrato-historico.ts`), como a linha da lista já
  fazia, e avisa "Soma N cadastros com este nome no Sienge".

### NAO ALTERAR sem pedido explicito do usuario:

- **Já pago = `netAmount` das baixas**, igual a Contas Pagas e Recebidas; estorno (negativo)
  abate. Operação sem dinheiro (substituição, cancelamento, abatimento, devolução, por bens,
  permuta) fica fora dos totais (`ehOperacaoSemCaixa`, `src/lib/extrato-baixas.ts`).
- Recebimento sem movimento no banco fica fora do "já pago" e aparece à parte. Parcela
  quitada só com desconto fica fora dos totais, com aviso na tela.
- **Permuta em aberto fica fora** do valor do contrato, do em aberto e do vencido, com aviso
  na tela: mesma regra das abas A Receber e Inadimplência do Painel (`ehCondicaoPermuta`); as
  páginas avulsas de contas ainda listam e somam a permuta. Na Holding,
  onde essas abas contam a permuta, o extrato também conta.
- "REAL" não é índice de correção: não aparece como tal no contrato.
- **Filtro de anos só com ano que tem dado** (`availableYears`; `src/lib/anos-com-dado.ts`,
  `anosDoAPagar`, `anosDoAReceber`), pelas mesmas listas da aba e do modo: Pagas, Recebidas,
  Atrasadas, Inadimplência e Resumo, do primeiro ano com dado até o atual; A Pagar e A
  Receber, do atual até o último com parcela em aberto (teto de 5 e de 15 anos). O DRE
  continua com os 10 anos anteriores e o atual. Os totais de cada seleção não mudam,
  menos o Geral a Pagar e a Estimativa de Saídas no caso abaixo. O "Todos"
  segue valendo para todos os anos marcados ou nenhum: como a lista ficou mais
  curta, marcar um a um todos os anos que aparecem no A Pagar acende o "Todos", e aí o
  Geral a Pagar soma tudo em aberto, inclusive atrasadas de anos anteriores. Nas
  abas que olham para trás, o "Todos" marca os 11 anos mesmo que a aba mostre menos, porque
  a seleção vale para o grupo (Atrasadas → Pagas não pode perder os anos mais antigos).
- Trava: `npx tsx src/__tests__/<nome>.test.ts` para `extrato-credor`, `extrato-cliente`,
  `extrato-baixas`, `extrato-historico`, `anos-com-dado`, `a-pagar-regra` e `a-receber-regra`.
- Conferido no local, com cópia dos dados de 03/12/2026: os totais das abas ficaram iguais
  antes e depois, nos dois modos, e os extratos bateram com as parcelas da base.

## Entra direto no Painel Executivo, com o menu recolhido (Edielson, 10/11/2026)

- Pedido: "para ficar mais fácil para o Carlos Humberto, eu quero que, ao abrir o sistema,
  o sidebar venha fechado e já com o painel executivo selecionado. Já entre direto no
  painel executivo."
- `PAGINA_INICIAL` em `src/lib/pagina-inicial.ts` = `/financeiro/painel-executivo`. É
  para onde vão a raiz (`src/app/page.tsx`), o `/login` com sessão aberta, o login por
  senha e por Google (`login-form.tsx`) e a chegada pelo Portal (`sso/portal/portal-sso.tsx`).
  Até 10/11 era `/dashboard`, que continua no menu. Mudar o destino = mudar só a constante.
- O menu lateral nasce recolhido (`useState(true)` em `sidebar.tsx`, 72 px em vez de
  260 px); a seta do topo abre e fecha, e a escolha vale até recarregar a página (não é
  gravada). Com ele recolhido a área útil ganha 188 px.
- Local: depois do login cai em `/financeiro/painel-executivo` com o menu a 72 px; a raiz
  e o `/login` com sessão levam ao mesmo lugar. A chegada pelo Portal usa a mesma
  constante, mas não foi exercitada no local (precisa do bilhete do Portal).

## Painel Executivo abre direto com o que já carregou (Edielson, 09/11/2026)

- Pedido: "toda vez que clica no painel executivo, ele fica carregando". Cada abertura
  baixava e lia de novo ~350 MB de JSON do cache do painel (CP 137 MB, CR 63 MB, movimentos
  bancários avulsos 10 MB e todos, p/ DRE, 137 MB) e o navegador travava.
- **Na tela** (`cachePainel` no topo de `executive-dashboard.tsx`): os dados ficam na
  memória da aba. Voltar ao Painel abre na hora, sem a tela "Carregando" (0,7 s local), e em
  segundo plano cada pedido vai com `?versao=<cachedAt>` (era `?desde=`): o servidor responde
  `{ naoMudou: true }` (0 kB) ou o dado novo, e só o que mudou é baixado (rotina diária ou
  "Atualizar" de outra pessoa). Só vale depois da carga principal completa (CP + avulsos +
  CR). "Atualizar" continua indo ao Sienge. (F5 e aba nova: ver "Nunca esperar" abaixo.)
- **No servidor** (`responderDoCacheSienge` em `src/lib/cache-sienge-resposta.ts`,
  `getCacheCachedAt`/`getCacheTextoDados` em `db.ts`, texto em `cache-texto.ts`, trava
  `cache-texto.test.ts`): outcome, income e bank-movements devolvem o `data::text` do
  PostgreSQL com o `cachedAt` acrescentado no texto (sem JSON.parse/stringify no Node) e
  **em gzip**: o Next NÃO comprime as rotas de API em produção (conferido 09/11: até o
  `/api/indicadores` saía cru) e a 1ª carga baixava ~400 MB (30 s por pedido). gzip nível 6:
  CP 144 → 6,6 MB, CR 66 → 1,5 MB, avulsos 11 → 0,4 MB; local CP 3,5 s → 0,8 s. O gzip fica
  na memória do servidor por versão do cache (até 12 chaves): só comprime de novo quando o
  cache muda. Mesmo JSON de antes.
- Conferido local: Visão Geral idêntica (100 linhas) entre a volta pela memória e uma
  carga completa; com o CR mudado no banco, só ele foi baixado de novo (66 MB).
- **Nunca esperar, nem na 1ª abertura (Edielson, 09/11: "o Carlos Humberto [...] não gosta
  de ver as coisas demorar"):** em produção a 1ª abertura depois de cada mudança do cache
  levava ~30 s (servidor lendo e comprimindo na hora).
  - **gzip pronto antes do pedido** (`prepararCachePainel`): as 4 chaves do Painel
    (`chavesDoPainel`) são lidas e comprimidas uma de cada vez ao subir o servidor
    (`src/instrumentation.ts`, 15 s depois; `experimental.instrumentationHook` no
    `next.config.mjs`), depois da rotina diária e do `atualizar_cache` do MCP
    (`prepararPainelDepoisDaRotina`, em segundo plano) e no "Atualizar" (a resposta do
    "Atualizar" agora sai do cache recém-gravado, em gzip). Local: 7,9 s ao subir. A memória
    fica em `globalThis` porque o Next empacota o instrumentation e as rotas separados.
  - **Navegador guarda no disco:** a URL normal vai com `ETag = cachedAt` e
    `Cache-Control: private, no-cache`; aba nova ou F5 → `If-None-Match` → **304** sem corpo.
    Na mesma aba o Painel pergunta com `?versao=` (`{naoMudou}` ou `{mudou}` → aí pede a URL
    normal, mantendo uma entrada só por base no disco). `?desde=` ficou para abas abertas antes
    (mudou → dado inteiro, como antes). O navegador embutido do Claude não guarda respostas de
    6–9 MB (só as menores); Chrome desktop guarda.
  - **Rotina diária grava as chaves do Painel** (`periodosDoPainel` em
    `src/lib/painel-periodos.ts`, uma fonte só para tela, rotina e servidor): o CR era gravado
    até 2031 e o Painel lê até 2041 — o CR do Painel só se renovava no "Atualizar" ou ao vencer
    (7 dias, aí ia ao Sienge na hora). Agora grava o CR do Painel e DEPOIS o do MCP
    (`REFRESH_START..REFRESH_END`; o MCP pega "o mais recente que cobre" e não muda de número),
    e em segundo plano os movimentos bancários todos (`all:`, DRE e tarifas das Pagas).
  - **Badge "Contas Vencidas" do menu** (`/api/sienge/outcome/vencidas`,
    `contarParcelasComSaldoNoCache` em `db.ts`): contado no PostgreSQL sobre o cache do Painel
    (~0,7 s, guardado por versão). Antes o menu ia ao Sienge todo dia buscar o CP do ano até
    hoje (chave nova por dia, 35 MB, sem limpeza). Mesma regra: vencimento no ano até hoje
    inclusive e saldo > 0 (local 09/11: 394 nos dois).
  - A rotina do GitHub (`0 9 * * *` = 06:00) tem rodado entre 12h30 e 14h no horário de
    Brasília (atraso do agendador do GitHub).

## Conferência com o Power BI "FINANCEIRO GERAL", quadro a quadro (Edielson, 07/11/2026)

- Motivo: o Carlos Humberto vem do Power BI; painel e BI têm de bater em cada quadro.
- O BI é um projeto **.pbip** (texto, dá para ler sem abrir o Power BI):
  `C:/Users/Desktop/OneDrive - DTCONSULTORIAS/SILVA PACKER/PBIX/FINAIS/FINANCEIRO/FINANCEIRO GERAL.pbip`.
  Medidas em `FINANCEIRO GERAL.SemanticModel/definition/tables/MEDIDAS.tmdl`, consulta M de
  cada tabela no próprio `.tmdl` (ex.: `f_RECEBER.tmdl`), visuais e filtros de página em
  `FINANCEIRO GERAL.Report/definition/pages/<id>/visuals/*/visual.json`. Histórico do BI em
  `CONTEXTO_FINANCEIRO_GERAL.md` na mesma pasta.
- **Contas a Receber › Total a Receber — conferido 07/11 (1º quadro):** card, "Por Empresa"
  e "Evolução Mensal" = medida `Total a Receber Futuro`. Regra única em
  `src/lib/a-receber-regra.ts` (trava `a-receber-regra.test.ts`): saldo corrigido > 0,
  vencimento ≥ hoje, condição ≠ Permuta e **aluguel sai pela CATEGORIA 10513/10514**, não
  pelo tipo de documento. Antes saía por "Contrato de Locação": +R$ 2.000,00 (acordo Bigliardi,
  doc CONTRATO, categoria 10514) e −R$ 108,08 (ressarcimento de IPTU em doc "Locação Não
  Contábil", categoria 2090111) na Silva Packer Construtora. Depois: 2026 = R$ 7.635.160,05,
  as 11 empresas e nov/dez iguais ao BI. "Contrato de Locação…" que não é aluguel não é cortado
  pelo filtro Tipo Doc (`ignoraFiltroTipoDoc`; o tipo não aparece no filtro do CR). Vale no
  card, gráficos, Calendário de Recebimentos e coluna A Receber do Resumo. **Modo Holding não
  muda** (lá o A Receber é o aluguel). DRE e Comparativo continuam em `consistentIncome`
  (regra antiga, com o corte de "Contrato de Locação").
- **Contas a Receber › Inadimplência — conferido 07/11 (2º quadro):** medidas `Total Vencidas`
  e `% Atrasada` do BI. Mesma lib (`entraNasVencidas`, `entraNaCarteiraAberta`): vencida
  (vencimento < hoje), saldo corrigido > 0, sem Permuta, **COM aluguel** (no BI a exclusão por
  categoria está comentada) e **SEM multa e juros**. % Atrasada = vencidas ÷ carteira em aberto
  (a vencer + vencido, com aluguel, sem Permuta). 2026: R$ 2.544.304,20 e 23,59 %, iguais ao BI.
  Cards fora da Holding: Total Vencidas · % Atrasada · **Com multa e juros** (a soma antiga,
  multa 2 % + juros 1 % a.m., que bate com a "Posição de Inadimplência" do Sienge — validada
  em 08/05/2026, fica como card à parte) · Empresas · Clientes. Gráficos = saldo sem encargo;
  a tabela de inadimplentes continua com Acréscimo e a coluna virou "Total c/ multa e juros".
  O card Inadimplência do **Geral** usa o mesmo % e o Total Vencidas. Filtro Tipo Doc não corta
  "Contrato de Locação…" no CR (o tipo não aparece nele). Holding: cards e regra antigos.
- Diferenças do BI que o painel NÃO copiou: o BI soma `correctedBalanceAmount` sem tirar
  desconto (o painel tira `discountAmount`; em 07/11 nenhuma parcela aberta tinha desconto),
  a consulta do BI corta o `billId` 437 de qualquer empresa (gambiarra; nada em aberto) e o
  BI não tira documento de PREVISÃO (o painel tira; nada em aberto em 07/11).
- **Contas a Receber › Contas Recebidas — conferido 07/11 (3º quadro, Faturamento):** medida
  `Total Recebido` = Líquido por data da baixa de um Excel exportado do Sienge
  (`SILVA PACKER/RECEBER/relatorio.xlsx`, tabela `f_RECEBIDAS_CSV`), tirando todo documento
  cujo "<tipo>.<número>" contém "TRAN", **sem filtro de aluguel** e sem a Holding (filtro da
  página). Painel fora da Holding (`incomeRecebidas` + `ehDocumentoTransferencia` na mesma
  lib): base `incomeBaseReceber` (COM aluguel) + movimentos bancários avulsos só das empresas
  do modo (antes os da Holding vazavam no modo Silva Packer: R$ 7.004.390,25 em 2026), menos
  TRAN. Antes: Silva Packer Construtora −R$ 2.061.173,62 (aluguel −2.461.173,62, repasse TRAN
  da Holding +400.000) e Sul Brasil +R$ 663.381,21 (aluguel −717.019,82, resgate de aplicação
  TRAN +1.380.401,03); as outras 10 já batiam. Depois: 2026 = **R$ 62.444.306,50** e 2025 =
  R$ 86.965.479,17, iguais ao BI nas 12 empresas e mês a mês. A aba **Resumo** (Total
  Recebido e Lucro Realizado) usa a mesma lista e acompanhou. Holding: regra antiga.
- Página CONTAS À RECEBER do BI fechada. O que sobra nela são cards que o painel não tem:
  `Fat. ano anterior:` + YoY (Total Recebido de 01/01 até hoje no ano anterior) e
  `Saldo Estimado Entradas 2` (= A Receber Futuro + Vencidas, ambos já iguais).
- **Contas a Pagar › A Pagar — conferido 07/11 (página CONTAS À PAGAR do BI,
  `9b648ba73a754ca52976`, 1º quadro):** card `À Pagar sem prev CARD.` = `Geral a Pagar
  Ajustado` − `Contas Atrasadas` sobre `f_PAGAR` (/outcome por vencimento, indexador 0).
  Regra em `src/lib/a-pagar-regra.ts` (trava `a-pagar-regra.test.ts`): saldo corrigido > 0,
  a vencer, qualquer documento menos as previsões PPC/PPE/PRV/PCT, sem olhar a
  consistência do título (**revisto em 09/11: não consistido fica fora**, ver abaixo) e com
  **toda Previsão de Comissão (PRC) em aberto, mesmo vencida** (**revisto em 09/11: PRC fora**)
  (o BI tira PRC das Atrasadas mas não do total). Decisões do Edielson em 07/11: contar os
  não consistidos (135 Jardins R$ 51.048,22, Chave Digital; Domus R$ 708,84; revisto em
  09/11) e somar a PRC
  como o BI (Domus R$ 90.000,00 vencidos em 27/03/2026). Valor da parcela continua
  `effectiveOpenAmount` (igual ao BI em todas em 07/11).
  2026: as 12 empresas iguais ao BI; painel com todas = R$ 4.712.138,42. **A página do BI
  só mostra 10 obras** (filtro fixo sem Silva Packer Construtora, Sul Brasil, Holding e
  Galpão Rua Canelinha; cita uma "RUA 2450" que não existe mais no Sienge) = R$ 4.143.614,48.
  Edielson: o painel continua abrindo com todas; o Carlos desmarca no filtro Empresas.
  Holding: regra antiga. Atrasadas e Pagas ainda na regra antiga.
- **Contas a Pagar › Contas em Atraso — conferido 08/11 (2º quadro):** card `Contas
  Atrasadas CARD` = saldo corrigido vencido (< hoje) > 0, sem PPC/PPE/PRC/PCT/PRV, sem olhar
  consistência, − imposto das mesmas linhas. Mesma lib (`entraNasAtrasadas`): a seleção é a do
  BI (passaram a contar 3 não consistidos: Domus R$ 5.635,40, Sul Brasil R$ 1.331,61, SP
  Construtora R$ 1.164,39 — mesma decisão do A Pagar; **revisto em 09/11: fora**). Os títulos 15596/15597 da TETRA
  (R$ 262.774,79) contam nos dois. **O valor da parcela NÃO segue o BI** (Edielson, 08/11):
  continua `effectiveOpenAmount`, conferido com o relatório do Sienge. O BI tira o imposto
  também de saldo parcial (R M FERNANDEZ, título 34134: imposto de R$ 21.497,05 já retido no
  pagamento de 06/03; BI R$ 18.493,41, Sienge/painel R$ 39.990,46) e ignora desconto (título
  33345, locação de R$ 9.900,00 com desconto de R$ 9.900,00; BI 9.900, painel 0). Diferença
  que fica: painel **+R$ 11.597,05 no 135 Jardins**; as outras empresas iguais ao BI. 08/11,
  todas: R$ 3.354.665,15 (221 parcelas); 2026: R$ 2.492.749,23 (151); 10 obras do BI em
  2026: R$ 1.312.974,64. A badge da aba e o card Contas Vencidas do Geral seguem a mesma
  lista. Holding: regra antiga.
- **Contas a Pagar › Contas Pagas — conferido 08/11 (3º quadro):** card `Total pago até data
  selecionada` = SUM(Líquido) por data da baixa de um CSV do relatório "Contas Pagas" do
  Sienge ("Ambos", período 2001–2040, exportado todo dia às 06:02 por robô para
  `SILVA PACKER/PAGAR/PAGAS CSV JANEIRO.csv.csv`, tabela `f_PAGAS CSV`), sem documento
  "TRAN.". A regra do painel (netAmount + movimentos bancários avulsos de saída, tipos de
  operação padrão) **já batia centavo a centavo nas 13 empresas em 2024 e 2025** e em 11 em
  2026. Mudou só uma coisa (`basePagas` em `a-pagar-regra.ts`): fora da Holding, os
  movimentos bancários avulsos entram só das empresas do modo — os da Holding vazavam no
  modo Silva Packer (2026: R$ 870.009,29; 2025: R$ 1.173.376,01). Orçamento e Comparativo
  continuam em `consistentItemsForPagas`; a aba Resumo (Total Pago) acompanhou. Ficam duas
  diferenças, ambas do BI: título 41035 (FEY PROBST, **NFSE** 413, 13/10/2026,
  R$ 14.546,75, Silva Packer Construtora — o único NFSE do Sienge; o CSV do BI não traz
  nenhum) e a consulta M do BI apaga a última linha do CSV (`RemoveLastN 1`; em 08/11,
  R$ 6.000,00 do Galpão). 2026 todas: **R$ 64.957.152,12** (BI sem Holding
  R$ 64.936.605,37); 10 obras do BI: R$ 50.392.060,29 nos dois. Holding: regra antiga.
- **Contas a Pagar › Geral a Pagar e Estimativa de Saídas — criados 09/11 (últimos quadros
  da página CONTAS À PAGAR do BI):** o painel não tinha esses cards (Edielson: "Criar os
  dois cards"). BI: `Geral a Pagar Ajustado CARD` = saldo corrigido de tudo em aberto sem
  PPC/PPE/PRV/PCT − imposto; `Estimativa Saidas no Periodo` = Total pago + Geral. No painel
  (`geralAPagar` e `estimativaSaidas` em `a-pagar-regra.ts`, trava `a-pagar-regra.test.ts`):
  **Geral = Total a Pagar + Contas em Atraso** (toda parcela aberta sem as previsões está
  em exatamente um dos dois), card "Geral a Pagar" na aba
  Contas a Pagar, logo depois do Total a Pagar; **Estimativa = Total Pago + Geral**, card
  "Estimativa de Saídas" na aba Contas Pagas. Mesmos filtros e valor de parcela das abas,
  só fora da Holding. Anos: com "Todos" aceso (todos ou nenhum marcado) o Geral é tudo em
  aberto, de qualquer vencimento (`semAno` em `applyFilters`), porque a aba A Pagar só tem
  botões do ano atual em diante; com anos marcados segue os anos dos dois cards. No
  estado inicial (2016–2026 marcados, só "2026" visível na aba A Pagar) o Geral é o A
  Pagar de 2026 + as atrasadas de 2016–2026 — os mesmos números das abas A Pagar e Contas em
  Atraso. A página do BI abre de 01/01/2016 a 31/12/2034 (= tudo, o nosso "Todos").
  Conferido com os dados de 08/11, vencimento em 2026, modo Silva Packer: BI
  R$ 6.623.474,77, painel R$ 6.635.071,82 (só a diferença do 135 Jardins, +R$ 11.597,05);
  Estimativa 2026 = R$ 71.592.223,94. Na tela em 09/11: Todos = Geral R$ 13.249.481,26 e
  Estimativa R$ 539.201.787,08. O painel **não copia** a exclusão fixa do BI no Geral
  (TETRA 15596 parc. 1–2, R$ 0,01 cada, e 15597 parc. 14, R$ 262.774,77, vencidas em
  2023/2025): ficam no Geral como ficam nas Atrasadas. Grade com 7 cards
  (`xl:grid-cols-4 2xl:grid-cols-7`) e fonte do valor menor com 7 cards ou com 6 e valor
  de 17+ caracteres (`fonteValor`). Página CONTAS À PAGAR do BI fechada.
- **Por que o Total a Pagar do BI difere do painel com "Todos" (09/11, pergunta do
  Edielson):** BI R$ 5.194.571,49 × painel R$ 4.875.069,78 (10 obras), −R$ 319.501,71,
  fechado no centavo com o mesmo dado: (1) **−R$ 582.276,50 = data**: o "Status
  Financeiro" do BI é coluna calculada com `TODAY()`, congelada na hora da atualização
  (sábado 07/11); as 20 parcelas que venceram em 07 e 08/11 são "a vencer" no BI e já
  estão em atraso no painel (09/11) — quase tudo é EURO SYSTEMAS, título 41627,
  R$ 534.235,65, 135 Jardins. Some quando o BI for atualizado. (2) **+R$ 262.774,79 =
  TETRA**: o card do BI é Geral − Atrasadas e só o Geral tira as 3 parcelas fixas da
  TETRA, então o BI mostra a TETRA com A Pagar NEGATIVO; no painel ela tem 0 a vencer.
  Geral e Atrasadas do BI (R$ 6.634.712,15 / R$ 1.440.140,67) também batem na conta. As
  barras "Valores por Empresa" do BI usam outra medida (`ValorTotalPagaveis`) e não
  somam o card do próprio BI (R$ 4.730.241,65). Nada mudou no painel.
- **Não consistidos fora, como o Sienge (Edielson, 09/11: "Tirar, como o Sienge"):** o
  relatório "Contas a Pagar (por Data de Vencimento) Sintético" do Sienge, 135 Jardins,
  09/11/2026 a 31/12/2050, deu A vencer R$ 1.662.470,27; o painel, R$ 1.739.050,27. A
  diferença era só o título 41760 (CHAVE DIGITAL, NFE, 3 parcelas, R$ 76.580,00), não
  consistido — conferido mês a mês com dado novo do Sienge (nov–ago iguais fora ele).
  Agora `consistido()` em `a-pagar-regra.ts` tira `consistencyStatus = "N"` do A Pagar,
  das Atrasadas e, por consequência, do Geral e da Estimativa (trava no teste). Saíram, na
  tela de 09/11 (dados de 08/11): A Pagar −R$ 77.288,84 (Chave Digital + Domus 41556,
  2 × R$ 354,42) e Atrasadas −R$ 8.131,40 (Domus 31604, Sul Brasil 23708, SP Construtora
  35266). Com isso o painel volta a ficar ABAIXO do
  Power BI nesses valores (o BI conta não consistido). Conferido local: 135 Jardins
  R$ 1.662.470,27 = Sienge; Todos: A Pagar R$ 9.804.971,61, Geral R$ 13.164.061,02.
- **Previsão de Comissão fora, como o Sienge (Edielson, 09/11, de novo "Tirar, como o
  Sienge"):** relatório do Sienge, Domus, 09/11/2026 a 31/12/2050: R$ 1.302.368,67; painel
  R$ 1.392.368,67. Todos os meses de nov/2026 a jul/2027 iguais no centavo; a diferença eram
  os títulos 35196 (Reserva Imob, R$ 82.500,00) e 35197 (Renata K, R$ 7.500,00), PRC
  vencidas em 27/03/2026, que o painel somava como o BI. O relatório do Sienge não traz
  documento de previsão (`forecastDocument = "S"`, que na Silva Packer são exatamente PPC,
  PPE, PRV, PCT e PRC). Agora `PREVISOES` em `a-pagar-regra.ts` tem as 5 e vale para A
  Pagar, Atrasadas e Geral; saiu a exceção da PRC no filtro Tipo Doc (`ignoraFiltroTipoDocCP`,
  painel e Calendário de Pagamentos). O painel fica R$ 90.000,00 abaixo do BI no Domus.
- **Contas Pagas do 135 Jardins conferido com o Sienge (Edielson, 09/11):** relatório "Contas
  Pagas (por Data) Sintético", 01/01/2001 a 09/11/2026: Líquido R$ 98.468.821,92; painel
  R$ 98.468.819,84. Os 72 meses iguais menos maio/2023 (−R$ 2,08): **tarifa do boleto de um
  título A RECEBER** (movimento bancário de saída, origem CR, histórico "Pag. tarifa bancária
  cobrança", 25/05/2023, título 312 "BOLETO TESTE"). Não é avulsa nem está no /outcome, e o
  relatório soma com "Tarifas bancárias ref. cobrança escritural" marcado. Agora
  `movimentosParaPagas` em `a-pagar-regra.ts` (trava no teste) junta aos avulsos essas tarifas,
  tiradas da lista completa de movimentos que o painel já baixa para o DRE
  (`allBankMovementsFull`); entram com `billId` = id do movimento, para não colidir com título a
  pagar. Na base toda são 3 (esta e 2 × R$ 2,07 do Palácio Elizabeth em 07/06/2023). Depois:
  135 Jardins = R$ 98.468.821,92, igual ao Sienge. Só no Painel; a tela avulsa Financeiro ›
  Contas Pagas (`contas-table.tsx`) segue a regra antiga. Margem direita do gráfico "Por
  Empresa" passou a ser calculada pelo maior rótulo (`margemRotuloEmpresa`); fixa em 80 px
  cortava o fim de valores com 16+ caracteres.
- **A Receber da Silva Packer Construtora × Sienge: aluguel fica fora, como o BI (Edielson,
  09/11: "Manter como o BI").** Relatório "Contas a Receber (por Data de Vencimento)" do
  Sienge, 09/11/2026 a 31/12/2050: R$ 2.530.053,02 (283 parcelas, 22 títulos); painel
  R$ 468.612,30. A diferença, R$ 2.061.440,72, é só aluguel (categoria 10513/10514: 18
  contratos de locação + acordo Bigliardi); o resto bate no centavo (títulos 298, 327 e o
  ressarcimento de IPTU 965). O Sienge soma aluguel, o painel segue a medida `Total a Receber
  Futuro` do BI. Com aluguel o modo Silva Packer iria de R$ 161.700.397,63 para
  R$ 164.616.235,74 (+ Sul Brasil R$ 854.397,39). Não mudar sem pedido. "Saldo atual" do
  relatório = `correctedBalanceAmount` (o título 298 é corrigido, +R$ 1.900,87 por parcela
  sobre o valor original).
  **Sul Brasil, mesma conferência (09/11):** Sienge R$ 1.917.665,55 (184 parcelas, 12 títulos)
  × painel R$ 1.063.268,16; a diferença, R$ 854.397,39, é só aluguel (10 contratos de
  locação); os 2 contratos de venda (títulos 196 e 190, Bella) batem no centavo, mês a mês.

## Indicadores › CUB-SC: mês novo direto do Sinduscon (Edielson, 09/11/2026)

- Pedido: "aqui tem que já aparecer CUB de novembro". O painel lia só o myside
  (série desde dez/2013), que em 09/11 ainda parava em Out/26; o Sinduscon da Grande
  Florianópolis já publicava o de novembro (sai até o dia 5).
- `fetchCubRows` (`src/lib/indicadores/cub-scraper.ts`) = série do myside +
  `lerCubSinduscon` (bloco **Residencial Médio** de `sinduscon-fpolis.org.br/servico/cub-mensal/`).
  O rótulo do mês é o **"Para ser usado em"** (mês de referência outubro = CUB de
  novembro), o mesmo do myside. `completarComSinduscon` só acrescenta quando o mês é
  mais novo que o último do myside; acumulado no ano = valor ÷ dez do ano anterior − 1,
  12 meses = ÷ mesmo mês do ano anterior − 1. Myside já com o mês → o número dele fica.
  Sinduscon fora do ar → série do myside, como antes. Trava: `cub-scraper.test.ts`.
- Nov/26 (09/11): R$ 3.182,95 · +0,35 % · ano 5,79 % · 12 m 5,99 % (= anúncio do Sinduscon).
- `/api/cub` (Orçamento: Orçado = m² × fator × CUB; Comercial; Empreendimentos) usa a
  mesma série. O cache de 7 dias só segura o mês corrente: com CUB de mês anterior busca
  de novo a cada 6 h (idem o "stale" do CUB na aba Indicadores, que busca sozinho ao abrir).
- **CUB manual = reserva quando o site atrasa (Edielson, 09/11: "deixa no automático, mas
  [...] a gente tem que poder inserir ele manualmente também").** Botão **Lançar CUB manual**
  na aba Indicadores › CUB (e o cartão de Cadastros › Empreendimentos): mês + valor; variação,
  acumulado e 12 meses são calculados pela série (os % digitados só entram sem base). Regra em
  `src/lib/indicadores/cub-manual.ts` (trava `cub-manual.test.ts`): o manual **só vale para um
  mês mais novo que o último automático**; quando o Sinduscon/myside publicam o mesmo mês, o
  automático volta sozinho e o manual fica guardado sem uso (a tela avisa e oferece remover).
  Antes o manual (`cub_override`) ganhava sempre — o lançado em 09/11 para Nov/26 tinha
  acumulado 5,65 % (o certo é 5,79 %) e prenderia o Orçamento em novembro. Vale em `/api/cub`
  (Orçamento/Comercial), na aba Indicadores (`getSerieCub` em `cub-serie.ts`; o "buscar de
  novo" olha só a série automática) e no resumo do MCP.

## Indicadores › Comparar: m² de Balneário Camboriú (Edielson, 06/11/2026)

- Pedido: "comparar o CUB-SC com o m² de Balneário Camboriú". A aba "Valor m²" só guarda
  uma foto por cidade (`indices_valor_m2`, myside), sem histórico — não serve para série.
- Fonte da série mensal: planilha pública do FipeZAP
  (`downloads.fipe.org.br/indices/fipezap/fipezap-serieshistoricas.xlsx`, ~4,6 MB, uma aba
  por cidade). Leitor em `src/lib/indicadores/fipezap-scraper.ts` (exceljs, import dinâmico):
  bloco "Imóveis residenciais › Venda", coluna Total de Número-índice, Var. mensal,
  Var. 12 meses e Preço médio (R$/m²). Variações vêm como fração (×100 ao gravar). Preço =
  média móvel trimestral (nota da Fipe). Dados de jan/2018 em diante.
- Tabela `indices_m2_bc` (ano, mes, indice, variacao_pct, acumulado_12m_pct, valor_m2),
  criada sob demanda (`ensureM2Bc` em `db.ts`) e no `schema.sql`. Sync:
  `POST /api/indicadores/sync {indicador:"m2bc"}` (automático quando a aba Indicadores abre
  e o dado tem mais de 7 dias ou não existe). `GET /api/indicadores` devolve `m2bc`.
- No Comparar é o slug `m2bc` ("m² Balneário Camboriú", rosa) em `INDICADORES_COMPARAVEIS`;
  entra pelo mesmo `pct[slug]` dos índices percentuais. O card mostra também o R$/m² do
  último mês. Conferido 06/11: 106 meses, out/26 = R$ 15.325/m², 12 m = +3,14 %.
- Outra cidade = chamar `fetchFipezapRows("Nome da aba")`; o leitor acha a aba sem acento.

## Controle de Orçamento por Empresa (Criado em 2026-04-16)

- Campo `controla_orcamento` (BOOLEAN) na tabela `company_settings` (default FALSE)
- Configurado em Cadastros > Empreendimentos (coluna "Controla Orçamento", badge Sim/Não)
- Só destaca em vermelho (bg-red-50 + border-red-300) as parcelas em Contas a Pagar/Vencidas/Pagas de empresas com `controlaOrcamento=true` que não têm Item de Orçamento vinculado
- A legenda clicável acima da tabela só aparece quando há parcelas destacadas (empresas controladas com buildingsCosts vazio/sem costEstimationSheetName)
- Clique na legenda aplica/limpa o filtro "(Sem item)" do Item Orçamento

## Contas a Pagar / Vencidas - Regra de Saldo (Validado em 2026-04-16)

### NAO ALTERAR sem pedido explicito do usuario:
- Coluna "Saldo" (A Pagar) e "Total" (Vencidas) em `src/components/contas-table.tsx`:
  - Fórmula: `correctedBalanceAmount - discountAmount - taxAmount` (só para outcome, isIncome=false)
  - `taxAmount` = imposto retido (ISS/INSS) que será deduzido do pagamento ao credor
  - Validado contra Sienge "Contas a Pagar (por Credor) Sintético" — coluna "Desconto" do relatório é o taxAmount
  - Campo `discountAmount` do /outcome é 0 para parcelas abertas — o ajuste real vem do taxAmount
- KPI card "Saldo Pendente" usa o mesmo cálculo via totalBalance
- Para Income (Contas a Receber/Recebidas) NÃO subtrair taxAmount (isIncome branch)

### Atualizacao 2026-05-09 - saldo parcial com imposto
- Regra implementada em `src/lib/dashboard-utils.ts` (`effectiveOpenAmount`):
  - Base: `correctedBalanceAmount - discountAmount`
  - Para outcome, `taxAmount` so e subtraido quando `originalAmount == correctedBalanceAmount` (parcela integralmente aberta)
  - Em saldo parcial, `taxAmount` pode pertencer ao titulo original e o Sienge "Contas a Pagar (por Credor) Sintetico" nao subtrai do saldo aberto
  - Validado no EDIFICIO 135 JARDINS vencidas ate 08/05/2026: PDF R$ 248.502,25 vs sistema R$ 248.502,26. Caso critico: R M FERNANDEZ bill 34134, saldo R$ 39.990,46, taxAmount R$ 21.497,05, PDF soma R$ 39.990,46.

## Contas Pagas - Regras Criticas (Validado em 2026-04-05)

### NAO ALTERAR sem pedido explicito do usuario:
- Formula do `paidTotal` em `src/components/contas-table.tsx`:
  - Valor liquido = `netAmount` (NAO subtrair taxAmount — taxAmount é imposto retido)
  - Tipos de operação excluídos são controlados pelo filtro UI "Tipo Operação" (não hardcoded)
  - Devoluções, Abatimentos e Por Bens ficam desmarcados por padrão no filtro
  - O filtro de Tipo Operação é salvo POR EMPRESA no localStorage
  - Bank movements avulsos (detachedOnly=S) são incluídos como parcelas extras
  - Bank movements de rendimento/aplicação/resgate são excluídos
- Coluna "Tipo Op." na tabela mostra o tipo de operação de cada pagamento
- O total deve bater com o relatório Sienge "Contas Pagas (por Data) Sintético" com:
  - Processar parcelas: Ambos (Contas a Pagar + Caixa/Bancos)
  - Tarifas bancárias ref. cobrança escritural: marcado

## Orçamento - Regras Criticas (Validado em 2026-04-02, alinhado com Contas Pagas em 2026-05-13)

### NAO ALTERAR sem pedido explicito do usuario:
- Formula do Realizado em `src/components/executive-dashboard.tsx` (budgetData useMemo):
  - Valor liquido = `netAmount` (NAO subtrair taxAmount)
  - Usa `consistentItemsForPagas` (inclui BMs avulsos sintetizados — mesma fonte da pagina Contas Pagas)
  - Exclusao hardcoded de documentos de previsao (PREVISÃO/PREVISAO)
  - Exclusao hardcoded de op types: Substituicao/Cancelamento/Abatimento/Devolucao/Por Bens/Permuta (mesmos defaults da pagina Contas Pagas)
  - Exclusao NAO depende de estado de filtros (sem race condition)
- Formula do Orcado: `areaM2 * factor * cubValue`
- Formula do A Realizar: `budget - realized`
- Formula do % Realizado: `(realized / budget) * 100`
- Ordenacao: empresas Finalizadas sempre no final
- **Cards do topo (Orçamento Total, Custo Realizado, Saldo a Realizar) somam só
  empresas/obras Ativas** (Edielson, 06/11/2026). As finalizadas (Tesla, Hannover)
  continuam na tabela, esmaecidas, mas fora dos três totais (`budgetTotals`).
  Saldo a Realizar segue sem contar saldo negativo. Trava: Test 13 de
  `src/__tests__/budget-calculations.test.ts`.
- **Coluna Área (m²)** (Edielson, 07/11/2026) entre Empreendimento e Fator: é o
  `areaM2` de Configurações › Empreendimentos, o mesmo que entra no Orçado
  (m² × fator × CUB). Só exibição e ordenação; não muda nenhum cálculo.
  Fica centralizada no meio do caminho entre o nome e o Fator (Edielson, 07/11):
  Empreendimento com `w-[1%] whitespace-nowrap` (abraça o nome mais longo) e a
  coluna Área com `w-[16%]` e texto ao centro. Sem rolagem lateral de 1366 px para cima.
- **% nos cards Custo Realizado e Saldo a Realizar** (Edielson, 07/11/2026): pílula
  discreta à direita da linha de baixo (`selo` do `CardPainel`), na cor do ponto do
  card, = total do card ÷ Orçamento Total (mesma base: só ativas) × 100, uma casa
  como a coluna % Real; a dica mostra duas casas. Sem saldo negativo os dois somam
  100 %. Na linha do rótulo cortava "Custo Realizado" a 1536 px, por isso fica embaixo;
  o texto do Saldo virou "só obras ativas, sem negativos" para caber a 1846 px.
  Trava: Test 14 de `budget-calculations.test.ts`.

## DRE - Regras Criticas (Validado em 2026-03-17)

### NAO ALTERAR sem pedido explicito do usuario:
- Formulas de calculo da DRE em `src/components/dre-tab.tsx` (lucroBruto, lucroOperacional, lucroLiquido, saldo, variacaoCaixa)
- Categorias negativas (NEGATIVE_CATEGORIES) em `src/components/dre-tab.tsx`
- Exclusao da empresa Holding nos fetches de DRE (`excludeCompanies=SILVA ADMINISTRADORA HOLDING LTDA`)
- Logica de parsing do Excel em `scripts/sync-excel-to-production.js`
- Funcoes getDreExcelData / saveDreExcelData em `src/lib/db.ts`
- Ordem e composicao das DRE_LINES
- Schema da tabela `dre_excel_supplementary` em `schema.sql`
- DRE mostra TODAS empresas (ignora filtro de empresa) para bater com Power BI
- 4 niveis de drill-down: Categoria > Conta Financeira > Credor/Cliente > Transações
- **Variação mês a mês do DRE Completo (Edielson, 07/11/2026):** em custo e despesa
  (`NEGATIVE_CATEGORIES`) o número mostra se o CUSTO subiu (+) ou caiu (−); a COR diz se
  foi bom (verde) ou ruim (vermelho) para o resultado. Custo variável jun→jul 2026 de
  −5.212.081,44 para −4.663.228,15 = "−10,5%" verde (antes "+10,5%"). Receita e linhas
  de lucro não mudaram. Regra em `src/lib/dre-variacao.ts` (trava
  `dre-variacao.test.ts`); só a exibição do %, nenhum valor do DRE passa por ela.
- **% da Receita no lugar dos Insights (Edielson, 09/11/2026: "o Carlos Humberto não usa
  isso"):** o painel "Insights da DRE" (frases automáticas) saiu de vez. A tabela da DRE
  Simples fica **central, com até 896 px** (`max-w-4xl mx-auto`, a largura que tinha ao
  lado dos Insights) — Edielson, 10/11/2026: na largura toda a conta ficava a ~1.300 px
  do valor e "a pessoa fica meio perdida na linha"; não voltar para `w-full` sozinho.
  Cards, botões e a DRE Completa seguem na largura toda. Coluna **% Receita** (análise vertical) na DRE Simples e
  **% Rec.** depois do Total na DRE Completa: linha ÷ Receita Operacional do período.
  Custo/despesa sem sinal (custo variável 84,5 %), linhas de lucro com sinal = margem, a
  mesma conta da pílula dos cards (−4,7 %). Conta aberta (nível 2) mostra também o % da
  receita (as contas somam o grupo); a parte dela dentro do grupo, que era o % mostrado
  até 09/11, foi para a dica. Regra em `src/lib/dre-analise-vertical.ts` (trava
  `dre-analise-vertical.test.ts`); só exibição, nenhum valor do DRE passa por ela.

Os valores da DRE foram validados contra o Power BI e batem 100%.

## Saldos Bancários - Regras (Validado em 2026-04-02, lista canônica revalidada em 2026-08-06)

### NAO ALTERAR sem pedido explicito do usuario:
- Mapeamento DimBanco (conta → banco) em `src/app/api/sienge/bank-accounts/route.ts`
  (`BANK_NAMES`) e cópia sincronizada em `src/lib/dimBanco.ts` (usada pelo cron + MCP)
- Mapeamento DIMBAN_ACCOUNT_COMPANY (conta → empresa/companyId) nos dois arquivos
- **Lista canônica = exatamente 17 contas** (relação da Cátia/Silva Packer, 2026-08-06):
  a tela de Saldos mostra por padrão SÓ essas 17 (as `isInDimBanco`); Cash/COFRE/
  aplicações internas/XP zerado ficam de fora. companyId TEM que casar com o
  `/accounts-balances` do Sienge, senão o preenchimento por cache não resolve
- Cuidado com o número real no Sienge: Caixa CC Sul Brasil é `5791519180` (SEM hífen),
  aplicações vêm com prefixo `A` (`A5026-3`, `A0241711-1`); BTG CARLOS/JOÃO são
  companyId 1 (Silva Packer) mesmo a Cátia listando sob "Sul Brasil"
- Serenity (`924-5`/comp10) e Rozza (`1241-6`/comp11) só vêm da API em dias alternados;
  o cache cobre os dias vazios — NÃO remover do mapa por parecerem "faltantes"
- **Contas faltantes da API: saldo atualizado desde 18/11/2026** (Edielson: "Sim, pode usar o
  saldo atualizado"). O Sienge só devolve hoje as contas das empresas que já tiveram movimento
  hoje. Até então as demais contas da relação vinham do cache PostgreSQL
  (`cached_daily_balances`, a foto gravada às 07:30), que não enxerga o que a caixa lança depois
  com data de ontem. Agora, no modo normal de `/api/sienge/bank-accounts`
  (`saldosAtualizadosDeHoje` em `saldos-diarios-servidor.ts`): conta da relação que o Sienge
  não devolveu → saldo do último ponto do saldo diário recalculado; conta da relação que ele
  devolveu → o mesmo valor do gráfico (uma consulta só decide). **A foto continua de reserva**
  (Sienge sem responder, ou conta que o recalculado não trouxer) e depois dela o zero, como
  antes. A resposta traz `saldosAtualizados: true|false`. Vale para o cartão Saldo Total, a
  tabela de contas, o Saldo por Empresa e, na aba Geral, o cartão Saldo Bancário e o ponto de
  partida do Fluxo de Caixa Projetado (é o mesmo dado). Conta fora da relação não muda. NÃO
  voltar a preencher direto da foto.
  **No ar em 18/11/2026 às 13:21 (Brasília), commit `d217739`** (`commit.sha` do
  `inspectService`, deployment `done`); conferido em produção pelo Chrome: cartão Saldo Total,
  total da tabela, Geral › Saldo Bancário, último ponto do gráfico e Fechamento de hoje em
  **R$ 19.073.133,74**, iguais nas 17 contas (antes o cartão mostrava R$ 19.073.152,99). A
  diferença para a foto de 17/11 ficou só nas três contas com tarifa lançada de manhã
  (275226-3 R$ 15,14 · 274-7 R$ 2,04 · 924-5 R$ 2,07). A rota respondeu em 4,4 s nessa
  abertura (a consulta do saldo atualizado roda junto com as que a rota já fazia).
- Seleção salva no localStorage `dashboard_saldos_accounts_v2` (o `_v2` reseta a
  seleção antiga quando a lista canônica muda); `REPORT_EXCLUDED_ACCOUNTS` vazio
  (o relatório MCP espelha a tela)
- **Gráfico Evolução do Saldo: saldo recalculado desde 18/11/2026** (Edielson: "Sim, corrigir").
  Até então somava a foto diária de `cached_daily_balances` (cache no banco, dias passados não
  mudavam), que é tirada na manhã seguinte e não enxerga o que é lançado depois: fim de semana
  e feriado saíam errados e o gráfico não batia com o Fechamento de Caixa. Agora a aba lê
  `GET /api/saldos-diarios?month=AAAA-MM|last7` (mesmo formato `{ dailyBalances }`): saldo que o
  Sienge devolve hoje para a última data com movimento de cada empresa ± os movimentos
  bancários da conta (`src/lib/saldos-diarios.ts`, trava `saldos-diarios.test.ts`; busca e
  memória em `saldos-diarios-servidor.ts`). É a mesma conta do Fechamento (`saldoNaData`), por
  isso os dois batem dia a dia. Empresa parada na janela: vale a foto (o saldo não mudou).
  - Se a rota nova falhar, a aba cai na foto (`/api/sienge/bank-accounts?daily=true`), como era.
  - O último ponto do mês corrente só é igualado ao cartão Saldo Total quando a série é a foto;
    com a série recalculada ele fica recalculado (`saldosRecalculados`). O cartão Saldo Total e
    a tabela de contas passaram a usar o mesmo dado no mesmo dia (item "Contas faltantes da
    API", acima), então cartão, último ponto do gráfico e Fechamento dão o mesmo número.
  - Memória do servidor por mês: com menos de 2 min volta direto. Mais velho: mês que já
    fechou volta na hora e é refeito ao fundo; período que inclui hoje **espera a consulta
    nova** (1 a 2 s; se o Sienge falhar, fica o guardado), porque dele saem o saldo de hoje do
    cartão e o último ponto do gráfico. O mês corrente fica pronto ao subir e depois da
    rotina diária.
  - A foto continua sendo gravada (rotina diária e modo `daily` da rota antiga): o MCP
    `saldos_bancarios` e o fechamento das 07:30 leem dela.
  - Local em 18/11 (Playwright), novembro nas 17 contas: gráfico = dia a dia do Fechamento em
    18 de 18 dias; a foto diferia em 8 (01 e 02/11 R$ 1.229.496,46 · 07 e 08/11 R$ 489.920,66 ·
    14 e 15/11 R$ 473.372,49 · 16/11 R$ 4.035,04 · 03 e 04/11 valores menores); variação do
    mês R$ 20.165.695,48 → R$ 19.073.133,74 (−R$ 1.092.561,74).
  - **No ar em 18/11/2026 às 13:08 (Brasília), commit `717485b`** (`commit.sha` do
    `inspectService`, deployment `done`); conferido em produção pelo Chrome: a rota responde em
    1,3 s, o gráfico é igual ao dia a dia do Fechamento em 18 de 18 dias e a tela mostra
    "R$ 20.2M → R$ 19.1M −5.4% (−R$ 1.092.561,74)". Em produção a foto diferia do Sienge de
    hoje nos 18 dias do mês (de −R$ 77.478,68 em 13/11 a +R$ 1.502.754,14 em 01 e 02/11). O
    total da tabela de contas (regra antiga) estava em R$ 19.073.152,99, R$ 19,25 acima do
    último ponto do gráfico e do Fechamento (R$ 19.073.133,74).
- **Tabela da direita: Por empresa | Por banco (Edielson, 17/11/2026: "um toggle que mude
  para mostrar contas por empresa e mostrar contas por banco").** Botão no canto do card;
  a escolha fica em `localStorage.dashboard_saldos_agrupar` ("empresa" é o padrão). Por
  empresa = como antes (Empresa › Banco › Conta). Por banco = Banco › Conta, cada conta com
  a empresa dona, o número e o que a separa das outras do mesmo banco ("Aplicação", "CH",
  "JP"). Agrupa pela INSTITUIÇÃO (`instituicaoDaConta` em `src/lib/saldos-por-banco.ts`,
  trava `saldos-por-banco.test.ts`): "Banco Bradesco" + "Aplicação Bradesco" = Bradesco,
  "BTG Pactual - CH" + "- JP" = BTG Pactual; as 17 contas viram 4 bancos (Banco do Brasil
  10, Bradesco 3, Caixa Econômica 2, BTG Pactual 2). Conta fora do mapa (seletor de
  Contas com outras marcadas) vai para "Outras contas", por último: a rota não manda o
  código do banco e a descrição dela é o número da conta. Mesmas contas e mesmo total; só
  muda o agrupamento. O gráfico "Saldo por Empresa" à esquerda não muda. Conta nova em
  `BANK_NAMES` com banco que não está em `POR_NOME` → acrescentar lá (a trava falha).
  Local em 17/11 (Playwright): por banco BTG Pactual R$ 8.969.754,77 · Banco do Brasil
  R$ 6.052.610,92 · Caixa Econômica R$ 1.933.519,88 · Bradesco R$ 1.395.218,43 = R$
  18.351.104,00, o mesmo total por empresa; escolha mantida depois do F5; sem rolagem
  lateral a 1366, 1280 e 390 px. **No ar em 17/11/2026 às 14:40 (Brasília), commit
  `3a15ae2`** (`commit.sha` do `inspectService`, deployment `done`); conferido em
  produção pelo Chrome com os mesmos 4 totais, 17 contas, "CH"/"JP" no BTG e "Aplicação"
  no Bradesco e na Caixa. Aba aberta antes do deploy continua com a tela antiga até o F5.
- **"Resetar padrão" das Contas pede confirmação no modal do painel (Edielson, 17/11/2026:
  "tem que tomar cuidado [...] se ele faz isso automaticamente ou vai aparecer um modal para
  confirmar").** Até 17/11 era o `window.confirm` do navegador e, sem contas carregadas
  (API de saldos com erro), gravava `[]` em `dashboard_saldos_accounts_v2`, que o painel lê
  como TODAS as 32 contas. Agora (`resetContasSaldos` em `src/lib/saldos-padrao.ts`, trava
  `saldos-padrao.test.ts`): sem contas da relação carregadas, não faz nada e avisa; já no
  padrão (seleção = as 17 e nada diferente salvo), só avisa "já estão no padrão"; senão abre
  o modal "Voltar as contas ao padrão?" com quantas estão marcadas hoje, a lista do que
  **Sai** e do que **Entra** (banco, número, empresa) e, se o "Salvar padrão" gravado for
  outro, o aviso de que ele também volta. O foco abre em **Cancelar** (Enter não reseta);
  Esc e o X também cancelam. Comparação contra a seleção EFETIVA (vazia = todas; id salvo
  que não existe mais na lista não conta). NÃO voltar ao reset direto nem ao `confirm`
  nativo. Local em 17/11 (Playwright): 2 contas → modal "Entram (15)", Cancelar/Esc mantêm
  R$ 923.278,03, confirmar → 17 contas e R$ 18.351.104,00; seleção vazia → "Saem (15)" (as
  da Holding); nenhum diálogo nativo; celular (390 px) e escuro ok. **No ar em 17/11/2026
  às 16:37 (Brasília), commit `6b8e567`** (`commit.sha` do `inspectService`, deployment
  `done`); conferido em produção pelo Chrome: com as 17 marcadas, só o aviso "já estão no
  padrão (17 contas)"; com uma desmarcada na tela, modal "Hoje estão marcadas 16 contas ·
  Entram (1) Banco do Brasil (924-5) SERENITY", foco em Cancelar, Cancelar fecha sem gravar
  (salvo continuou com 17). Produção tem 60 contas no seletor (local, 32).

## Fechamento de Caixa — aba do Painel (Edielson, 18/11/2026)

- Pedido: "depois da aba 'Saldos', criar uma outra aba chamada 'Fechamento de caixa', porque o
  Carlos Humberto, todas as manhãs, chega e pede para a caixa: 'Quero o fechamento de caixa de
  ontem.' [...] Ele não gosta muito de muitos detalhes, então tem que ser algo mais macro. Se
  quiser, dá para abrir [...] por empresa, por bancos e também por períodos [...] sempre trazer
  já o fechamento de caixa do dia anterior". A caixa montava à mão (Sienge, Excel, impressão).
- Aba **Fechamento** (rótulo "Fechamento de Caixa" a partir de 1700 px de janela), logo depois
  de Saldos; some no modo Holding. `src/components/fechamento-caixa-tab.tsx`. **Não usa as bases
  nem os filtros do Painel**: nela a barra de filtros global e o "Atualizado em… / Atualizar" do
  topo ficam escondidos; a aba tem o período, os filtros Empresas e Bancos, a hora da posição e
  o botão de buscar de novo dela.
- **Na tela:** cinco cartões que são a conta do fechamento (Saldo anterior + Entradas − Saídas ±
  Outros movimentos = Saldo final, com a variação no selo; até 19/11 o 4º era "Transferências")
  e uma tabela com quatro visões: **Por
  empresa** (padrão) · **Por banco** · **Dia a dia** (só com mais de um dia; clicar no dia abre o
  fechamento dele) · **Lançamentos** (busca e tipo). Abrir a empresa ou o banco mostra as contas;
  abrir a conta mostra os lançamentos, cada valor embaixo da coluna dele. A escolha Por empresa /
  Por banco fica em `localStorage.dashboard_fechamento_agrupar`. Valores completos, com "R$".
- **Período:** abre no fechamento do **dia anterior** = do último dia útil antes de hoje até
  ontem (dia comum: só ontem; segunda: sexta a domingo; depois de feriado: inclui o feriado), a
  mesma janela do fechamento das 07:30. As setas andam de fechamento em fechamento; atalhos Dia
  anterior · Hoje (parcial) · Semana passada · Este mês · Mês passado; o botão com a data abre
  "um dia" e "período" (até 400 dias, nunca depois de hoje). Calendário em `src/lib/dias-uteis.ts`
  (trava `dias-uteis.test.ts`), cópia da regra do `feriados.py` da rotina (feriados bancários
  nacionais, Carnaval segunda e terça, Sexta-feira Santa, Corpus Christi). Feriado local não entra.

### NAO ALTERAR sem pedido explicito do usuario:
- Regras em `src/lib/fechamento-caixa.ts` (trava `fechamento-caixa.test.ts`, com os casos reais
  de 17 e 18/11/2026), sobre as **17 contas da relação** (`dimBanco.ts`); contas da Holding fora:
  - **Entradas e Saídas = títulos recebidos e pagos, iguais ao fechamento das 07:30** (desde
    19/11/2026, ver o item seguinte). Entrada = movimento de origem CR (recebimento −
    "Desconto concedido"); Saída = origem CP (pagamento − "Retenção impostos" − "Desconto
    obtido"). Retenção e desconto são sempre do mesmo título, no mesmo dia: abatem, não são
    entrada. Vale onde quer que o dinheiro tenha passado: nas 17 contas, no **caixa interno**
    (conta `CAIXA`, dinheiro) ou numa **conta da Holding** (ela paga contas do Galpão Canelinha).
  - **Empresa do título** = a do lado do mútuo (`MUTUO*`) que tem a direção do pagamento (S no
    CP, E no CR); sem mútuo, a do próprio movimento (`empresasDosTitulos`, chave origem +
    título + parcela + data). Quando difere da dona da conta, o lançamento mostra "título:
    <empresa>".
  - **Holding** = empresa com "HOLDING" no nome (`empresasHolding` no servidor e o mesmo teste
    em `fecharCaixa`). Título da Holding não entra em Entradas e Saídas (o fechamento das 07:30
    não conta a Holding): recebido ou pago por uma das 17 contas vai para Outros; fora delas,
    não aparece.
  - **Fora dos bancos:** título pago ou recebido fora das 17 contas (e fora de conta MUTUO) vira
    uma linha da empresa "Caixa interno (dinheiro)", "Cofre (dinheiro)", "Conta da Holding" ou
    "Conta fora da lista" (`montarContaFora`), **sem saldo** (traço): o saldo da conta CAIXA no
    Sienge é acumulado contábil (R$ 2,2 mi na Construtora em 18/11), não dinheiro em caixa. Na
    linha, Outros devolve o mesmo valor com o sinal trocado: o saldo dos bancos não muda. No
    Por banco essas linhas ficam no grupo "Fora dos bancos", por último. Saiu a nota "Pago em
    dinheiro" (o valor agora está nas Saídas); fica uma nota por tipo de linha fora dos bancos.
  - **Outros** (coluna e cartão "Outros movimentos"; até 19/11 eram "Transferências") = o que
    mexe nos bancos sem ser título das empresas: transferências (avulso BC com operação
    transferência, saque ou depósito, ou documento "TRANSFERÊNCIA ENTRE CONTAS", inclui resgate
    de aplicação; entre as 17 contas se anulam), tarifas bancárias avulsas (o fechamento das
    07:30 não conta movimento sem título), títulos da Holding pelas 17 contas, outros avulsos e
    a volta do que não passou pelos bancos. O cartão diz a composição (`composicaoOutros`).
    Título (CP/CR) de empresa que não é a Holding nunca é Outros.
  - **Saldo final = saldo anterior + entradas − saídas + outros**, em cada conta bancária. O
    saldo anterior vem do Sienge; o final é calculado pelos movimentos.
  - **Valor com o sinal do Sienge** (`efeitoDoMovimento`): estorno de baixa vem negativo e
    anula o pagamento. Até 19/11 o valor era tomado em módulo e o estorno somava como mais um
    pagamento (conferido pelo saldo da conta 9937-6 em 08/09 e 07/10/2026). Corrigido também
    em `saldos-diarios.ts` (gráfico Evolução do Saldo e saldo atualizado da aba Saldos).
- **Por que Entradas e Saídas são os títulos (Edielson, 19/11/2026: "O link do fechamento de
  caixa de ontem não bate com essa nova aba de fechamento de caixa aqui do painel").** Em
  18/11 a aba mostrava Entradas R$ 18.259,39 e Saídas R$ 0,00; o fechamento das 07:30
  (`relatorios/fechamento-caixa.html`), Recebido R$ 105.516,19 e Pago R$ 87.256,80. A
  diferença passou pelo caixa interno da Construtora: pagou R$ 87.256,80 a FERREIRA E CAMARGO
  VIDROS (título do 135 Jardins) e recebeu em dinheiro R$ 51.925,00 de ALEXANDRE VITOR MACHADO
  (Residencial Rua 2450) e R$ 35.331,80 de LUCAS MARTINS MEDEIROS (Palácio Elizabeth). Depois:
  18/11 = Entradas R$ 105.516,19 · Saídas R$ 87.256,80 · Outros −R$ 7.500,00 (transferência da
  Sul Brasil para a Holding) · saldo final R$ 19.083.893,13 (o mesmo de antes); 17/11 = Saídas
  R$ 15.690,00 (= Total Pago das 07:30; eram R$ 539,25) · Outros +R$ 10.650,75 · saldo final
  R$ 19.073.133,74 (o mesmo). Entradas e Saídas conferidas no centavo com o MCP
  `pagas_recebidas_dia` (a mesma fonte do fechamento das 07:30) nos 12 dias úteis de 03 a
  18/11/2026. Os saldos não mudaram em dia nenhum.
- **Como o Sienge se comporta** (medido em 18/11/2026; é o que sustenta as regras acima):
  - Só o **movimento bancário** traz a conta (`accountNumber` + `companyId`), no mesmo formato do
    `dimBanco.ts`. Pagamento e recebimento do título não trazem.
  - `/accounts-balances?balanceDate=D` devolve o saldo já com o que foi lançado depois, mas **só
    das empresas que tiveram movimento em D** (em qualquer conta delas); domingo e feriado voltam
    vazios. Por isso o saldo anterior de cada conta é o da **última data com movimento da
    empresa** antes do período (`datasDeSaldo`), mais os movimentos da conta de lá até a véspera.
  - Com isso a conta fecha no centavo: conferido em outubro e novembro inteiros nas 17 contas.
  - Lançamento feito há pouco aparece nos movimentos antes de aparecer no saldo (em 18/11, três
    tarifas de 17/11, R$ 19,25, estavam nos movimentos e ainda não no saldo; minutos depois o
    saldo já as trazia). Quando o saldo do Sienge para o fim
    do período difere do calculado, a aba mostra a nota "Saldo no Sienge: … ainda não entraram
    nele" e um selo na conta, em vez de esconder.
  - O campo "conciliado" do movimento vem sempre "N" na Silva Packer: não serve de indicador.
- **O saldo diário gravado (`cached_daily_balances`) NÃO é usado**: é a foto tirada na manhã
  seguinte e não enxerga lançamento feito depois (em 01 e 02/11/2026 ficou R$ 1.502.754,14
  abaixo do que o Sienge mostra hoje; em 16/11, R$ 4.035,04). Só entra como reserva, com a linha
  marcada "estimado", para conta que o Sienge não devolver em data nenhuma. O gráfico "Evolução do
  Saldo" da aba Saldos também saiu das fotos no mesmo dia (ver "Saldos Bancários - Regras") e
  bate com o Fechamento, e o cartão Saldo Total passou a usar o saldo atualizado.

### Servidor, memória e HTML
- `GET /api/fechamento-caixa?de=&ate=[&fresco=1]` (`src/app/api/fechamento-caixa/route.ts`,
  busca em `src/lib/fechamento-caixa-servidor.ts`), **ao vivo no Sienge**: movimentos bancários
  (bulk, todos, de 15 dias antes do período até o fim dele; 75 dias se alguma empresa estiver
  parada) e os saldos das datas escolhidas. Por que ao vivo: o fechamento de ontem só fica certo
  depois que a caixa lança, de manhã, o que falta de ontem; o cache do Painel é o das 07:30.
  `siengeGet` ganhou `{ semCache: true }` (sem ele, igual a antes) para saldo e movimentos serem
  do mesmo instante.
- **Nunca esperar:** o servidor guarda o último resultado de cada período (`globalThis`, até 40)
  e deixa o do dia anterior pronto ao subir (`instrumentation.ts`, 25 s depois) e depois da
  rotina diária (`prepararPainelDepoisDaRotina`). A aba mostra na hora o guardado e, se ele tem
  mais de 1 minuto, busca de novo em segundo plano e troca ("buscando no Sienge…" → "posição das
  HH:MM"). Se o Sienge falhar, fica o guardado e sai um aviso. Voltar à aba na mesma visita
  mostra o período em que estava.
- **Botão HTML** (`src/lib/fechamento-html.ts`, trava `fechamento-html.test.ts`): baixa
  `Fechamento-de-Caixa-Silva-Packer-AAAA-MM-DD.html` com o que está na tela (filtros incluídos):
  cartões, por empresa com as contas, por banco, dia a dia (se período) e até 300 lançamentos.
  Arquivo único, sem script, logo embutido, no padrão do fechamento das 07:30 e do Resumo. Os
  números são os da tela; nenhuma regra lá. Para ver:
  `FECHAMENTO_HTML_SAIDA=arquivo.html npx tsx src/__tests__/fechamento-html.test.ts`.
- **Tela:** sem rolagem de página e com as 10 empresas inteiras na tabela de 1280×720 a
  1920×1080 (linhas do 1º nível mais baixas em tela baixa: `py-2` acima de 820 px de altura,
  `py-1` de 741 a 820 e `py-0.5` até 740; faixas que não se sobrepõem, para a ordem das regras
  no CSS não decidir nada). No celular a tabela rola para o lado dentro do cartão.
  Contraste ≥ 4,5:1 nos dois temas (o traço "-" usa o cinza dos rótulos, não um mais claro).
- Conferido local com o Sienge ao vivo em 18/11/2026 (Playwright): 17/11 = saldo anterior
  R$ 18.355.139,04 · entradas R$ 723.033,95 (= Total Recebido do fechamento das 07:30) · saídas
  R$ 539,25 · transferências −R$ 4.500,00 · saldo final R$ 19.073.133,74 · pago em dinheiro
  R$ 15.170,00 (6 pagamentos). A conta fecha em 16/11, 10/11, 03/11, na semana de 09 a 15/11 e
  em hoje; por banco = 4 bancos com o mesmo total; o HTML baixado bate com a tela.
- **No ar em 18/11/2026 às 12:28 (Brasília), commit `9f7df7f`** (`commit.sha` do `inspectService`,
  deployment `done`); conferido em produção pelo Chrome: abre em 0,9 s no dia anterior, com os
  mesmos cartões e as 10 empresas do local, sem rolagem. **Botão HTML no ar às 12:37, commit
  `7304c08`**; em produção o arquivo foi capturado dentro da página (sem baixar): 74 kB, sem
  script, logo embutido, cartões iguais aos da tela, 10 empresas e as 17 contas nas duas tabelas.
- **Entradas e Saídas pelos títulos no ar em 19/11/2026 às 09:07 (Brasília), commit `0e943dc`**
  (`commit.sha` do `inspectService`, deployment `done`); conferido em produção pelo Chrome, por
  medida dentro da página (a captura de tela do Chrome falha): a aba abre em quarta, 18/11/2026
  com Saldo anterior R$ 19.073.133,74 · Entradas R$ 105.516,19 (4 recebimentos) · Saídas
  R$ 87.256,80 (1 pagamento) · Outros −R$ 7.500,00 · Saldo final R$ 19.083.893,13, a nota do
  caixa interno (recebido e pago R$ 87.256,80) e sem rolagem a 1616×893; a API de 17/11 dá
  Saídas R$ 15.690,00 e Outros +R$ 10.650,75 com o mesmo saldo final.
- **Não faz:** não mostra o saldo do caixa em dinheiro (a linha do caixa interno é sem saldo);
  o fechamento das 07:30 (rotina `rotinas-silvapacker`, WhatsApp) continua como está e não
  conta tarifa bancária (no painel ela fica em Outros); contas da Holding fora.
  (Até 19/11 "Saídas" era só o que saiu dos bancos, R$ 539,25 em 17/11, e uma nota "Pago em
  dinheiro" ligava ao Total Pago das 07:30.)

## Resumo Financeiro - Regras (Criado em 2026-04-05)

- Total Pago usa filtro de Tipo Operação do próprio Resumo (não per-company)
- Total Recebido vem de income payments (netAmount > 0)
- Lucro Realizado = Total Recebido - Total Pago
- Colunas Disp. Ap. e Disp. Sala (uma coluna só, "Disp.", até 10/11/2026) contam
  apartamento e sala comercial (excluem vagas e boxes) — desde
  09/11/2026 pelo TIPO do cadastro do Sienge (`contaNoEstoque` em
  `src/lib/estoque-resumo.ts`), não mais pelo nome; ver a seção seguinte
- Empresas Finalizadas sempre no final da tabela (case-insensitive)
- Status Ativa/Finalizada vem de Configurações > Empreendimentos
- **"i" de informação em cada coluna (Edielson, 10/11/2026: "deixando o mouse em cima, ele
  mostra de onde vem esse valor ou qual é o cálculo").** Todas as colunas menos Empresa
  têm o ícone ao lado do título; a dica (`Tooltip` do `ui/tooltip`, texto no campo `info`
  da lista de colunas em `executive-dashboard.tsx`) diz o que é e a conta: Lucro
  Realizado = Total Recebido − Total Pago; Lucro Potencial = Total a Receber + Valor
  Estoque; Lucratividade = Lucro Realizado ÷ Total Recebido × 100; Total a Receber =
  parcelas a vencer, sem permuta e sem aluguel (vencida fica em Inadimplência; não segue
  anos/meses). Coluna nova ou regra que mudar: atualizar o `info` junto. Clicar no "i"
  não ordena. Para caber, o título fica em uma linha (`whitespace-nowrap`) e **a seta
  de ordenação aparece só na coluna ordenada**: com a seta apagada em todas, a tabela
  passava 107 px da tela a 1848 px. Sem rolagem lateral a 1848 e 1920 com o menu aberto.
  Por isso o Tetra mostrava Lucro Potencial = Valor Estoque em 10/11: o Total a Receber
  dele é R$ 0,00 (a única parcela em aberto, título 1063, venceu em 20/05/2026).
- **Resumo em três blocos (Edielson, 10/11/2026: "tem que ser algo fácil, porque o Carlos
  Humberto não gosta de muitas coisas. Ele gosta de algo resumido e fácil de entender";
  aprovado pela prévia com "Pode implementar").** NÃO abreviar valores: "ele gosta dos
  valores normais mesmo, completos" (nada de "96,7 mi").
  - Colunas agrupadas, com uma linha de título em cima e uma linha fina separando:
    **Já realizado** (Total Recebido, Total Pago, Lucro Realizado, Margem) · **Ainda a
    entrar** (Total a Receber, Valor Estoque, Ainda a Entrar) · **Disponibilidade** (era "À venda" até o fim de 10/11; Disp. Ap.,
    Disp. Sala, Res.Téc.). Lista em `colunasResumo`/`gruposResumo`. **Desde 16/11/2026 o
    bloco do meio é "Ainda a realizar" (com Ainda a Sair e Lucro a Realizar) e a Res.Téc.
    saiu:** ver "Resumo › Ainda a Sair, Lucro a Realizar e Margem Final".
  - Nomes: "Lucro Potencial" virou **Ainda a Entrar** (é A Receber + Estoque: não desconta
    o que falta gastar na obra, então não é lucro; no Tetra dava R$ 86,4 mi de "lucro"
    com a obra no começo) e "Lucratividade" virou **Margem**. As chaves de ordenação
    continuam `lucroPotencial` e `lucratividade`. Um lucro projetado de verdade teria de
    descontar o Saldo a Realizar do Orçamento: feito em 16/11/2026 (coluna Lucro a Realizar).
  - Margem: verde quando positiva, vermelha quando negativa (`corMargemResumo`), sem a
    barrinha. As faixas antigas (verde só acima de 50 %) deixavam 40,9 % em âmbar e
    12,1 % em vermelho. Percentual com vírgula (`pctResumo`): "14,65%", "-1,9%".
  - A coluna **Status saiu**: as finalizadas ficam embaixo de uma linha "Finalizadas"
    (seguem esmaecidas e no fim da lista).
  - Zero aparece como "-" também em Total a Receber; Valor Estoque mostra **"sem preço"**
    quando a empresa tem unidade à venda e nenhuma com preço (Siena em 10/11).
  - Cartões: Total Recebido · Total Pago · **Lucro Realizado** (era "Saldo"; a margem é o
    selo dele) · **Ainda a Entrar** (era o cartão "Lucratividade"). Desde 16/11/2026 são
    seis (mais Ainda a Sair e Lucro a Realizar).
  - Conferido local com os preços de produção de 10/11 copiados para o banco local só
    para o teste: Valor Estoque R$ 273.050.000,00, Ainda a Entrar R$ 433.218.517,17
    (produção: R$ 433.067.201,54, porque o A Receber do cache local é de 09/11). Sem
    rolagem lateral a 1848 e 1920; a 1366 com o menu aberto continua rolando.
- **Resumo adaptável: compacto no notebook, folgado no monitor (Edielson, 10/11/2026).**
  Pedido: "o Carlos Humberto olha sempre no notebook dele, que é uma tela pequena [...]
  tem um espaço sobrando entre cada coluna [...] nem que os cabeçalhos fiquem em duas
  linhas". A 1ª versão compactou em qualquer tela e pôs cartões e tabela numa coluna
  central de 1240 px; no monitor grande ele achou feio ("meio que ficou feio assim, né?").
  **NÃO voltar à coluna central nem compactar o monitor grande.**
  - **A partir de 1760 px de largura** (`min-[1760px]:`): como ele aprovou antes — largura
    toda, títulos em uma linha, células `px-2 py-2`, linha de total em `text-sm`.
  - **Abaixo de 1760 px:** títulos em duas linhas (`linhas` em `colunasResumo`, com
    `<br className="min-[1760px]:hidden" />`), células `px-1.5` (`px-1` até 1320 px),
    total em `text-xs font-bold`. As colunas não têm largura mínima em nenhuma tela.
  - **Altura**, em dois degraus que não se sobrepõem: de 701 a 820 px de altura da janela
    as linhas vão a `py-1` e os espaços caem; até 700 px, `py-0.5`.
  - Medido local com os valores de produção, menu recolhido: largura mínima da tabela
    1.109 px (era 1.405); sem rolagem lateral nem vertical a 1366×768, 1280×720, 1366×650
    e 1536×864; a tabela termina em 692 px (tela de 768) e 632 px (tela de 650). A 1848 e
    1920 fica na largura toda (1.722 e 1.794 px). Abaixo de ~656 px de altura útil sobra
    uma faixa para rolar. Com o menu ABERTO a 1366 px ainda rola para o lado (1.153 px
    numa área de 1.052 px); o menu agora abre recolhido. O limite de 1760 px é da janela,
    não da área: com o menu aberto entre 1760 e ~1790 px pode faltar largura. Estas
    medidas são da tabela de 11 colunas; as da de 12 colunas (16/11/2026) estão na seção
    "Resumo › Ainda a Sair, Lucro a Realizar e Margem Final".

## Resumo › Ainda a Sair, Lucro a Realizar e Margem Final; Res.Téc. fora (Edielson, 16/11/2026)

- Pedido: "aquela última coluna, que é a reserva técnica, ela não precisa. Pode tirar" e
  "ali [no Ainda a Entrar] nós não estamos considerando ainda também o que tem de pagar
  para esse empreendimento se finalizar. Eu pensei em pegar o saldo do orçamento dele e
  fazer essa conta [...] uma coluna chamada 'ainda a sair' [...] Veja como fica melhor".
- **Res.Téc. saiu** da tabela e do HTML. As reservadas continuam no modal do Estoque
  (filtro "Reservadas"); `qtResTec` segue em `estoque-resumo.ts` por causa do modal.
- **Ainda a Sair** = saldo do Orçamento da obra (orçado − realizado), o número da coluna
  "A Realizar" da aba Orçamento (`budgetData`, sem filtro de anos). Regra em
  `src/lib/resumo-projecao.ts` (`aindaASair`, trava `resumo-projecao.test.ts`): obra
  **finalizada**, **sem orçamento** (não controla orçamento ou sem área) ou **acima do
  orçamento** fica sem valor (traço, com o motivo na dica da célula). Por isso o total da
  coluna é o cartão "Saldo a Realizar" da aba Orçamento, com as mesmas empresas marcadas
  (R$ 263.327.700,60 em 16/11). Não segue anos/meses, como o Total a Receber.
- **Lucro a Realizar** = Ainda a Entrar − Ainda a Sair (`lucroARealizar`), o espelho do
  Lucro Realizado (Recebido − Pago). Pode ficar negativo e aparece em vermelho. O bloco
  "Ainda a entrar" virou **"Ainda a realizar"** (Total a Receber · Valor Estoque · Ainda a
  Entrar · Ainda a Sair · Lucro a Realizar · Margem Final) e "Disponibilidade" ficou com
  Disp. Ap. e Disp. Sala: 13 colunas. Chaves de ordenação novas: `aindaASair`,
  `lucroARealizar` e `margemFinal`.
- **Margem Final** (mesmo dia, vendo a 1ª versão no ar: "Teria espaço? Ficaria bom no
  notebook, logo após o lucro [a] realizar, ter ali mais uma coluna chamada 'margem
  final'"): a margem esperada da obra quando tudo terminar, a Margem da tela levada até o
  fim. `margemFinal` em `resumo-projecao.ts` = (Lucro Realizado + Lucro a Realizar) ÷
  (Total Recebido + Ainda a Entrar) × 100; sem receita nenhuma não há margem (traço).
  Verde/vermelha como a Margem; uma casa na linha, duas no total. Usa os números da linha,
  então só faz sentido com todos os anos marcados (a dica diz). Produção em 16/11 às
  16:27: 135 Jardins 23,8% (Margem do realizado −2,2%) · Palácio 25,3% · Rozza 31,3% ·
  Domus 38,6% · Serenity 18,4% (−17,0% no realizado) · Tetra 26,3% · total **26,34%**. O
  título dela fica em duas linhas também no monitor grande (`sempreDuasLinhas`): em uma
  linha pedia ~45 px a mais e a tabela deixava de caber a 1848 px.
- Produção em 16/11 às 16:27 (as telas que ele mandou): 135 Jardins R$ 42.735.670,61 −
  R$ 7.441.112,38 = R$ 35.294.558,23; total R$ 417.493.064,94 − R$ 263.327.700,60 =
  R$ 154.165.364,34.
- **Cartões: seis**, dois trios espelhados: Total Recebido · Total Pago · Lucro Realizado
  ‖ Ainda a Entrar · Ainda a Sair · Lucro a Realizar. Seis numa linha a partir de 1280 px
  (`xl:grid-cols-6`); abaixo de 1760 px o valor usa fonte menor (`fonteCartaoResumo`) e o
  selo da margem perde a palavra "margem". `CardPainel` ganhou `fonteValor` e o `selo`
  aceita nó, não só texto.
  O cartão **Lucro a Realizar leva a Margem Final no selo** ("margem final 26,34%"), no
  mesmo padrão do Lucro Realizado (Edielson, 16/11/2026: "só faltou essa margem final
  ficar lá no card [...] para ficar no mesmo padrão ali do lucro realizado"). As palavras
  "margem final" só aparecem com janela de 1760 px ou mais E caixa de 1650 px ou mais
  (1848 e 1920 com o menu recolhido); abaixo disso fica só o percentual, senão cortava o
  "a entrar − a sair".
  No ar em 16/11/2026 às 18:01 (Brasília), commit `77e2af7`; em produção, na janela de
  1616 px, o cartão mostra "a entrar − a sair" e "26,34%", sem texto cortado.
- **Cor (mesmo dia, vendo a prévia do HTML: "ainda a entrar numa cor, talvez um azul, e
  ainda a sair [...] tipo um vermelho, mas não um vermelho muito forte [...] ali do total
  pago").** Ainda a Entrar em azul (`corAEntrar`: sky, para não se confundir com o azul do
  Lucro Realizado / Lucro a Realizar) e Ainda a Sair em vermelho suave (`corASair`:
  `#c03f55`; rose-300 no escuro). No HTML: `.az` (#2563eb) e `.sa` (#c03f55) na tabela e
  nos cartões de celular; nos cartões do topo, azul claro e o rosa do Total Pago. Célula
  sem valor mostra o traço em cinza. Antes as duas saíam iguais, em tinta.
- **Letra menor em tela estreita, com o "R$" sempre (Edielson, 16/11/2026: "Prefiro letra
  menor").** Com 13 colunas a tabela pede 1.419 px no modo compacto (uns 10 px a mais com
  os números de produção) e 1.673 px no de monitor grande; no notebook de 1366 px a caixa
  tem 1.240 px. A 1ª versão do dia tirava o "R$" das células em caixa estreita e punha
  "Valores em R$" no canto; perguntado, ele preferiu diminuir a letra. **NÃO tirar o "R$"
  nem abreviar valor para ganhar largura.** Regra em `ajusteTabelaResumo` (classes na
  `<Table>` do Resumo), pela largura da CAIXA e não da janela (consulta de contêiner,
  `[container-type:inline-size]` na caixa do Resumo; vale também com o menu aberto):

  | Caixa (px) | Janela, menu recolhido | Letra | Células |
  |---|---|---|---|
  | 1450 ou mais | 1576 ou mais | 12 px | `px-1.5` |
  | 1310 a 1449 | 1436 a 1575 (1440, 1536) | 11 px | `px-1` |
  | 1215 a 1309 | 1341 a 1435 (**1366**) | 11 px | `px-0.5` e números com `tracking-tight` |
  | até 1214 | até 1340 (1280) | 10 px (título também) | `px-0.5` e `tracking-tight` |

  As faixas não se sobrepõem de propósito, para a ordem das regras no CSS não decidir
  nada. No monitor grande (janela de 1760 px ou mais) com a caixa abaixo de 1700 px (menu
  aberto, ou janela de 1760 a 1825 px) vale a compactação do modo de baixo: células
  `px-1.5`, total em 12 px e títulos em duas linhas. `TableBody` leva
  `[&_td]:whitespace-nowrap`: valor negativo quebrava depois do "-" e a linha dobrava de
  altura. Ao pôr ou tirar coluna, medir de novo a largura mínima de cada faixa (tabela com
  `width: 1px`) e acertar os limites.
- Medido local (Playwright; pagos, recebidos e orçamento iguais aos de produção; o estoque
  local só tem preço no Palácio, então o Lucro a Realizar local sai negativo, que é o pior
  caso de largura), sem rolagem lateral nem vertical em todas: 1920×1080 e 1848×950 (como
  antes: 12 px, total em 14 px, títulos em uma linha; mínimo 1.673 px) · 1760×900 (modo
  compacto, mínimo 1.410 px) · 1700 e 1600 (12 px, mínimo 1.419 px) · 1536×864 e 1440
  (11 px, mínimo 1.285 px) · 1366×768 e 1366×650 (11 px, mínimo 1.200 px numa caixa de
  1.240 px) · 1280×720 (10 px, mínimo 1.108 px numa caixa de 1.154 px). A tabela termina
  em 690 px (tela de 768) e 630 px (tela de 650). Menu aberto: cabe a 1920, 1848, 1760 e
  1536; **a 1366 com o menu aberto ainda rola** (1.108 px numa caixa de 1.052 px). Banco
  local: `company_settings` recebeu em 16/11 a área, o fator e o "controla orçamento" de
  produção (a aba Orçamento local vinha vazia e o Ainda a Sair, todo em traço).
- **HTML:** `LinhaResumoHtml` perdeu `qtResTec` e ganhou `aindaASair` (chega calculado da
  tela); seis cartões em duas fileiras de três (o do Lucro a Realizar leva "margem final
  26,34%", como o do Lucro Realizado leva a margem); tabela de 13 colunas a partir de
  **1366 px** de largura (abaixo, um cartão por empreendimento, com a linha "Margem
  final"), página de até 1440 px e letra da tabela em 11 px abaixo de 1440 px (mínimo
  1.227 px numa caixa de 1.288 px a 1366; 1.311 px em 1.362 px de 1440 para cima). A
  Margem Final é calculada no gerador pela mesma `margemFinal`. O arquivo baixado pelo
  botão bate célula a célula com a tela (12 linhas × 13 colunas).
- **No ar em 16/11/2026 às 17:30 (Brasília), commit `fd1a798`** (`commit.sha` do
  `inspectService` e `deployment` em `done`). Conferido em produção por medida dentro da
  página (janela 1616×893; a captura de tela do Chrome falha): Ainda a Sair de cada obra
  igual a Orçamento › A Realizar, total R$ 263.327.700,60 = cartão "Saldo a Realizar";
  Lucro a Realizar total R$ 154.165.364,34 (135 Jardins R$ 35.294.558,23); tabela de
  1.490 px = caixa (mínimo 1.350 px), com "R$", sem rolagem; seis cartões numa linha.
  (Esse foi o deploy da 1ª versão, a que tirava o "R$" e ainda não tinha a Margem Final.)
- **Versão final no ar em 16/11/2026 às 17:52 (Brasília), commit `af2cd7d`** (Margem Final
  e letra menor com "R$"). Conferido em produção por medida dentro da página: 13 colunas;
  Margem Final 135 Jardins 23,8% · Palácio 25,3% · Rozza 31,3% · Domus 38,6% · Serenity
  18,4% · Tetra 26,3% · total 26,34%; na janela de 1616 px, 12 px com "R$", mínimo
  1.429 px numa caixa de 1.490 px, sem rolagem. Caixa do notebook simulada na própria
  página (largura posta à mão no contêiner), com os números de produção: 1.410 e 1.314 px
  → 11 px, mínimo 1.294 px · **1.240 px (janela de 1366) → 11 px, mínimo 1.209 px** ·
  1.154 px (1280) → 10 px, mínimo 1.116 px; todas cabem.
- **Não feito:** o resultado final do empreendimento aparece só em percentual (Margem
  Final); não há coluna com ele em reais (Lucro Realizado + Lucro a Realizar). Parcela
  vencida continua fora do Ainda a Entrar (fica em Inadimplência), então também fora do
  Lucro a Realizar e da Margem Final.

## Resumo em HTML, no padrão do Fechamento de Caixa (Edielson, 11/11/2026)

- Pedido: "um HTML bonito no mesmo padrão daquele que a gente já manda para o João Paulo
  do fechamento de caixa, para ele ter esse resumo aqui também em forma de HTML".
- Botão **HTML** na barra de filtros da aba Resumo (depois de Meses, onde a aba A Pagar
  tem o "PDF"; não acrescenta linha à tela). Baixa
  `Resumo-Financeiro-Silva-Packer-AAAA-MM-DD.html`: arquivo único, sem script, com o logo
  embutido (`/logo-full.jpg`), que abre igual em qualquer aparelho.
- **Os números são os da tela.** A aba Resumo guarda as linhas que acabou de desenhar em
  `resumoHtmlRef` (ordem, filtros e "sem preço" incluídos) e `baixarResumoHtml` só monta o
  arquivo; nenhuma regra de cálculo nova. Por isso só gera com a aba aberta: não existe
  Resumo calculado no servidor (Total Recebido, Total Pago e Total a Receber são contas
  feitas no navegador).
- Gerador puro em `src/lib/resumo-html.ts` (`montarResumoHtml`), trava
  `resumo-html.test.ts` com as telas de produção de 16/11/2026 às 16:27 (até 16/11 eram as
  de 11/11): Recebido R$ 375.595.583,37 · Pago R$ 320.855.864,42 · Lucro Realizado
  R$ 54.739.718,95 (margem 14,57%) · Ainda a Entrar R$ 417.493.064,94 · Ainda a Sair
  R$ 263.327.700,60 · Lucro a Realizar R$ 154.165.364,34. Para ver o relatório com esses números:
  `RESUMO_HTML_SAIDA=arquivo.html npx tsx src/__tests__/resumo-html.test.ts`.
- Visual = o do `gen_fechamento.py` (repositório `rotinas-silvapacker`, pasta
  `C:\Projetos Clientes\fechamento-caixa-cloud`): cabeçalho azul com logo, 6 cartões
  escuros em duas fileiras (Total Recebido, Total Pago, Lucro Realizado; Ainda a Entrar,
  Ainda a Sair, Lucro a Realizar — eram 4 até 16/11/2026), seções brancas,
  rodapé. **A partir de 1366 px de largura sai a tabela da tela** (os três blocos; 1240 px
  até 16/11/2026, com 11 colunas);
  **abaixo disso, um cartão por empreendimento** e um "Total geral": são 12 números por
  empreendimento, que não cabem em tabela no celular, onde o João Paulo abre o
  fechamento. Finalizadas embaixo de um divisor. A seção "Como ler" repete as contas do
  "i" das colunas: mudou a dica lá, mudar aqui.
- Rodapé: hora em que o arquivo foi gerado e a carga mais ANTIGA entre CP e CR ("Dados do
  Sienge atualizados em…"). O período dos cartões vem do filtro de anos e meses
  (`rotuloPeriodo`).
- Conferido local (Playwright, 1366×768): tabela do arquivo igual à da tela, célula a
  célula (12 linhas × 11 colunas), cartões iguais, tela sem rolagem nova; o arquivo não
  estoura a 1920, 1366, 900, 390 e 360 px.
- **Não feito, à espera do Edielson:** mandar ao João Paulo por link fixo e WhatsApp, como
  o fechamento, e rotina automática. Rotina sem ninguém abrir o painel pede o Resumo
  calculado no servidor, que ainda não existe.

## Resumo › Estoque por unidade: modal editável (Edielson, 09/11/2026)

- Pedido: "o valor do estoque, ao clicar nele, abra um modal com a empresa filtrada e
  com todas as unidades disponíveis", com o valor de cada unidade editável em reais e
  a disponibilidade/reserva ajustável ali mesmo.
- Clicar em **Valor Estoque**, **Disp.** ou **Res.Téc.** de uma empresa abre o modal
  (`src/components/estoque-modal.tsx`): cartões (valor, disponíveis, reservadas, sem
  preço), filtros (Em estoque · Disponíveis · Reservadas · Vendidas e outras · Diferem
  do Sienge · Todas, tipo e busca) e, por unidade, tipo do Sienge, situação e preço.
  O digitado fica pendente e já simulado nos cartões até **Salvar**.
- **Regra única** em `src/lib/estoque-resumo.ts` (trava `estoque-resumo.test.ts`), usada
  pela tabela do Resumo e pelo modal — o total do modal é o número da coluna.
  - Situação em camadas: **manual** (posta no modal) > **tabela comercial** do
    empreendimento > **Sienge**. É a mesma do Quadro Espelho (`aplicarSituacaoManual`
    em `comercial-view.tsx`); a Tabela de Preços mostra a etiqueta "(manual)".
  - Valor da unidade Disponível: preço da **Tabela de Preços** do painel; sem ele, o da
    tabela comercial. **Sem preço não soma nada** (desde 10/11/2026; até então entrava a
    estimativa área × fator × CUB — ver "Valor do estoque = só o preço do painel").
  - **Apartamento e sala comercial** contam em Disp./Res.Téc.; vaga, box e o resto
    ficam fora da conta. Qualquer tipo só soma no valor quando tem preço.
  - Reservada não soma no Valor Estoque (como antes).
- Onde grava (nada vai para o Sienge): preço → `tabela_precos_unidades` pela rota
  `/api/tabela-precos` (com histórico); situação → tabela nova `situacao_manual_unidades`
  (`ensureSituacaoManual` em `db.ts`, nasce na 1ª chamada) pela rota
  `/api/situacao-unidades`. "Sienge/Tabela comercial · X" no seletor apaga o ajuste.
  Editam os **administradores** e quem está em `TABELA_PRECOS_EMAILS`; os demais só veem.
- 1ª publicação (commit `ea71d89`): sem preço, tabela comercial nem ajuste manual os
  números eram os de antes — conferido local com os fatores de produção, iguais à tela
  de produção de 09/11 (135 Jardins R$ 4.019.805,17 e 18/3, Tesla R$ 954.885,00 e 21…).
- **Palácio Elizabeth mudou**: de R$ 10.496.599,46 / 82 disp. para **R$ 55.600.000,00 /
  12 disp.**, porque o Resumo passou a seguir a tabela comercial (12 à venda, com preço).
  As 3102 e 3202 (R$ 10,2 mi) entram por estarem na tabela comercial; no Sienge são
  permuta de R$ 0,01 em nome de João Paulo e Carlos Humberto. 1501, 1502 e 1801 estão
  livres no Sienge e fora da tabela comercial (contam como vendidas). Tudo ajustável no modal.
- **Só apartamentos (Edielson, 09/11: "Sim, só apartamentos").** A regra olhava o NOME
  e a vaga se chama "G 108" no Sienge, então vaga contava como apartamento e era
  estimada por m² (os 82 do Palácio eram 13 apartamentos + 69 vagas). Agora vale o tipo
  do cadastro (`ehApartamento`: "Apartamento" e "Apartamento (Permuta)"; sem tipo, o
  nome). Antes → depois, com os dados de 08/11 e os fatores de produção:
  135 Jardins R$ 4.019.805,17 (18 disp./3 res.) → **R$ 2.537.797,86 (3/2)** ·
  Rozza R$ 381.954,00 (8) → **sem valor (1; a 901 está com área zero no Sienge)** ·
  Serenity R$ 4.653.472,90 (5/6) → **igual (5/2)** · Tesla R$ 954.885,00 (21) →
  **nada (só vagas, salas e boxes)** · Capri R$ 1.193.415,27 (8) → **R$ 862.388,47 (1)** ·
  Siena R$ 3.985.530,84 (23) → **R$ 2.628.416,45 (6)** · Hannover R$ 2.233.065,41 (16) →
  **R$ 1.501.413,43 (3)** · Palácio igual (R$ 55.600.000,00, 12). Vaga, sala e box
  voltam ao valor quando alguém cadastrar o preço no modal.
  O "VGV potencial" e a área do **Comercial › Visão Geral** usam a mesma função (era
  uma cópia da regra do nome): 6.045 m² em 09/11.
- **Salas comerciais também são estoque (Edielson, 09/11: "além dos apartamentos, têm
  salas comerciais que elas devem contabilizar como estoque").** `contaNoEstoque` =
  grupo "Apartamento" ou "Sala comercial" do `grupoDoTipo` ("Salas Comerciais", "Sala
  Comercial (Permuta)" e loja; sem tipo, o nome com SALA/SL/LOJA/LJ). A sala conta em
  Disp./Res.Téc. e, sem preço, soma área × fator × CUB como o apartamento; o VGV
  potencial do Comercial também. `ehApartamento` segue existindo (só apartamento).
  No Sienge em 09/11: 20 salas disponíveis passam a contar — 135 Jardins 6, Esquina
  Bella 4, Siena 4, Tesla 3, Hannover 2 e 1 sala de permuta da Silva ADM (Palácio e
  Capri têm 5 cada, todas vendidas; Rua 2870 tem 3 em proposta). Trava:
  `estoque-resumo.test.ts`. O cartão "Disponíveis" do modal mostra a composição
  ("3 apartamentos · 2 salas comerciais") e "Sem preço" vale para os dois tipos.
- **Administradores editam (Edielson, 09/11: "todos os usuários admin tenham que poder
  mudar ali os valores e editar").** O painel não tinha papel de administrador. Agora a
  sessão leva `admin` (`src/lib/auth.ts`): o login "Administrador" (`ADMIN_USERNAME`)
  e quem chega do Portal com `role: "admin"` no bilhete (`validarBilhetePortal`, trava
  `portal-sso.test.ts`). `podeEditarNaSessao` em `src/app/api/tabela-precos/acesso.ts`
  = administrador OU `TABELA_PRECOS_EMAILS`; vale para estoque do Resumo, Tabela de
  Preços, tabela comercial, condições de pagamento e andamento da obra.
  **Portal manda o papel desde 09/11/2026** (`portal-silva-packer`, commit `bbc0232`,
  serviço `portal` no EasyPanel): `emitirBilhete` assina `role` sempre como "admin" ou
  "user" (`session.user.role` do Portal; ausente conta como "user"). Quem já estava
  logado no Financeiro precisa abrir de novo pelo card do Portal (bilhete novo = sessão
  nova) para a edição liberar. Mudança no Portal se faz em sessão na pasta dele, não daqui.
- **Desde 10/11/2026 o cadastro só no painel vale também para apartamento** e o botão
  chama **Adicionar unidade** (ver "Planilha de disponibilidade do comercial × painel").
- **Sala só no painel (Edielson, 09/11: "pode ser que algumas salas não estejam
  cadastradas no Sienge. Elas podem ser somente aqui pelo painel").** Botão **Adicionar
  sala** no modal do Estoque (quem edita: admin ou `TABELA_PRECOS_EMAILS`). Grava na
  tabela `unidades_painel` (`ensureUnidadesPainel` em `src/lib/db.ts`; campos empresa,
  empreendimento, enterprise_id, unidade, tipo Sala comercial/Loja, área, situação
  Disponível/Reservado/Vendido, preço). Rota `/api/unidades-painel` (GET lista +
  `podeEditar`; POST cria; PUT `{itens:[{id,...}]}` altera; DELETE `?id=` **arquiva**
  com `removido_em`/`removido_por`, nunca apaga). Nada vai para o Sienge.
  - Entra no estoque como `ApiUnit` com **id negativo** (`-id`), via `unidadesComPainel`
    e `precosComPainel` (`src/lib/unidades-painel.ts`). Situação e preço são os do
    cadastro dela (origem "painel"); a tabela comercial não mexe nela. Conta no
    Resumo (Valor Estoque, Disp., Res.Téc., Lucro potencial), no modal e no VGV
    potencial do Comercial › Visão Geral. Quadro Espelho e Tabela de Preços **não**
    mostram (lá é só Sienge).
  - **Duplicada:** mesmo empreendimento (enterpriseId, ou nome se não houver) e mesmo
    nome por `chaveDoNome` (maiúsculas, sem acento, sem zero à esquerda: "Sala 1" =
    "SALA 01") → a do Sienge vale, a do painel sai da conta e o modal mostra aviso com
    "Tirar a do painel". O formulário já bloqueia cadastrar nome que existe no Sienge
    ou repetido no painel; o servidor bloqueia repetida no painel (409).
  - Venda de verdade (contrato, recebíveis) continua exigindo a unidade no Sienge:
    cadastrar lá com o mesmo nome e a do painel cai sozinha.
  - Trava: `src/__tests__/unidades-painel.test.ts`. Teste local de 09/11 (banco
    `spapi-sp-db`): cadastrar SALA 08 com R$ 450.000,00 levou o 135 Jardins de
    R$ 5.014.312,64 / 9 disp. para R$ 5.464.312,64 / 10 disp.; reservar tirou do
    valor; "Sala 1" duplicada da SALA 01 não contou e mostrou o aviso; leitor recebe 403.
- **Abre só com apartamentos e "Liberar unidade" (Edielson, 10/11/2026).** Pedidos: "que
  venham sempre já em padrão somente os apartamentos" e "alguns apartamentos que são do
  João Paulo e do Carlos Humberto, eles, de vez em quando, colocam em disponibilidade
  [...] no Sienge não está, mas nessa tabela aqui que eles usam vai estar" (planilha
  "Relação apartamentos" do comercial); "vai acontecer para vários empreendimentos".
  - O seletor de tipo do modal abre em **Apartamento** (`grupoInicialDoModal` em
    `estoque-resumo.ts`), decidido uma vez, na abertura. Se a lista com que ele abre (em
    estoque, disponíveis ou reservadas) não tem apartamento — o estoque da Tesla é só
    sala, vaga e box — abre com todos os tipos, senão viria vazia. Os cartões do topo
    continuam sendo os da empresa inteira (os números da linha do Resumo, com as salas).
    Sala recém-cadastrada por "Adicionar sala" troca o tipo para Sala comercial, para
    aparecer na lista.
  - Botão **Liberar unidade** (ao lado de "Adicionar sala", só para quem edita; também o
    link "Falta alguma unidade que está à venda?" no fim da lista): busca pelo número e
    "Liberar" põe a situação manual **Disponível** — a mesma `situacao_manual_unidades`
    de 09/11, sem tabela nem rota nova, e nada vai para o Sienge. Vale em qualquer
    empresa. Sem busca a lista traz só as reservadas no Sienge; a vendida (apartamento
    de sócio; no 135 Jardins o contrato é `TER-JAR.*`) aparece ao digitar o número, com
    o contrato que a segura. Segue o tipo escolhido no filtro. Fica pendente até
    **Salvar**, como o resto do modal; a linha mostra "liberada no painel · no Sienge:
    Reservado". Desfazer = escolher "Sienge · …" no seletor da linha.
  - Regra em `candidatasALiberar`, `situacaoParaLiberar` e `liberadaNoPainel`
    (`estoque-resumo.ts`, trava no item 7 de `estoque-resumo.test.ts`). Unidade
    cadastrada só no painel não é candidata (a situação dela é a do cadastro).
  - 135 Jardins em 10/11: 2901 e 2902 estão em **Reserva Técnica** no Sienge, por isso
    caíam em "Reservadas" e não em "Disponíveis". Teste local (dados de 08/11), liberando
    as duas a R$ 4.250.000,00: Disp. 9 → 11, Res.Téc. 2 → 0, Valor Estoque
    R$ 5.014.312,64 → R$ 13.514.312,64.
- **Disp. Ap. e Disp. Sala (Edielson, 10/11/2026: "essa disponibilidade do 135 Jardins de
  11, ela é 5 apartamentos e 6 salas [...] coloque uma coluna para cada um").** A coluna
  única "Disp." do Resumo virou duas, uma depois da outra: **Disp. Ap.** e **Disp. Sala**
  (`qtDispApto` e `qtDispSala` em `totaisDoEstoque`; `qtDisp` continua sendo a soma e é o
  cartão "Disponíveis" do modal). Sala = grupo "Sala comercial" do `grupoDoTipo`; o resto
  do que conta é apartamento. Clicar numa abre o modal em Disponíveis já no tipo da
  coluna (`tipoInicial` do `EstoqueModal`; se a empresa não tem unidade do tipo, vale a
  regra de abrir em apartamentos). Res.Téc. continua uma coluna só (apartamento + sala).
  Trava: itens 1, 7 e 8 de `estoque-resumo.test.ts`. Local em 10/11 (dados de 08/11, sem
  as liberações de produção): 135 Jardins 3 e 6, Tesla – e 3, Siena 6 e 4, Hannover 3 e
  2; total 32 e 15 (os 47 da coluna antiga). A 1366 px com o menu aberto a tabela do
  Resumo já rolava para o lado antes (11 colunas) e continua rolando.
- **Valor do estoque = só o preço do painel (Edielson, 10/11/2026: "nós vamos considerar
  o valor do estoque, o valor que nós colocarmos aqui no painel. O que vem ali do estoque
  do Sienge não está nada certo [...] enquanto não for ajustado lá no Sienge, nós vamos
  trabalhar somente com o valor aqui do painel").** NÃO voltar a estimar sem pedido.
  - `valorEstoque` em `linhasDeEstoque` = preço (Tabela de Preços do painel, senão tabela
    comercial; unidade do painel, o do cadastro dela) se a unidade está Disponível; sem
    preço, **0**. Saíram a estimativa área privativa × fator × CUB (a área vinha do
    Sienge, zerada no Domus e errada em parte da Rozza), os campos `estimativa`/`estimado`
    da linha, `estimadas`/`valorEstimado`/`semValor` dos totais (agora `semPreco`:
    apartamentos e salas disponíveis sem preço, que contam e não somam) e `fator`/`cub`
    do `ContextoEstoque` e do `EstoqueModal`.
  - Na tela: a coluna "No estoque" do modal mostra o preço ou "sem preço" (não há mais
    "≈"); o cartão "Sem preço" diz quantas faltam; digitar em "Preço de tabela" ajusta
    na hora o cartão "Valor do estoque" e grava no Salvar. Valor Estoque e Lucro
    Potencial do Resumo somam só o que tem preço; a dica da célula diz quantas têm e
    quantas não.
  - Local em 10/11 (banco local só tem os preços da tabela comercial do Palácio):
    Valor Estoque total R$ 86.091.539,48 → R$ 45.400.000,00 (Palácio, 10 com preço; a
    1801 sem preço não soma); as demais empresas ficam com "-" até terem preço. Em
    produção fica o que estiver digitado lá (no 135 Jardins havia R$ 4.250.000,00 em 5
    apartamentos).
  - **VGV potencial do Comercial › Visão Geral também (Edielson, 10/11: "Sim, trocar").**
    Era a estimativa área × fator × CUB sobre o estoque cru do Sienge; agora é
    `totaisDoEstoque(linhasDeEstoque(...)).valorEstoque` com as empresas do filtro do
    Comercial — o mesmo Valor Estoque do Resumo (situação com tabela comercial e ajuste
    manual, unidades só do painel, preço do painel). A nota do cartão diz quantas
    unidades têm preço e quantas não somam; a "Área privativa" passou a somar as mesmas
    unidades (apartamentos e salas disponíveis). Local: R$ 45,4 mi, igual ao total do
    Resumo. O Orçamento (m² × fator × CUB) não tem relação com isto e não mudou.
  - Trava: itens 1 a 5 de `estoque-resumo.test.ts` e 3 e 7 de `unidades-painel.test.ts`.
- **Aviso quando o filtro de tipo esconde valor (Edielson, 10/11/2026: "No Hannover, por
  que tá dando 3 milhões se está tudo sem preço?").** Os cartões do modal são da empresa
  inteira e a lista segue o filtro de tipo (que abre em Apartamento): no Hannover o
  cartão dizia R$ 3.000.000,00 (2 salas a R$ 1.500.000,00) e a lista, só de apartamentos,
  não tinha preço nenhum. Agora, quando o tipo filtrado deixa de fora unidade disponível
  com preço, aparece uma faixa âmbar entre os filtros e a lista: "A lista mostra só
  apartamentos. R$ 3.000.000,00 do valor do estoque estão em 2 salas comerciais, que não
  aparecem aqui", com os atalhos **Ver salas comerciais** (só quando o valor está num tipo
  só) e **Ver todos os tipos**. Sem valor escondido não há faixa. O cartão "Valor do
  estoque" passou a dizer o tipo ("2 salas comerciais com preço no painel"). Regra em
  `valorForaDoTipo` e `pluralDoGrupo` (`estoque-resumo.ts`, trava no item 9 do teste).
- `InputReais` saiu de `tabela-precos-view.tsx` para `src/components/input-reais.tsx`
  (compartilhado). `/api/situacao-unidades` ainda não está no MCP.

## Planilha de disponibilidade do comercial × painel (Edielson, 10/11/2026)

- O comercial da Silva Packer mantém a planilha "Relação apartamentos" (uma aba por
  empreendimento, colunas APTO e NOMES): **linha sem nome = à venda**; linha com nome =
  unidade de sócio (no Tetra, também permuta e cliente), fora da venda. Só apartamentos.
  A versão de 10/11/2026 chegou como `Disponibilidade.xlsx` (pasta Downloads da máquina
  do Edielson); a `Disponibilidade Estoque.xlsx` do OneDrive da Silva Packer é a antiga
  (02/10/2025, outro formato, com STATUS e VALOR) e **não vale mais**.
- **Palácio Elizabeth aplicado em 10/11** ("as disponibilidades são essas em branco"): a
  lista de disponíveis da tabela comercial passou de 12 para **11**: 102, 201, 301, 401,
  501, 502, 601, 602, 701, 1202, 1801. Saíram 402, 3102 e 3202 (unidades de sócio);
  entraram 701 e 1801. Ajuste único do `scripts/migrate.js`
  (`scripts/dados/disponibilidade-palacio-2026-11-10.json`): troca só `disponiveis`,
  mantém preços e entrega; a tabela `ajustes_aplicados` guarda a marca (não roda de novo)
  e o valor de antes (para desfazer). Depois, quem manda é a tela Tabela de preços.
  Trava no fim de `tabela-comercial.test.ts`. Local: Disp. Ap. 12 → 11 e Valor Estoque
  R$ 55.600.000,00 → R$ 46.152.290,23 (10 a preço de tabela = R$ 45.400.000,00 + a 1801
  pela estimativa, R$ 752.290,23, porque não tem preço). **701 está Vendida no Sienge**
  (contrato PALACIO.701) e livre na planilha.
- **Cruzamento das outras abas com o Sienge (`/units` de 10/11, 1.438 unidades, igual ao
  cache de 08/11):**
  - 135 Jardins (5 livres) e Capri (1): batem com o painel (no 135, com a 2901 e a 2902
    liberadas à mão em produção).
  - Serenity (5 livres): bate na conta se "Cobertura" for a **2401** (no Sienge não há
    unidade chamada cobertura; a 2401 está Disponível e fora da planilha).
  - **Domus, Rozza e Tetra: o Sienge só tem cadastrados os apartamentos vendidos.** Dos
    livres da planilha, não existem no Sienge: Domus 15 (101, 102, 201, 202, 301, 302,
    1102, 1202, 1302, 1602, 1701, 2302, 2502, 2602, COBERTURA), Rozza 10 (101, 102, 201,
    202, 501, 502, 902, 1002, 1701, 1702) e Tetra 17 (101, 401, 501, 601, 801, 901, 1201,
    1301, 1401, 1501, 1601, 1701, 1801, 1901, 2001, 2301, 2401) = **42 apartamentos**.
    Por isso o Resumo mostrava Domus 1, Rozza 1 e Tetra 0, e "Liberar unidade" não
    resolvia (não há unidade para liberar).
  - **Os 42 foram cadastrados só no painel (Edielson, 10/11: "Sim, só no painel").** O
    cadastro do painel passou a aceitar **Apartamento** (`TIPOS_PAINEL`; o botão do modal
    virou **Adicionar unidade** e abre em Apartamento quando o filtro está em
    apartamentos). Carga única do `scripts/migrate.js`
    (`scripts/dados/apartamentos-painel-2026-11-10.json`) em `unidades_painel`:
    Apartamento, Disponível, sem preço; `ajustes_aplicados` guarda os ids criados (desfaz
    arquivando esses ids). A tabela `unidades_painel` entrou no `schema.sql` (mesma
    definição do `ensureUnidadesPainel`) porque a carga grava nela. Área: Rozza 145 m² e
    Tetra 180 m² (a dos apartamentos desses prédios que estão no Sienge); **Domus 0**,
    porque nenhum apartamento do Domus tem área no Sienge — conta em Disp. Ap. e fica
    sem valor até ter preço. Trava: itens 7 e 8 de `unidades-painel.test.ts`.
    Local (dados de 10/11): Rozza Disp. Ap. 1 → 11 e Valor Estoque – → R$ 6.922.916,25;
    Domus 1 → 16 (os 15 + a 1502 do Sienge) e sem valor; Tetra 0 → 17 e
    R$ 14.609.740,50; total do Resumo Disp. Ap. 31 → 73 e Valor Estoque
    R$ 64.558.882,73 → R$ 86.091.539,48 (valores por estimativa, que saiu no mesmo dia:
    hoje esses apartamentos só somam com preço digitado). Como toda unidade do painel, não aparecem no
    Quadro Espelho nem na Tabela de Preços (lá é só Sienge); preço se põe no modal
    Estoque. Quando um deles for cadastrado no Sienge com o mesmo nome, vale o do Sienge
    e o modal avisa para tirar o do painel.
  - Domus: a 1901 está livre na planilha e Vendida no Sienge (DOMUS.1901); a 1502 está
    Disponível no Sienge e fora da planilha.
  - Hannover: aba vazia, mas o Sienge tem 3 apartamentos Disponíveis (201, 801, 802).
    Siena não tem aba e tem 6 Disponíveis no Sienge. Tesla não tem aba (só salas).
  - Alterado no painel em 10/11: Palácio e os 42 de Domus, Rozza e Tetra. Hannover,
    Siena, a 1901 e a 1502 do Domus, a 701 do Palácio e a cobertura do Serenity ficaram
    como estão, à espera de resposta do Edielson ou do comercial.

## Visão Geral - Regras (Criado em 2026-04-01)

- Aba padrão ao abrir o Painel Executivo
- Saldo Bancário carregado junto com a Visão Geral (não só na aba Saldos)
- Fluxo de Caixa Projetado: saldo atual + recebimentos previstos - pagamentos previstos
- Período selecionável: 30d, 60d, 90d, 4m, 6m, 1a
- Dois modos de gráfico: Projetado (área) e Entradas x Saídas (barras + linha)
- Insight cards: Ponto Crítico, Cobertura de Caixa, Saldo projetado no final

## Filtros por Aba

- **Nenhuma aba herda filtro de outra (Edielson, 10/11/2026: "cada aba tem que ser
  individual, sem herdar nada dos filtros das anteriores").** Grupo = `getTabGroup`:
  CP (a-pagar, pagas, atrasadas, calendário de pagamento) e CR (a-receber, recebidas,
  inadimplência, calendário de recebimento) dividem filtro dentro do grupo; Geral,
  Orçamento, DRE, Saldos, Resumo, Indicadores e Comparativo são um grupo cada.
- Aba já aberta nesta visita ao Painel volta como foi deixada (`perTabCompanies` +
  `perTabFilters`: empresas, anos, meses, dias, tipo doc, tipo operação, nº documento,
  vencimento e empresa clicada). Aba aberta pela 1ª vez abre no PADRÃO DELA
  (`aplicarPadraoDaAba`, via `padraoPendente`, só depois da carga completa): o "Salvar
  padrão" daquela aba (`dashboard_<filtro>_<grupo>`, só valores que existem nos dados
  da seção), senão o padrão do painel = obras (sem holding/administradora/construtora/
  empreendimentos/galpão), tipos de documento sem previsão, últimos 10 anos + o atual,
  tipos de operação sem `OP_TYPES_FORA_DO_PADRAO`, sem mês/dia/vencimento/clique. O X
  da barra de filtros faz o mesmo. As chaves globais antigas `dashboard_default_*` não
  são mais lidas pelo Painel (o Comercial ainda lê `dashboard_default_years`).
- **Resumo** (`resumo_v2` nas chaves salvas, padrão salvo antes de 10/11 não vale):
  abre para todo mundo com as 10 obras, os 26 tipos de documento e os 11 anos. Antes,
  aberto depois do CR, ficava com os 7 tipos de documento do CR: Total Pago do 135
  Jardins R$ 38.480.600,27 em vez de R$ 98.581.904,25 (local, dados de 08/11).
- **Movimento Bancário sempre no padrão:** antes o tipo de operação era montado quando
  o CP chegava, antes dos movimentos bancários, e numa carga do zero o "Movimento
  Bancário" ficava de fora — o Total Pago perdia os avulsos (135 Jardins: −R$ 1.281,14
  = Aviso de Lançamento 1.253,98 + Taxa 25,08 + tarifa de boleto 2,08). Agora o padrão
  só entra com a carga completa.
- Conferido em 10/11 com Playwright local (CP com anos mexidos → Resumo; CR → Resumo;
  volta ao CP mantém os anos dele; X volta ao padrão). Não há teste automático no repo.

## Autenticação

- **Toda /api exige login desde 03/12/2026.** `src/middleware.ts` cobre `/api/:path*`: sem
  token do NextAuth responde 401 em JSON (as telas seguem redirecionando para /login). Até
  então o middleware só cobria as telas, e 13 rotas sem checagem própria respondiam a
  qualquer um: `dre-supplementary` (GET e **POST: qualquer um sobrescrevia o DRE**),
  `dre-excel-validation`, `sync-excel-dre`, `tabela-precos` (+ `historico`, `reajuste`),
  `tabela-comercial`, `condicoes-pagamento`, `situacao-unidades`, `unidades-painel`, além de
  `health`, `mcp` e `cron/*`. As exceções ficam em `src/lib/api-publica.ts`, cada uma com o
  motivo (trava `api-publica.test.ts`): `/api/auth/*` (login), `/api/health`, `/api/mcp`
  (token `MCP_API_TOKEN` na rota), `/api/cron/*` (`CRON_SECRET` na rota) e o **POST de
  `/api/dre-supplementary` com o cabeçalho `x-dre-sync-key`**, que a rota compara com a
  variável `DRE_SYNC_KEY` (sem a variável, ninguém grava; nem com sessão). Rota nova que
  precise ficar fora do login entra em `api-publica.ts` com o motivo.
- **DRE do Excel (`dataSource: 'excel'`) chega pelo PC do Edielson:** às 06:00 o
  `db-downloader-main` baixa os dois Excel do Sienge para o OneDrive; às 08:00 a tarefa do
  Windows "DRE Excel Sync" roda `scripts/dre-sync-oculto.vbs` → `scripts/sync-excel-to-production.js`,
  que manda 2020 até o ano corrente para `POST /api/dre-supplementary` de produção (EasyPanel)
  com a chave do arquivo `.env.dre-sync.local` (fora do git; mesmo valor de `DRE_SYNC_KEY` no
  serviço `spapi`). Pasta do OneDrive pela variável `OneDriveCommercial`/`OneDrive` (sem usuário
  fixo). Sai com código 1 em qualquer falha, e o `.vbs` repassa o código ao agendador (o
  `conhost --headless` de antes devolvia sempre 0). Log em `logs/dre-sync.log`, última rodada
  em `last-excel-sync.json`. Parado de set/2026 a 03/12/2026 (caminho `C:\DTSIENGE` e usuário
  `Usuario` do PC velho, URL do Railway): só tinha jan–set/2026. Opções: `--ano=2026`,
  `--local`, `DRE_SYNC_URL`.
- **DRE (API) em paralelo, só para o Edielson (03/12/2026: "pode, mas só para mim [...] o
  Carlos Humberto não precisa ver essa versão da API").** A aba "DRE (API)" do Painel e
  `/api/dre-api/*` só abrem para os e-mails de `DRE_API_EMAILS` (vírgula; sem a variável,
  ninguém; `podeVerDreApi` em `src/lib/dre-api-acesso.ts`, trava `dre-api-acesso.test.ts`;
  `/api/dre-api/acesso` diz à tela se mostra o botão). A regra da API segue o relatório do
  Sienge: soma os movimentos bancários com conta do cache `all:` (bruto, retenções,
  acréscimos, descontos, resgate; sinal E/S; `financialCategoryRate`), por empresa × conta ×
  mês do movimento (`dre-api-calculo.ts`); o cache `all:` se renova sozinho com mais de 24 h.
  Em 03/12: SP 4.116/4.116 células iguais ao relatório; Holding 281/285 (nov, baixas de
  aluguel ainda fora da planilha). **Comparação diária:** depois do sync das 08:00,
  `sync-excel-to-production.js` roda `resumoDiario` de `scripts/comparar-dre-api-relatorio.js`
  e manda no DT JARVIS (gateway de `C:/whatsintegrado/.env.local`), com os dias seguidos a
  100% em `logs/dre-comparacao-historico.json`; `--sem-comparacao` pula. Só à mão:
  `node scripts/comparar-dre-api-relatorio.js --jarvis --sem-enviar`. A fonte padrão continua
  `excel`; trocar e aposentar o sync é decisão do Edielson (meta: 10 dias úteis a 100%).
- Administrador (09/11/2026): `session.user.admin` = login "Administrador" ou bilhete do
  Portal com `role: "admin"`. Ver "Resumo › Estoque por unidade".
- NextAuth com dois providers: Google OAuth + Credentials
- Credentials: verifica env vars (ADMIN_USERNAME/PASSWORD) depois banco PostgreSQL (tabela users)
- Senhas em bcrypt hash
- Usuários criados via script: `node scripts/seed-user.js "Nome" "email" "senha"`
- Seed automático no migrate.js para usuários padrão

## Detalhe sempre em janela central grande, nunca na lateral (Edielson, 16/12/2026)

- Pedido: "SIM TUDO MODAL CENTRAL GRANDE". Todo detalhe do financeiro (título em
  `contas-table.tsx`, extrato do credor e do cliente) e o histórico da Tabela de Preços abrem
  numa janela no centro da tela, do mesmo tamanho: `CLASSE_JANELA` = 96 % da tela até 1152 px
  de largura e 92 % da altura. NÃO voltar ao painel lateral nem à linha expandida.
  `Sheet` fica só para o menu do celular (`header.tsx`).
- Peças em `src/components/painel-detalhe.tsx`: `JanelaDetalhe` + `CabecalhoJanela` +
  `CorpoJanela`. Só o corpo rola; título, ações e X ficam à vista. Janela que monta o próprio
  `DialogContent` usa `CLASSE_JANELA` e `useFocoDeVolta()` (devolve o foco à linha ou ao botão
  que abriu; o Radix não faz isso em janela aberta por estado). Fecha no X, no Esc e clicando
  fora; janela sobre janela fecha só a de cima.
- As listas "Detalhamento" do Painel Executivo já eram centrais e vão até 1400 px
  (`modalTabelaClass`), porque são tabelas largas.
- No celular as tabelas de dentro rolam para o lado na própria caixa; no histórico de preços o
  motivo e o autor ficam embaixo da data, para o De e o Para caberem.

## Dark Mode

- next-themes com classe "dark" no HTML
- Botão sol/lua no header para alternar
- Vermelho suave no dark: `dark:text-red-300/60` ou `dark:text-red-300/70`
- SVG charts usam #f87171 (red-400) em vez de #ef4444/#dc2626

## Stack
- Next.js 14 (App Router) + TypeScript
- PostgreSQL (Railway production)
- Tailwind CSS + shadcn/ui
- Sienge API para dados financeiros (outcome, income, bank-movements, accounts-balances, companies, units, sales-contracts)
- Excel como fonte primaria para DRE (sync diario via Task Scheduler)
- next-themes para dark mode
- bcryptjs para hash de senhas
- Recharts para gráficos (BarChart, AreaChart, ComposedChart, LineChart)
