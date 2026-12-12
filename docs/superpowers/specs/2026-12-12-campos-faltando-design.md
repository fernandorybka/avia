# Destacar os campos que faltam — design curto

Etapa 2 das melhorias do formulário de gerar documento (ver
`2026-12-12-preenchimento-campos-design.md`).

**Por quê:** ao carregar uma pessoa para um modelo novo, alguns campos ainda não
existem no cadastro dela; hoje é preciso procurá-los olhando a tela inteira.

**Comportamento (aprovado):**
- Vale quando uma pessoa escolhida em "Carregar cadastro de pessoa" terminou de carregar. No formulário em branco, nada é destacado.
- Campo vazio: borda âmbar e a nota "falta preencher"; some quando é preenchido. Vermelho continua só para o erro ao gerar. Datas já vêm preenchidas, então não contam.
- Aviso no topo do formulário: "Faltam N campos para <nome>" (singular "Falta 1 campo…") com o botão "Ir para o próximo"; sem nada faltando, "Tudo preenchido".
- Ao carregar a pessoa, o cursor vai ao primeiro campo vazio. A ordem dos campos não muda.
- Enter num campo (em qualquer caso, inclusive formulário em branco) vai ao próximo campo vazio; só gera quando nenhum outro falta.

**Abordagens:** lógica pura (o que falta, qual o próximo) em `lib/field-kinds/missing.ts`, com testes; o formulário só mostra. Alternativa descartada: calcular no componente, sem testes.

**Não objetivos:** mudar a ordem dos campos; mudar a validação ao gerar.
