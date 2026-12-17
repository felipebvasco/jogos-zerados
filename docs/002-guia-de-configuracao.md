# 002: Guia de configuração em PDF

**Data:** 17/12/2026

## O que foi pedido

1. Esclarecer se o app da Twitch deve usar a URL do localhost ou a da Vercel.
2. Um **PDF com passo a passo e prints** para configurar o **Apps Script** (chaves, código, implantação).
3. Ensinar também a **publicar na Vercel**.
4. Seguir o fluxo do projeto: PR com documentação e revisão por um agente neutro.

## O que foi feito

- **`docs/guia/Guia-de-configuracao.pdf`** (13 páginas, A4), gerado a partir de
  `docs/guia/guia-configuracao.html` com o Chromium headless. Seções:
  0. Antes de começar: merge da PR #1 (necessário para a Vercel publicar a `main`) e checklist.
  1. Chaves do IGDB: 2FA na Twitch, registro do app, Client ID e Client Secret.
  2. Apps Script: abrir o editor, colar o código, Propriedades do script, menu 🎮 Jogos e
     autorização (incluindo a tela "O Google não verificou este app"), preencher os 110 jogos,
     implantar como App da Web e testar a URL `/exec`.
  3. Vercel: conta Hobby, importar o repositório, `VITE_API_URL`, deploy e redeploy.
  4. Dia a dia: cadastrar pelo site, corrigir capa com o `IGDB ID`, adicionar pela planilha.
  5. Problemas comuns: tabela com 10 sintomas e soluções.
- **Pergunta 1 respondida no guia:** `http://localhost` pode ficar. A Redirect URL só é usada em
  login de usuário com a Twitch, e o projeto usa *client credentials* (servidor para servidor).
- **README**: aponta para o PDF.

### Sobre as imagens
- Não há acesso às contas do usuário no Google, na Twitch, no GitHub e na Vercel. Por isso as telas
  desses serviços são **ilustrações em HTML/CSS** com os botões e campos reais numerados. Elas estão
  marcadas como "Ilustração" e a capa do guia explica isso.
- As telas do site Jogos Zerados (`docs/guia/img/*.png`) são **capturas reais** do modo demo.

## Como testar / regenerar o PDF

```bash
CH=~/.cache/ms-playwright/chromium-1259/chrome-linux64/chrome   # ou qualquer Chrome/Chromium
cd docs/guia
"$CH" --headless=new --no-pdf-header-footer --print-to-pdf=Guia-de-configuracao.pdf \
  "file://$PWD/guia-configuracao.html"
```

## Revisão neutra

Um agente independente conferiu o guia contra o código (`Code.gs`, `src/`, README) e contra a
documentação oficial (api-docs.igdb.com e vercel.com/docs). Ele também rasterizou e olhou todas as
páginas do PDF.

**Veredito: aprovado com ressalvas.** Os 3 pedidos foram atendidos. A resposta sobre o localhost foi
confirmada pela doc do IGDB: *"The OAuth Redirect URL field is not used by IGDB"*. Não há segredos
expostos. Ressalvas, todas corrigidas:

| # | Ressalva | Correção |
|---|---|---|
| 1 | O guia citava a permissão "executar quando você não estiver presente", que o código não pede | Lista trocada pelas permissões reais (planilhas, serviço externo, conteúdo em solicitações) |
| 2 | Faltavam dois problemas comuns | Linhas sobre `ADMIN_PASSWORD não configurada` e "Não foi possível abrir o arquivo" (várias contas Google) |
| 3 | Risco de a primeira aba ficar vazia após a importação | Aviso sobre a primeira aba e `SHEET_NAME` no passo 2.3 |
| 4 | Quebras de página ruins (2.4 separado das ilustrações, p.9 quase vazia, lista "4." solta) | Blocos mantidos juntos e a seção 3 continua na mesma página: 14 → 13 páginas |

A informação de que o "IGDB ID aparece na página do jogo" foi confirmada só por fonte secundária
(Wikidata, propriedade P9043), não pela documentação oficial.

**Segunda rodada:** aprovado, com as 4 correções confirmadas e sem regressão de layout.

### Ajuste após feedback do usuário

Ao seguir o guia, o usuário recebeu na Twitch o erro `user must have two factor auth enabled to
perform this action`. O print dele também mostrou que o console da Twitch aparece **em português**.
A seção 1 foi reescrita:
- O 2FA virou passo obrigatório, com link direto (`twitch.tv/settings/security`), a verificação de
  e-mail, SMS e app autenticador, e o que fazer se o erro continuar.
- As ilustrações e os textos usam os rótulos reais em português, tirados do print ("Registre seu
  aplicativo", "URLs de redirecionamento OAuth", "Tipo de cliente: Confidencial", "Criar"), com o
  nome em inglês entre parênteses.
- O erro de 2FA foi adicionado à tabela de problemas comuns.
- **Terceira rodada da revisão:** aprovado. Os passos do 2FA são coerentes com guias de terceiros; a
  página de ajuda oficial da Twitch não carregou para o revisor. A sugestão dele foi aplicada: um aviso de que
  ativar o 2FA pode desconectar a conta dos outros aparelhos. Fica um espaço em branco na p.3, que é só estético.

Pontos que o revisor marcou como "coerentes, mas não confirmados na doc oficial": os rótulos exatos
das telas do Apps Script e da Twitch em português. O guia avisa na capa que os textos podem variar um pouco.
