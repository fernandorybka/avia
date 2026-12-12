# Preenchimento do formulário de gerar documento — datas e máscaras

Etapa 1 de uma série de melhorias no formulário de gerar documento
(`components/TemplateForm.tsx`). As próximas, já escolhidas: CEP/CNPJ que
preenchem o endereço, dados do projeto, destaque do que falta, valor por extenso.

## Por quê

Hoje todo campo é texto livre e obrigatório. Datas são digitadas à mão em todo
documento, e CPF, CNPJ, CEP, telefone e valores chegam ao documento com a
formatação que a pessoa lembrou de digitar, sem nenhuma conferência.

## Objetivos

- Campos de data já vêm com a data de hoje.
- CPF, CNPJ, CEP, telefone e valores são formatados enquanto se digita.
- CPF, CNPJ e e-mail inválidos são apontados antes de gerar.

## Não objetivos

- Buscar endereço por CEP/CNPJ, dados do projeto e valor por extenso (próximas etapas).
- Mudar como os valores são guardados no banco ou criptografados.
- Mudar quais campos são obrigatórios.

## Anti-objetivos

- Travar a geração por causa de um dado antigo ou fora do padrão: a validação
  avisa, não bloqueia.
- Uma máscara que atrapalhe quem cola ou corrige um valor no meio do texto.

## Abordagem

Um módulo puro em `lib/` que, a partir do `fieldKey` (já normalizado pelo
catálogo de coringas, ex.: `MÊS ATUAL` → `MES_ATUAL`), dá o tipo do campo e,
para cada tipo: valor inicial, formatação ao digitar e validação. O formulário
só consulta esse módulo. Testado com `node:test`, como o resto de `lib/`.

Alternativa descartada: regras escritas direto no `TemplateForm` — mais difícil
de testar e o arquivo já é grande.

## Regras por campo

| Campo | Comportamento |
|---|---|
| `DIA` | dia de hoje, dois dígitos (`05`) — *minha decisão* |
| `MES`, `MES_ATUAL` | mês por extenso, minúsculo (`dezembro`) |
| `ANO` | ano com quatro dígitos |
| `DATA` | data por extenso (`12 de dezembro de 2026`) — *minha decisão sobre o formato* |
| `CPF` | `000.000.000-00`; aviso se o dígito verificador não bate |
| `CNPJ` | `00.000.000/0000-00`; aviso se o dígito verificador não bate |
| `CEP`, `ENDERECO_CEP` | `00000-000` |
| `TELEFONE` | `(00) 0000-0000` ou `(00) 00000-0000` |
| `EMAIL` | aviso se malformado |
| `VALOR` e `VALOR_*` (exceto `*_EXTENSO`) | `1.234,56`: pontos no milhar inseridos ao digitar, vírgula decimal digitada pela pessoa, até duas casas; ao sair do campo completa `,00` — *minha decisão* |

- Datas: preenchidas com hoje sempre, inclusive ao carregar uma pessoa, e
  continuam editáveis. O "Salvar" delas começa desligado.
- `DATA` entra no catálogo de coringas.
- Valores guardados sem formatação aparecem formatados ao carregar a pessoa.
- Avisos em amarelo abaixo do campo; não impedem gerar.
- Campos que não reconhecemos continuam como hoje.

## Fica para quem implementa

- Onde exatamente ligar a formatação no react-hook-form (`onChange` do
  `register` ou `Controller`), contanto que colar e editar no meio funcione.
- Reaproveitar `lib/money.ts` onde couber.
