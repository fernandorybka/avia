# Borderô · Análise: recorte e "Detalhar por"

> Data: 2026-12-08 · Mockup aprovado: `.superpowers/brainstorm/58744-1796751339/content/analise-v4.html` (com os ajustes da seção "Depois da v4")

## Por quê

Abaixo do gráfico, a Análise empilha até cinco tabelas abertas (evento, espetáculo, tipo, cidade, local), sem ordenação, e o foco se perde. O que mais interessa hoje é o **total de apresentações e de público e como evoluem**. A exploração profunda fica para depois, inclusive com um agente de IA externo, a partir da exportação em Markdown.

## Objetivos

- Uma tabela por vez, escolhida por abas.
- Explorar clicando: barra do gráfico ou linha da tabela vira um **recorte** que vale para a página toda.
- Ordenar a tabela pelos cabeçalhos.
- Valores visíveis no gráfico, não só no hover.
- Exportar o recorte atual em `.md`.

## Fora do escopo (anti-objetivos)

- Comparações e interpretações prontas: cartões de destaque, "+X% vs média", verde/vermelho de acima/abaixo, etiquetas "novo". Foram testados no mockup e recusados.
- Mudanças no banco ou nas fórmulas de `lib/bordero.ts`.
- Gráfico empilhado/colorido por dimensão (abordagem C, descartada por ora).

## Abordagens consideradas

- **A. Abas com uma tabela por vez**, gráfico independente. Simples, mas não ajuda a ver "o que afeta" a evolução.
- **B. A + recorte da página toda** (escolhida). Clicar em "Festival" e ver a evolução só dos festivais, depois trocar de aba dentro desse recorte. Cruza duas dimensões sem mais tabelas.
- **C. A + gráfico colorido por dimensão.** Mostra composição, mas vira ruído com muitas categorias.

## Desenho

De cima para baixo:

1. **Filtro de espetáculo**: o `ShowFilter` atual, no mesmo lugar e com o mesmo visual (Todos + um chip por espetáculo).
2. **Barra de recorte**, logo abaixo, presa ao topo ao rolar (`sticky`).
   - Sem recorte: texto discreto "clique numa barra ou numa linha para recortar".
   - Cada recorte é um chip `Dimensão Valor ×`; "limpar" tira todos (não mexe no espetáculo).
   - Um valor por dimensão; dimensões diferentes se somam (E). Clicar de novo no mesmo item tira o recorte; clicar em outro item da mesma dimensão troca.
   - Dimensões: Ano (vem do gráfico), Evento, Tipo, Cidade, Local. Na aba Espetáculo, clicar numa linha seleciona aquele espetáculo no `ShowFilter` (não vira chip).
   - À direita: botão **Exportar recorte (.md)**, que usa `performancesToMarkdown` com as apresentações do recorte (`values: true`, `byYear: true`) e um subtítulo descrevendo o espetáculo e os recortes.
3. **Indicadores**: os 6 cartões de hoje, sem mudança de conteúdo ou de visual. Passam a refletir espetáculo + recorte.
4. **Gráfico**: mesmo componente e controles de hoje (medida e granularidade), com:
   - **Linha tracejada de média** (média dos períodos não vazios do que está à mostra) com rótulo "média X" à direita.
   - **Recorde em roxo**: a barra de maior valor fica roxa, com o valor em negrito e ★. As demais mantêm a cor atual.
   - **Valores nas barras**: em Ano, todas as barras mostram o valor em cima, compacto ("3,4 mil", "R$ 12 mil"). Em Mês e Apresentação, só o recorde mostra o valor; o resto fica no hover.
   - **Clique**: em Ano e em Mês, recorta pelo ano da barra. Em Apresentação, não recorta.
   - O gráfico aplica espetáculo e todos os recortes, menos o de ano: o ano escolhido fica destacado e os outros esmaecidos, para não perder o contexto.
5. **Detalhar por**: um cartão com abas Evento · Espetáculo · Tipo · Cidade · Local, cada aba com a quantidade de itens. A aba Espetáculo some quando há um espetáculo escolhido.
   - Colunas: nome (com o subtítulo de hoje: espetáculo no evento, cidade no local), Apres., Público (número + barrinha âmbar proporcional ao maior da tabela), Média.
   - Botão "+ colunas de dinheiro" mostra: Início (só Evento e Espetáculo), Bilheteria, Cachê, Resultado, Por apres., R$/espect.
   - **Ordenação só pelos cabeçalhos** (clique ordena; clique de novo inverte). Sem botões de ordenar fora da tabela.
   - Mostra os 8 primeiros; "ver todos (N)" / "mostrar só os 8 primeiros".
   - **Recorde em roxo**: a linha com a maior média (entre as com 3+ apresentações) ganha faixa roxa à esquerda e etiqueta "recorde".
   - **Amostra pequena**: linhas com 1–2 apresentações em cinza, com legenda curta.
   - Clicar numa linha recorta por ela; a linha recortada fica marcada.

## Decisões minhas (pode corrigir)

- Aba inicial: **Evento**, ordenada por **Início** (mais recente primeiro), como a antiga aba Totais. Nas outras abas, a ordem inicial é **Público** decrescente.
- Espetáculo, recortes, aba e ordenação ficam na **URL** (`?show=…&ano=2019&tipo=Festival&aba=cidade&ordem=media`), com `router.replace`: recarregar mantém a tela e dá para guardar o link.
- Roxo: um token novo de cor (claro e escuro) em `globals.css`, usado só para recorde.
- No celular, as abas rolam na horizontal e as colunas de dinheiro continuam opcionais.

## Para quem for construir

- A lógica de agrupamento já existe (`groupByEvent`, `groupByCity`…). Ordenação, top 8, recorde e amostra pequena devem ser funções puras e testadas em `lib/bordero.ts` (ou num `lib/bordero-analysis.ts`), no padrão dos `*.test.ts` atuais.
- `BorderoAnalysis.tsx` hoje tem tudo num arquivo; vale separar `TimeChart`, a barra de recorte e o "Detalhar por" em componentes próprios em `components/bordero/`.
