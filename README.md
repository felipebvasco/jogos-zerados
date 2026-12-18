# 🎮 Jogos Zerados

Site pessoal com a coleção de jogos que eu zerei. **Não tem back-end próprio**: os dados
ficam numa planilha do Google Sheets, e as capas, gêneros e demais informações vêm do
[IGDB](https://www.igdb.com/) automaticamente.

- **Coleção**: grade de capas com busca, filtro por plataforma e gênero, e ordenação.
- **Detalhes**: capa grande, gêneros, ano, desenvolvedora, nota do IGDB, horas jogadas e resumo.
- **Estatísticas**: totais, jogos por plataforma, gênero, década e ano em que zerei, e os mais longos.
- **Cadastro pelo site**: protegido por senha. O jogo é gravado direto na planilha, já com capa e dados.
- **Skeleton loading** enquanto carrega, e cache local pra abrir instantaneamente na visita seguinte.

## Como funciona

```
┌────────────────────┐   GET (lista)    ┌─────────────────────┐        ┌───────────────┐
│  Site estático     │ ───────────────▶ │  Google Apps Script │ ◀────▶ │ Google Sheets │
│  (Vercel)          │   POST (senha)   │  (Web App gratuito) │        └───────────────┘
│  Vite + JS puro    │ ───────────────▶ │                     │ ─────▶  IGDB (capas, gêneros…)
└────────────────────┘                  └─────────────────────┘
```

- O **Apps Script** funciona como API: lê a planilha, grava jogos novos e consulta o IGDB.
  As chaves do IGDB e a senha ficam guardadas nele, nunca no site.
- O **site** é só HTML, CSS e JavaScript, sem framework (cerca de 11 KB compactados).
- **Custo**: zero. O plano Hobby da Vercel (uso não comercial) e o Apps Script são gratuitos.

## Estrutura

```
apps-script/Code.gs                     # API (colar no editor do Apps Script)
planilha/jogos-zerados-importar.csv     # planilha original já no formato de colunas novo
public/demo.json                        # dados de exemplo para o "modo demo"
src/main.js                             # interface (coleção, estatísticas, cadastro)
src/api.js                              # comunicação com o Apps Script + cache
src/style.css                           # visual
docs/                                   # documentação de cada entrega (PR)
```

### Colunas da planilha

| Coluna | Quem preenche | Observação |
|---|---|---|
| `#` | você / site | número de ordem (usado em "mais recentes") |
| `Jogo` | você | obrigatório |
| `Plataforma` | você | obrigatório |
| `Horas` | você | opcional |
| `Zerado em` | você | opcional, data |
| `IGDB ID` | script | para corrigir um jogo errado: coloque o ID certo e apague o `Status` |
| `Capa`, `Gêneros`, `Ano`, `Desenvolvedora`, `Resumo`, `Nota IGDB`, `Link IGDB` | script | preenchidas automaticamente |
| `Status` | script | `OK`, `Não encontrado` ou `Sem IGDB` (salvo de propósito sem dados). Vazio = será processado |

O script localiza as colunas **pelo nome do cabeçalho**, então a ordem pode mudar.

## Configuração (passo a passo)

> 📄 **Prefere com imagens?** Veja o guia ilustrado em PDF:
> [`docs/guia/Guia-de-configuracao.pdf`](docs/guia/Guia-de-configuracao.pdf).

### 1. Planilha

1. Abra sua planilha → **Arquivo → Importar → Upload** → `planilha/jogos-zerados-importar.csv`.
2. Escolha **Substituir a página atual** (ou crie uma nova aba e mantenha a antiga como backup).

### 2. Chaves do IGDB (gratuito)

1. Entre em <https://dev.twitch.tv/console/apps> com uma conta Twitch (exige autenticação em dois fatores).
2. **Register Your Application**. Nome: qualquer um. OAuth Redirect URL: `http://localhost`.
   Categoria: *Website Integration*. Tipo de cliente: **Confidential**.
   (O `http://localhost` pode ficar mesmo depois do deploy: o projeto não usa login com a Twitch.)
3. Copie o **Client ID** e gere um **Client Secret**.

### 3. Apps Script

1. Na planilha: **Extensões → Apps Script**.
2. Apague o conteúdo de `Code.gs` e cole o arquivo `apps-script/Code.gs` deste repositório. Salve.
3. **Configurações do projeto (⚙️) → Propriedades do script** → adicione:
   - `TWITCH_CLIENT_ID`
   - `TWITCH_CLIENT_SECRET`
   - `ADMIN_PASSWORD`: a senha que o site vai pedir para cadastrar jogos
   - `SHEET_NAME` (opcional): o nome da aba, se não for a primeira
4. Recarregue a planilha. Vai aparecer o menu **🎮 Jogos**:
   - **Testar conexão com o IGDB**: na primeira vez, o Google pede autorização. Aceite.
   - **Preencher dados faltantes**: busca capa e dados de todos os jogos com `Status` vazio.
     Se parar no meio (limite de 6 min do Google), é só rodar de novo: ele continua de onde parou.
   - **Atualizar linha selecionada**: refaz só a linha onde o cursor está. Usa o `IGDB ID` da
     linha se houver; se estiver vazio, busca de novo pelo nome.
5. **Implantar → Nova implantação → Tipo: App da Web**
   - Executar como: **Eu**
   - Quem pode acessar: **Qualquer pessoa**
   - Copie a URL que termina em `/exec`.

> Sempre que alterar o `Code.gs`, faça **Implantar → Gerenciar implantações → ✏️ → Nova versão**
> para a URL continuar a mesma.

### 4. Site local

```bash
npm install
cp .env.example .env     # e cole a URL /exec em VITE_API_URL
npm run dev
```

Sem `VITE_API_URL`, o site abre em **modo demo** com os dados de `public/demo.json`
(sem capas e sem cadastro).

### 5. Deploy na Vercel

1. Importe o repositório em <https://vercel.com/new>. O preset **Vite** é detectado sozinho.
2. Em **Environment Variables**, adicione `VITE_API_URL` com a URL `/exec`.
3. Deploy. Ao mudar a variável depois, faça um *Redeploy*.

## Segurança e privacidade

- A leitura é pública: quem tiver a URL do site ou do Apps Script vê a lista de jogos.
- O cadastro exige a senha (`ADMIN_PASSWORD`), conferida dentro do Apps Script. O site guarda
  a senha só durante a sessão do navegador (`sessionStorage`).
- As chaves do IGDB ficam apenas nas Propriedades do script.

## Dúvidas comuns

- **Capa errada?** Procure o jogo em igdb.com, pegue o ID (aparece na página do jogo, em
  "IGDB ID"), cole na coluna `IGDB ID`, deixe o cursor na linha e use
  **🎮 Jogos → Atualizar linha selecionada**. Para buscar de novo pelo nome, apague o `IGDB ID` antes.
- **O IGDB estava fora do ar ao cadastrar.** O site avisa, e o jogo é salvo sem capa e com `Status`
  vazio. Rode **Preencher dados faltantes** depois que o IGDB voltar.
- **Nome começando com `=`, `+`, `-` ou `@`.** O script grava com um `'` na frente, para a planilha
  não interpretar como fórmula.
- **"Client ID inválido" ou "Client Secret inválido" no teste de conexão.** A mensagem diz qual
  das duas chaves a Twitch recusou: copie-a de novo em dev.twitch.tv/console/apps → Gerenciar
  (ou gere um **Novo segredo**). Espaços, quebras de linha e aspas coladas junto já são ignorados.
- **Adicionei um jogo direto na planilha.** Deixe o `Status` vazio e rode **Preencher dados faltantes**.
- **O site mostra dados antigos.** Ele exibe o cache local primeiro e atualiza em seguida.
  Isso leva 1 a 2 segundos.
