# E-commerce Performance Lab API

API REST local para aulas de testes de performance com k6 e JMeter. A aplicação usa Node.js, Express e armazenamento exclusivamente em memória; não depende de banco de dados nem de serviços externos. Os dados iniciais são criados novamente a cada inicialização.

## Requisitos e instalação

- Node.js 18 ou superior e npm.

Na pasta do projeto:

```bash
npm install
npm start
```

O serviço inicia em `http://localhost:3000`. Para desenvolvimento com reinício automático: `npm run dev`.

## Usuário de demonstração e autenticação

Credenciais: `admin@ecommerce.local` / `123456`.

```bash
curl -X POST http://localhost:3000/auth/login -H "Content-Type: application/json" -d '{"email":"admin@ecommerce.local","password":"123456"}'
```

A resposta inclui `token` e `user`. Envie o token nas rotas protegidas usando `Authorization: Bearer <token>`. Também é possível criar uma conta com `POST /auth/register`.

## Endpoints

| Método | Rota | Acesso |
|---|---|---|
| GET | `/status` | Público |
| POST | `/auth/register` | Público |
| POST | `/auth/login` | Público |
| GET | `/auth/me` | JWT |
| GET, POST | `/categories` | POST exige JWT |
| GET | `/categories/:id` | Público |
| GET, POST | `/products` | POST exige JWT |
| GET, PATCH, DELETE | `/products/:id` | PATCH/DELETE exigem JWT |
| GET | `/products/:id/stock` | Público |
| GET | `/search/products` | Público |
| GET, DELETE | `/cart` | JWT |
| POST | `/cart/items` | JWT |
| PATCH, DELETE | `/cart/items/:productId` | JWT |
| GET, POST | `/orders` | JWT |
| GET | `/orders/:id` | JWT |
| PATCH | `/orders/:id/status` | JWT |
| GET, PATCH | `/users/me` | JWT |

As listas de produtos aceitam `category`, `minPrice`, `maxPrice`, `search`, `page` e `limit`. A busca aceita `q`, `category`, `minPrice`, `maxPrice`, `page` e `limit`. `GET /orders` aceita filtro `status`.

## Exemplos

```bash
curl 'http://localhost:3000/products?category=Computers&minPrice=500&maxPrice=5000&page=1&limit=10'
curl 'http://localhost:3000/search/products?q=notebook&category=Computers&minPrice=1000&maxPrice=5000'
curl http://localhost:3000/status
curl http://localhost:3000/cart -H 'Authorization: Bearer SEU_TOKEN'
curl -X POST http://localhost:3000/cart/items -H 'Authorization: Bearer SEU_TOKEN' -H 'Content-Type: application/json' -d '{"productId":10,"quantity":2}'
curl -X POST http://localhost:3000/orders -H 'Authorization: Bearer SEU_TOKEN'
```

Exemplo de resposta paginada: `{"items":[{"id":1,"name":"Notebook Pro 15 1","categoryId":1,"price":49.9,"stock":20,"createdAt":"..."}],"page":1,"limit":10,"total":100,"totalPages":10}`. Um pedido contém `id`, `userId`, `items`, `total`, `status` e `createdAt`.

## Swagger / OpenAPI

