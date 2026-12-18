# 003 · Credenciais tolerantes e mensagens de erro claras

## O que foi pedido

Ao seguir o guia, no passo 2.4 (**🎮 Jogos → Testar conexão com o IGDB**), apareceu:

```
Error: Falha ao autenticar na Twitch: {"status":400,"message":"invalid client"}
```

A mensagem não dizia qual chave estava errada. O usuário aprovou uma PR que:

1. deixa o script tolerante a espaços, quebras de linha e outros "lixos" colados junto com as chaves;
2. mostra em português qual das chaves (Client ID ou Client Secret) a Twitch recusou.

## O que foi feito

### `apps-script/Code.gs`

- **Nova função `prop_(name, compact)`.** Lê uma Propriedade do script e remove:
  - espaços e quebras de linha nas pontas;
  - caracteres invisíveis (zero-width, `U+FEFF`, LRM/RLM, hífen invisível, espaço sem quebra);
  - aspas em volta do valor, retas (`"…"`, `'…'`) ou tipográficas (`“…”`, `‘…’`).

  **Atenção:** isso vale também para a senha. Se `ADMIN_PASSWORD` for `"abc"` (com aspas) ou
  terminar com espaço, a senha aceita passa a ser `abc`, sem aspas nem espaço nas pontas. Os
  caracteres invisíveis também são apagados (por isso, evite emojis compostos na senha).

  Com `compact = true` (usado só nas chaves da Twitch, que nunca têm espaço) também remove os
  espaços do meio. A senha (`ADMIN_PASSWORD`) mantém os espaços internos.
- **Todas as leituras de propriedades usam `prop_`:** `ADMIN_PASSWORD`, `SHEET_NAME`,
  `TWITCH_CLIENT_ID` e `TWITCH_CLIENT_SECRET`.
- **Nova função `twitchAuthError_`.** Traduz a resposta de erro da Twitch:

  | Resposta da Twitch | Mensagem nova |
  |---|---|
  | `400 invalid client` | "Client ID inválido: a Twitch não reconheceu o TWITCH_CLIENT_ID…" |
  | `403 invalid client secret` | "Client Secret inválido: … clique em Novo segredo…" |
  | qualquer outra | "Falha ao autenticar na Twitch (HTTP código): corpo" |

- **ID igual ao Secret.** Quando os dois valores são iguais (o mesmo código colado duas vezes),
  o script avisa antes de chamar a Twitch.
- **`SHEET_NAME` com uma aba que não existe.** Antes, isso causava um erro confuso mais adiante
  (o `null` seguia adiante); agora aparece "Aba "X" não encontrada…".
- **`testarIgdb`:**
  - apaga o token guardado em cache antes de testar, para validar as credenciais atuais e não um
    token antigo;
  - mostra o erro num alerta "Falha na conexão" com a mensagem traduzida, em vez da faixa
    vermelha de exceção do Apps Script.

### Guia, README e `main`

- **Guia (`docs/guia/`).** A linha "Falha ao autenticar na Twitch" da tabela de problemas virou
  duas: "Client ID inválido" e "Client Secret inválido". As duas também citam a mensagem antiga
  em inglês. A tabela ganhou a classe `compact` para o PDF continuar com **13 páginas**.
  O passo 0.1, que mandava aprovar as PRs #1 e #2 (já mergeadas), virou "Como aprovar uma PR",
  com a dica de clicar em **Delete branch** e fazer o merge na ordem dos números.
- **README.** Novo item em "Dúvidas comuns".
- **Guia levado para a `main`.** A PR #2 (guia) foi mergeada na branch `feat/versao-inicial`
  depois que a PR #1 já estava na `main`, então o guia não chegou à `main`. Esta PR faz o merge
  de `origin/feat/versao-inicial`, e assim `docs/002-…` e `docs/guia/` entram na `main` junto
  com ela. A branch `feat/versao-inicial` pode ser apagada depois.

## Como testar

1. Sintaxe:

   ```bash
   node -e "new Function(require('fs').readFileSync('apps-script/Code.gs','utf8'))"
   ```

2. Testes com mocks dos serviços do Apps Script: 16 casos meus + 8 casos extras de `prop_` (aspas tipográficas, LRM, aspas com `\n`), todos OK. O revisor neutro rodou outros 48 + 17 casos próprios, também todos OK.
   - `prop_`: espaços, invisíveis, aspas, propriedade ausente, senha com espaço interno;
   - `getToken_`: 400, 403, outro erro, ID igual ao Secret, sem credenciais;
   - `checkPassword_`;
   - `getSheet_`: com nome, com nome inexistente, sem nome;
   - `testarIgdb`: sucesso e falha, com o cache do token limpo.
3. PDF regenerado e conferido (13 páginas; a página 13 foi renderizada e vista).

## O que o usuário precisa fazer

1. Colar o novo `apps-script/Code.gs` no editor do Apps Script e salvar.
2. Se já tiver implantado o Web App, publicar uma **Nova versão** (passo 2.7 do guia).

## Revisão neutra

### Rodada 1: **APROVADO COM RESSALVAS** (nada bloqueante)

O revisor rodou 48 testes próprios com mocks (48/48 OK), conferiu o PDF (13 páginas, tabela sem
cortes), confirmou que nenhum segredo aparece nas mensagens de erro e que `npm run build` passa.

| # | Ressalva | O que foi feito |
|---|---|---|
| 1 | O guia ainda mandava aprovar as PRs #1 e #2, já mergeadas | Passo 0.1 reescrito como "Como aprovar uma PR" |
| 2 | A senha agora também é limpa nas pontas e o doc não avisava | Aviso adicionado acima |
| 3 | `prop_` não tirava aspas tipográficas, LRM/RLM, `U+00AD` nem aspas em volta de valor com `\n` | Corrigido; testes 16/16, 48/48 e 8 casos novos OK |
| 4 | `missing client secret` cai na mensagem genérica (informativo) | Mantido: com o `prop_`, um valor vazio já é barrado antes |

### Rodada 2: **APROVADO**

As quatro ressalvas foram conferidas como resolvidas: 48/48 testes da rodada 1, 17 casos novos
OK, PDF com 13 páginas e página 2 legível, `npm run build` passando. Os dois detalhes cosméticos
apontados (contagem de testes nesta seção e invisíveis no aviso da senha) foram ajustados neste
documento.
