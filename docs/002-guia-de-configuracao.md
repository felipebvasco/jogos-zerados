# 002: Guia de configuração em PDF

**Data:** 17/12/2026

## O que foi pedido

1. Esclarecer se o app da Twitch deve usar a URL do localhost ou a da Vercel.
2. Um **PDF com passo a passo e prints** para configurar o **Apps Script** (chaves, código, implantação).
3. Ensinar também a **publicar na Vercel**.
4. Seguir o fluxo do projeto: PR com documentação e revisão por um agente neutro.

## O que foi feito

- **`docs/guia/Guia-de-configuracao.pdf`** (14 páginas, A4), gerado a partir de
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

_(preenchida após a revisão)_
