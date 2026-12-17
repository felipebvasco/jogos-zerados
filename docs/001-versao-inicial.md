# 001: Versão inicial

**Data:** 17/12/2026

## O que foi pedido

1. Site **sem back-end**, hospedável na Vercel.
2. Base de dados: **planilha do Google Sheets** com nome do jogo e console em que foi zerado.
3. Buscar automaticamente **capa, gênero e outras informações** do jogo para exibir no site.
4. **Cadastrar jogo novo pelo site**, gravando também na planilha.
5. Usar **Google Apps Script**, sem custo, sem Vercel Function.
6. Front-end **o mais leve possível**, com **skeleton loading**.
7. Adaptar a **planilha existente** (110 jogos) ao novo modelo de colunas, **mantendo os dados**.
8. Funcionalidades: **filtros** (plataforma/gênero), **estatísticas**, **página/tela de detalhes**.
9. Campo opcional de **quantidade de horas jogadas**.
10. README explicando o projeto e documentação em cada PR.

## O que foi feito

### Planilha (`planilha/jogos-zerados-importar.csv`)
- Os 110 jogos do CSV original foram mantidos, com nome, plataforma e número de ordem.
- Novas colunas: `Horas`, `Zerado em`, `IGDB ID`, `Capa`, `Gêneros`, `Ano`, `Desenvolvedora`,
  `Resumo`, `Nota IGDB`, `Status`.
- Nomes de plataforma padronizados (só maiúsculas/minúsculas e espaços):
  `Snes → SNES`, `Playstation 2 → PlayStation 2`, `Xbox series S → Xbox Series S`.
- Espaços sobrando no fim dos nomes foram removidos (ex.: `"Forza Horizon "`).
  **Nenhum nome de jogo foi alterado.**

### API: Google Apps Script (`apps-script/Code.gs`)
- `doGet`: devolve todos os jogos em JSON.
- `doPost`, com senha (`ADMIN_PASSWORD`):
  - `search`: busca até 8 candidatos no IGDB (filtrando pela plataforma quando ela é conhecida).
  - `add`: busca os dados no IGDB (pelo ID escolhido ou pelo melhor resultado) e adiciona a linha.
    Usa `LockService` para dois cadastros simultâneos não se atropelarem.
- Menu **🎮 Jogos** na planilha: preencher dados faltantes (em lotes, respeitando o limite
  de 6 min e o de 4 req/s do IGDB), atualizar a linha selecionada e testar a conexão.
- Correção manual: preencher `IGDB ID` e apagar `Status` faz o script usar aquele jogo exato.
- Token da Twitch em cache e renovado sozinho quando expira.

### Site (`index.html`, `src/`)
- Vite + JavaScript puro, sem framework: cerca de **10 KB compactados** (JS + CSS + HTML).
- **Coleção**: grade de capas, busca (atalho `/`), chips de plataforma com contagem,
  filtro de gênero (traduzido para PT-BR), 6 ordenações.
- **Detalhes** (modal): capa grande, gêneros, ano, desenvolvedora, horas, data, nota e resumo.
- **Estatísticas**: totais, horas registradas e média, gênero favorito, barras por plataforma,
  gênero, década e ano em que zerei, e ranking de mais horas. Clicar numa barra filtra a coleção.
- **Cadastro** (modal): nome, plataforma (com sugestões), horas (opcional), data (opcional) e
  senha. Botão "Buscar no IGDB" mostra as capas candidatas para escolher a certa, ou "salvar
  sem dados".
- **Skeleton loading** na grade, nas estatísticas, nos candidatos do IGDB e em cada capa até
  a imagem carregar.
- **Cache** em `localStorage`: a visita seguinte abre na hora e atualiza em segundo plano.
- Capa gerada (gradiente + iniciais) quando o jogo não tem capa ou a imagem falha.
- **Modo demo** quando `VITE_API_URL` não está configurada.
- Responsivo (testado em 400px e 1300px de largura), respeita `prefers-reduced-motion`.

## Como testar

```bash
npm install
npm run build      # deve compilar sem erros
npm run preview    # abre em modo demo com os 110 jogos
```

A integração real (Apps Script + IGDB) depende das chaves da Twitch e da implantação do
Web App. Veja o passo a passo no README.

## Pendências e observações
- Possíveis erros de digitação na planilha que podem atrapalhar a busca no IGDB (não alterados):
  `Very Very Vallet` (o jogo se chama *Very Very Valet*), `Mario Tennis: World Open`
  (*Mario Tennis Open*), `Crash Bandicoot (N Sane Trilogy)`.
- Ainda não há edição ou exclusão de jogos pelo site. Isso é feito direto na planilha.