Abra [http://localhost:3000/api-docs](http://localhost:3000/api-docs). A especificação JSON fica em `/api-docs/openapi.json`. No Swagger UI, use **Authorize** e informe o JWT para explorar rotas protegidas.

## Testes automatizados

```bash
npm test
```

Os testes usam Jest e Supertest e executam localmente sem serviços externos.

## Testes de performance com k6

### Pré-requisitos e execução

Instale Node.js 18 ou superior, npm e k6. O projeto inclui a API e a suíte em `test/k6`; o k6 é uma ferramenta separada do npm.

Na raiz do projeto, inicie a API em um terminal:

```powershell
npm ci
npm start
```

Em outro terminal PowerShell, execute o cenário fechado:

```powershell
$env:BASE_URL = 'http://127.0.0.1:3000'
$env:RUN_MODE = 'closed'
k6 run .\test\k6\main.js
```

Para executar o cenário aberto com baixa taxa de validação:

```powershell
$env:RUN_MODE = 'open'
$env:ARRIVAL_RATE = '1'
$env:DURATION = '10s'
$env:PREALLOCATED_VUS = '2'
$env:MAX_VUS = '5'
k6 run .\test\k6\main.js
```

A URL base padrão é `http://127.0.0.1:3000`. `RUN_MODE` seleciona o cenário fechado ou aberto; a taxa, duração e capacidade de VUs do cenário aberto podem ser ajustadas pelas variáveis de ambiente. A API usa dados em memória; reinicie-a antes de outra rodada para restaurar o estado inicial.

### Onde cada conceito do trabalho foi aplicado

- **Ramp-up e ramp-down com stages:** `test/k6/main.js`, cenário `closed_journey`, executor `ramping-vus` e estágios que sobem de 0 para 1 VU e depois descem para 0.
- **Think Time:** `sleep(1)` em `test/k6/main.js`, entre a autenticação e a consulta autenticada.
- **Checks:** `test/k6/main.js` valida status e conteúdo de `/status`, cadastro, login, token, perfil, produtos e busca.
- **Thresholds:** `test/k6/main.js` define média HTTP global de até 400 ms, média de até 400 ms para cada endpoint analisado, taxa de erro de aplicação de até 1% por endpoint e zero `dropped_iterations`.
- **Dados únicos para cadastro:** o email combina `Date.now()`, `exec.vu.idInTest` e `exec.vu.iterationInInstance` em `test/k6/main.js`, evitando reutilizar o mesmo email entre iterações.
- **Reaproveitamento de dados de requests:** o token recebido de `POST /auth/login` é lido e enviado como `Authorization: Bearer ...` para `GET /auth/me`.
- **Variáveis de ambiente:** `BASE_URL`, `RUN_MODE`, `ARRIVAL_RATE`, `DURATION`, `PREALLOCATED_VUS` e `MAX_VUS` são lidas em `test/k6/main.js`.
- **Massa externa com SharedArray:** `test/k6/data/search-queries.json` contém termos de busca. `test/k6/main.js` carrega o arquivo com `SharedArray` e escolhe um termo para `/search/products`.
- **Função setup():** `setup()` em `test/k6/main.js` verifica `/status` uma vez e retorna `baseUrl` para a função principal.
- **Métricas customizadas:** `search_products_duration` é uma `Trend` definida em `test/k6/main.js`. `application_error_rate` e `transport_error_rate` são `Rate` definidas em `test/k6/config/metrics.js` e registradas por endpoint.
- **Modelo fechado:** `closed_journey` em `test/k6/main.js` usa `ramping-vus`, baseado em VUs que repetem a jornada.
- **Modelo aberto:** `open_journey` em `test/k6/main.js` usa `constant-arrival-rate`, selecionado com `RUN_MODE=open`.
- **Modularização:** `test/k6/services/catalog.js` contém as chamadas HTTP de `/products` e `/search/products`; `test/k6/config/metrics.js` centraliza a medição das taxas de erro.

### Bônus: SLO e resultado observado

A análise do bônus usa requests válidas e tags por endpoint. A métrica de aplicação conta respostas HTTP 4xx/5xx; falhas sem status HTTP são registradas separadamente como transporte.

Na rodada aberta salva como `open-load-v60`, foram configuradas 13 iterações/s por 30 s, 60 VUs prealocados e limite de 100. Foram concluídas 391 iterações, sem iterações descartadas, com 1.956 requests HTTP (60,80 requests/s). Os checks passaram e as taxas de erro de aplicação e transporte ficaram em 0%. Os thresholds de latência foram excedidos:

- `GET /products`: média de 762,84 ms (SLO: até 400 ms).
- `GET /search/products`: média de 1,82 s (SLO: até 400 ms).

Os thresholds falharem nessa rodada é o resultado esperado da investigação: as duas rotas ultrapassaram o SLO de latência. Os artefatos da execução estão em `test/k6/results/open-load-v60-dashboard.html`, `test/k6/results/open-load-v60-summary.json` e `test/k6/results/open-load-v60-metrics.json`.

Detalhes das requests, métricas e resultados do bônus estão em [EVIDENCIAS_BONUS.md](EVIDENCIAS_BONUS.md).

### Reproduzir a execução do bônus

Com a API já iniciada em outro terminal, execute os comandos abaixo na raiz do projeto, em um terminal PowerShell. Essa configuração reproduz o modelo aberto usado como evidência: 13 iterações por segundo durante 30 segundos, com 60 VUs prealocados e limite de 100.

```powershell
$env:BASE_URL = 'http://127.0.0.1:3000'
$env:RUN_MODE = 'open'
$env:ARRIVAL_RATE = '13'
$env:DURATION = '30s'
$env:PREALLOCATED_VUS = '60'
$env:MAX_VUS = '100'
$env:K6_WEB_DASHBOARD = 'true'
$env:K6_WEB_DASHBOARD_EXPORT = 'test/k6/results/open-load-v60-dashboard.html'
$env:K6_WEB_DASHBOARD_PERIOD = '1s'

k6 run --out json=test/k6/results/open-load-v60-metrics.json --summary-export test/k6/results/open-load-v60-summary.json .\test\k6\main.js
```

Ao final, o k6 salva o dashboard HTML, as métricas brutas e o sumário nos caminhos configurados acima. Como o teste verifica endpoints que ultrapassam o SLO de 400 ms, é esperado que os thresholds de latência apareçam como falhos e que o k6 encerre com indicação de threshold excedido. Isso é o resultado medido pelo exercício, não um erro de sintaxe do script. Os thresholds de erros de aplicação e de iterações descartadas devem ser avaliados separadamente no resultado.

Uma nova execução com esses mesmos caminhos substitui os três artefatos existentes. Se quiser preservar a rodada atual, copie os arquivos ou altere os nomes de saída antes de rodar novamente.
