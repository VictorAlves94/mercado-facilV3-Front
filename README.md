# 🛒 MercadoFácil — Front-end (PDV)

Interface web de um **sistema de ponto de venda (PDV) para pequenos mercados e
distribuidoras**, construída em **Angular 17** com componentes *standalone*,
Angular Material e *signals*. É a camada de apresentação do projeto
MercadoFácil: consome a API REST do back-end em Java/Spring Boot, disponível em
[VictorAlves94/mercado-facilV3](https://github.com/VictorAlves94/mercado-facilV3).

> Projeto de portfólio, desenvolvido de forma independente e testado com
> usuários convidados. Não é um produto em uso comercial.

## Visão geral

O sistema cobre a rotina de um pequeno mercado em uma única interface:

- **Caixa/PDV** rápido, pensado para operação por teclado e leitor de código
  de barras;
- **Produtos e estoque** com alertas de estoque baixo/zerado e validade;
- **Fiado** (caderninho digital de crédito dos clientes);
- **Financeiro e relatórios** com despesas, receita e lucro por período;
- **Dashboard** com o resumo do dia;
- **Auditoria** das ações do sistema e **gestão de usuários**;
- **Multi-loja**: a loja selecionada acompanha as requisições à API
  (cabeçalho `X-Loja-Id`), e cada perfil enxerga apenas as telas permitidas.

A autenticação é feita com **JWT**: após o login, o token é guardado no
navegador e enviado em todas as requisições por um *interceptor* HTTP. Rotas
são protegidas por *guards* de autenticação e de perfil, e as telas são
carregadas sob demanda (*lazy loading*).

## Telas e fluxos

### Login (`/login`)

Acesso por e-mail e senha contra a API (`POST /auth/login`), com validação de
formulário e mensagem clara em caso de credenciais incorretas. Sessão expirada
(resposta `401` da API) limpa o token e retorna para a tela de login.

### Caixa / PDV (`/caixa`)

Tela principal de venda, acessível a todos os perfis:

- **Abertura de caixa** informando o saldo inicial; com o caixa fechado, a
  tela de venda fica bloqueada.
- **Busca de produto no meio da venda, sem sair da tela**: o campo
  "Bipe ou digite o produto..." aceita o leitor de código de barras (Enter
  confirma o item) ou a digitação do nome, com sugestões em tempo real
  (busca com *debounce* de 320 ms) mostrando código, estoque e preço —
  navegáveis pelas setas do teclado. Os itens já lançados permanecem no
  carrinho durante a busca.
- **Carrinho** com ajuste de quantidade (limitado ao estoque disponível),
  remoção de item e subtotal sempre visível.
- **Formas de pagamento**: dinheiro (com cálculo de troco e alerta de valor
  insuficiente), Pix, cartão de débito e cartão de crédito.
- **Atalhos de teclado**: `F1` dinheiro, `F5` Pix, `F6` débito, `F7` crédito,
  `F8` finalizar venda, `F4` nova venda, `F9` fechar caixa, `Del` remove item
  e `Esc` cancela/limpa a venda em andamento (com confirmação).
- **Comprovante na tela** após registrar a venda (número, total, forma de
  pagamento e troco), mantido visível para conferência.
- **Sangria e suprimento** com valor e motivo obrigatórios e lista das
  movimentações do caixa. Para o perfil **OPERADOR**, a janela de
  **autorização do gerente** pede as credenciais de um ADMIN ou GERENTE
  antes de liberar a movimentação — as credenciais são validadas na API e
  enviadas junto da operação; sem autorização, a mensagem exibida é limpa
  ("Você não tem autorização para esta operação. Autorização do gerente
  necessária."), sem códigos técnicos.
- **Cancelar venda registrada** pelo botão "Cancelar esta venda" no
  comprovante, com motivo obrigatório. Para OPERADOR, também exige a
  autorização do gerente na mesma janela.
- **Fechamento de caixa** com contagem do valor em dinheiro e resumo
  (total de vendas, esperado, informado e diferença).

### Dashboard (`/dashboard`) — ADMIN e GERENTE

Resumo do dia: vendas, ticket médio, despesas, lucro estimado, situação do
caixa, alertas de estoque/validade e ações rápidas para as demais telas.
Inclui o seletor de loja.

### Produtos (`/produtos`) — ADMIN e GERENTE

Cadastro e edição de produtos (código de barras, categoria, preço de custo e
de venda com margem, estoque, estoque mínimo e data de validade), busca por
nome ou código de barras, filtro por categoria, ajuste de estoque
(entrada/ajuste de inventário/saída), desativação e painel de alertas
(estoque baixo, zerado, validade próxima e vencidos). Inclui o seletor de
loja.

### Fiado (`/fiado`) — todos os perfis

Caderninho digital: cadastro de clientes com limite de crédito, busca por
nome, lançamentos de débito e pagamento, histórico por cliente, bloqueio/
desbloqueio, quitação e ajuste do limite de crédito.

### Financeiro (`/financeiro`) — ADMIN e GERENTE

Lançamento e exclusão de despesas por tipo, despesas do dia e relatório do
mês com receita, despesas por categoria e lucro líquido.

### Relatórios (`/relatorios`) — ADMIN e GERENTE

Análise por hoje, semana, mês ou período personalizado: receita, despesas,
lucro líquido, resultado por dia, despesas por categoria, formas de
pagamento e vendas recentes. Inclui o seletor de loja.

### Auditoria (`/auditoria`) — ADMIN

Histórico completo de ações do sistema com filtros (usuário, entidade e
período), aba de ações suspeitas e de cancelamentos por operador.

### Usuários (`/usuarios`) — ADMIN

Cadastro e edição de usuários com perfil (ADMIN, GERENTE ou OPERADOR) e
loja vinculada, além de ativar/desativar acesso.

### Impressora térmica (`/impressora`) — todos os perfis

Impressão de cupom em impressora térmica ESC/POS (código próprio, sem
biblioteca: inicialização, codepage WPC1252 para os acentos, negrito,
alinhamento, tamanho de fonte, QR Code nativo, corte parcial/total e pulso
da gaveta de dinheiro), em
[`escpos.ts`](src/app/core/services/escpos.ts) e
[`impressora.service.ts`](src/app/core/services/impressora.service.ts).

**Como conectar**

1. Ligue a impressora, coloque papel e conecte o cabo USB no computador
   (ou use a porta serial/COM virtual, se for o caso dela).
2. Abra o sistema no **Chrome** ou no **Edge**, no computador, e entre na
   tela **Impressora**.
3. Toque em **Conectar por USB** (ou **pela porta serial**) e escolha a
   impressora na lista que o navegador mostra.
4. Toque em **Imprimir teste** e confira acentos, largura e corte.
5. Ajuste bobina (58/80mm), corte automático, gaveta e "imprimir ao
   finalizar a venda". As escolhas ficam salvas no navegador, por usuário
   e por loja.

**Limites e alternativa**

- WebUSB/WebSerial só existem no Chrome/Edge de computador e exigem página
  HTTPS (a Vercel já é HTTPS; `localhost` também funciona para testar).
  Firefox, Safari e celular não conectam direto.
- Sem conexão direta, o cupom abre na **impressão do navegador**, formatado
  para a bobina de 58/80mm — basta escolher a impressora térmica na janela
  do sistema. Nesse modo o QR Code do DANFE sai como texto (chave/URL);
  desenhado mesmo, só na térmica.
- Se o Windows já usa a impressora em outro programa, feche esse programa
  antes de conectar por USB. Na serial, confira a velocidade (o comum é
  9600) nas configurações da impressora e da tela.

No caixa, o comprovante da venda (itens, total, pagamento e troco) imprime
sozinho ao finalizar quando a térmica está conectada, e pode ser reimpresso
pelo botão **Imprimir comprovante**.

### Fiscal / NFC-e (`/fiscal`) — ADMIN e GERENTE

Configuração fiscal da loja (CNPJ com validação, inscrição estadual, razão
social, endereço completo, município/UF/IBGE, regime tributário, série,
identificador do CSC e ambiente homologação/produção) e, no cadastro de
produto, os campos fiscais: NCM, CFOP, CST/CSOSN, origem e alíquotas de
ICMS/PIS/COFINS (todos opcionais até a loja começar a emitir).

**Segredos nunca no front:** CSC e certificado digital são configurados
direto no servidor; a tela só mostra se já estão configurados lá.

No caixa, após a venda, o botão **Emitir NFC-e** emite a nota, mostra o
status (autorizada, contingência, rejeitada, cancelada...), imprime o
**DANFE** com QR Code e permite cancelar a nota — cancelar exige
ADMIN/GERENTE logado (o operador é orientado a pedir o login do gerente). Enquanto o módulo fiscal do back-end não estiver no ar, essas ações
mostram a mensagem "O módulo fiscal ainda não está disponível" e a venda
segue normal.

Contrato de API real do back-end (módulo fiscal NFC-e), concentrado em
[`fiscal.service.ts`](src/app/core/services/fiscal.service.ts):

| Método e rota | Uso |
| --- | --- |
| `GET /fiscal/lojas/{lojaId}/configuracao` | Configuração fiscal da loja selecionada |
| `PUT /fiscal/lojas/{lojaId}/configuracao` | Salva os dados fiscais da loja (sem segredos) |
| `GET /fiscal/produtos/{produtoId}` | Dados fiscais do produto |
| `PUT /fiscal/produtos/{produtoId}` | Salva NCM, CFOP, CST/CSOSN, origem e alíquotas |
| `POST /fiscal/vendas/{vendaId}/emitir` | Emite a NFC-e da venda |
| `GET /fiscal/notas?lojaId=` | Notas da loja (status da nota da venda) |
| `GET /fiscal/notas/{notaId}/danfe` | DANFE em JSON para imprimir |
| `POST /fiscal/notas/{notaId}/cancelar` | Cancela com justificativa (ADMIN/GERENTE logado) |

Os campos fiscais do produto são salvos no endpoint fiscal separado, logo
após salvar o produto, quando NCM, CFOP e origem estão preenchidos.


## Perfis de acesso na interface

O menu lateral e as rotas são filtrados pelo perfil do usuário logado
(*role guard*); perfil sem acesso a uma rota é redirecionado para o caixa.

| Tela | ADMIN | GERENTE | OPERADOR |
| --- | :---: | :---: | :---: |
| Caixa / PDV | ✅ | ✅ | ✅ |
| Fiado | ✅ | ✅ | ✅ |
| Dashboard | ✅ | ✅ | — |
| Produtos | ✅ | ✅ | — |
| Financeiro | ✅ | ✅ | — |
| Relatórios | ✅ | ✅ | — |
| Auditoria | ✅ | — | — |
| Usuários | ✅ | — | — |
| Impressora | ✅ | ✅ | ✅ |
| Fiscal / NFC-e | ✅ | ✅ | — |

Além das telas, operações sensíveis do caixa (sangria, suprimento e
cancelamento de venda registrada) pedem autorização de ADMIN/GERENTE quando
quem opera é um OPERADOR. A interface apenas coleta e envia as credenciais:
a validação e a regra de negócio ficam no back-end.

## Stack

| Camada | Tecnologia | Versão |
| --- | --- | --- |
| Framework | Angular (componentes *standalone*, *signals*, *lazy loading*) | 17.3 |
| UI | Angular Material + CDK | 17.3 |
| Linguagem | TypeScript | 5.4 |
| Reatividade | RxJS | 7.8 |
| Estilos | SCSS | — |
| Locale | pt-BR (datas, moeda em R$) | — |
| Runtime de desenvolvimento | Node.js (`.nvmrc`) | 20.17.0 |

Estrutura principal do código:

```text
src/app/
├── core/
│   ├── interceptors/   # JWT, loja selecionada (X-Loja-Id), guards de rota/perfil
│   ├── models/         # interfaces TypeScript da API
│   └── services/       # serviços HTTP (auth, produtos, caixa, vendas, fiado…)
├── features/           # telas: login, caixa, dashboard, produtos, fiado,
│                       # financeiro, relatórios, auditoria, usuários
└── shared/components/  # shell (menu lateral) e janela de autorização do gerente
```

## Como rodar localmente

### Pré-requisitos

- **Node.js 20.17.0** (versão fixada no `.nvmrc`; com nvm: `nvm use`) e npm;
- O **back-end rodando** (veja
  [mercado-facilV3](https://github.com/VictorAlves94/mercado-facilV3)) —
  por padrão ele escuta em `http://localhost:8080`.

### Instalação e execução

```bash
git clone https://github.com/VictorAlves94/mercado-facilV3-Front.git
cd mercado-facilV3-Front
npm install
npm start
```

A aplicação sobe em `http://localhost:4200`.

### Configuração da URL da API

A URL base da API fica na constante `API` em
[`src/app/core/services/services.ts`](src/app/core/services/services.ts).
Para desenvolver contra o back-end local, altere-a para:

```ts
const API = 'http://localhost:8080/api/v1';
```

Duas chamadas usam caminho relativo (`/api/v1/...`): a validação da
autorização do gerente
([`auth-modal.component.ts`](src/app/shared/components/auth-modal/auth-modal.component.ts))
e o serviço de auditoria (no mesmo `services.ts`). Em desenvolvimento, elas
são atendidas pelo proxy já configurado em
[`proxy.conf.json`](proxy.conf.json) (aponta `/api` para
`http://localhost:8080`); para ativá-lo, suba o servidor com:

```bash
npx ng serve --proxy-config proxy.conf.json
```

Nenhuma credencial ou segredo fica no front-end: o login é feito contra a
API e o token JWT retornado é o que autoriza as requisições.

## Build

```bash
npm run build
```

Gera o build de produção em `dist/mercadofacil-frontend/`, pronto para
hospedagem estática (o script `vercel-build`, equivalente, existe para o
deploy na Vercel). Lembre de apontar a constante `API` para a URL pública do
back-end antes de publicar.

## Changelog

- **31/12/2026** — Impressora térmica ESC/POS (WebUSB/WebSerial com
  alternativa pela impressão do navegador), comprovante ao finalizar a
  venda, telas de configuração da impressora e fiscal da loja, campos
  fiscais no produto e emissão/cancelamento de NFC-e com DANFE no caixa
  (adaptadas ao contrato real do módulo fiscal do back-end).

- **29/12/2026** — Cancelar venda registrada direto no caixa, com motivo
  obrigatório e autorização do gerente para operador; comprovante da venda
  preservado na tela após o registro.
- **27/12/2026** — Sangria e suprimento passam a exigir, para operador, as
  credenciais de um gerente/admin na janela de autorização, enviadas à API
  junto da movimentação, com mensagem de erro limpa para o usuário.

## Repositórios relacionados

- **Back-end (Java 17 / Spring Boot)**:
  [VictorAlves94/mercado-facilV3](https://github.com/VictorAlves94/mercado-facilV3)
