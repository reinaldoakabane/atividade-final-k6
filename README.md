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

### Estrutura da suíte

```text
test/k6/
├── main.js                  # opções, cenários, thresholds, setup() e jornada
├── config/metrics.js        # métricas de erro (aplicação x transporte)
├── services/auth.js         # requests de cadastro, login e /auth/me
├── services/catalog.js      # requests de categorias, produtos e busca
├── utils/data-generator.js  # geração de usuários únicos
├── data/search-queries.json # massa de dados externa (termos de busca)
└── results/                 # dashboards HTML e sumários das execuções
```

### Pré-requisitos e execução

Instale Node.js 18 ou superior, npm e [k6](https://grafana.com/docs/k6/latest/set-up/install-k6/). O k6 é instalado à parte, fora do npm.

Na raiz do projeto, inicie a API em um terminal:

```bash
npm ci
npm start
```

Em outro terminal, execute o **cenário fechado** (padrão: 5 VUs com ramp-up, platô e ramp-down, 50 s no total).

PowerShell:

```powershell
$env:BASE_URL = 'http://127.0.0.1:3000'
$env:RUN_MODE = 'closed'
k6 run .\test\k6\main.js
```

Bash (Linux, macOS ou Git Bash):

```bash
BASE_URL=http://127.0.0.1:3000 RUN_MODE=closed k6 run test/k6/main.js
```

Para executar o **cenário aberto** com uma taxa baixa, só para validação:

PowerShell:

```powershell
$env:RUN_MODE = 'open'
$env:ARRIVAL_RATE = '1'
$env:DURATION = '10s'
$env:PREALLOCATED_VUS = '5'
$env:MAX_VUS = '10'
k6 run .\test\k6\main.js
```

Bash:

```bash
RUN_MODE=open ARRIVAL_RATE=1 DURATION=10s PREALLOCATED_VUS=5 MAX_VUS=10 k6 run test/k6/main.js
```

Para gerar o dashboard HTML de qualquer execução, adicione `K6_WEB_DASHBOARD=true` e `K6_WEB_DASHBOARD_EXPORT=<arquivo>.html`.

Variáveis de ambiente aceitas:

| Variável | Padrão | Uso |
|---|---|---|
| `BASE_URL` | `http://127.0.0.1:3000` | Endereço da API |
| `RUN_MODE` | `closed` | `closed` (modelo fechado) ou `open` (modelo aberto) |
| `CLOSED_VUS` | `5` | Alvo de VUs do cenário fechado |
| `ARRIVAL_RATE` | `1` | Iterações por segundo do cenário aberto |
| `DURATION` | `10s` | Duração do cenário aberto |
| `PREALLOCATED_VUS` | `2` | VUs prealocados do cenário aberto |
| `MAX_VUS` | `5` | Limite de VUs do cenário aberto |

A API guarda os dados em memória. Reinicie a API antes de outra rodada se quiser voltar ao estado inicial.

### Onde cada conceito do trabalho foi aplicado

| Conceito | Onde e como foi aplicado |
|---|---|
| **Ramp-up e ramp-down (stages)** | `test/k6/main.js`, cenário `closed_journey` (`ramping-vus`): `stages` sobem de 0 a 5 VUs em 15 s (ramp-up), mantêm 5 VUs por 20 s (platô) e descem a 0 em 15 s (ramp-down). |
| **Think Time (sleep)** | `test/k6/main.js`: `sleep(1)` depois do login (antes de consultar `/auth/me`) e `sleep(1)` entre a listagem de produtos e a busca, simulando o tempo de leitura do usuário. |
| **Checks** | `test/k6/main.js` valida status HTTP e conteúdo das respostas: `/status` e `/categories` no `setup()`, cadastro (201), login (200 e token presente), `/auth/me` (200 e e-mail do usuário cadastrado), produtos e busca (200 e lista `items`). |
| **Thresholds** | `test/k6/main.js`, `options.thresholds`: média HTTP global ≤ 400 ms, média ≤ 400 ms por endpoint (`products_list`, `search_products`), erro de aplicação ≤ 1% por endpoint, checks ≥ 99% e `dropped_iterations == 0`. |
| **Geração dinâmica de dados únicos** | `test/k6/utils/data-generator.js`, `generateUniqueUser()`: o nome e o e-mail combinam `Date.now()`, `exec.vu.idInTest` e `exec.vu.iterationInInstance`, então cada iteração cadastra um usuário novo, sem conflito 409. |
| **Reaproveitamento de dados de outra request** | `test/k6/main.js`: o `token` retornado por `POST /auth/login` é extraído com `loginResponse.json('token')` e enviado como `Authorization: Bearer <token>` em `GET /auth/me` (`services/auth.js`). As categorias retornadas por `GET /categories` no `setup()` também são reaproveitadas como filtro em `GET /products`. |
| **Variáveis de ambiente** | `test/k6/main.js` lê `BASE_URL`, `RUN_MODE`, `CLOSED_VUS`, `ARRIVAL_RATE`, `DURATION`, `PREALLOCATED_VUS` e `MAX_VUS` com `__ENV` (veja a tabela acima). |
| **Massa de dados externa com SharedArray (Data Driven Test)** | `test/k6/data/search-queries.json` tem 10 termos de busca. `test/k6/main.js` carrega o arquivo uma vez com `new SharedArray(...)`, que é compartilhado entre os VUs, e cada iteração usa um termo diferente em `/search/products`. |
| **Função setup()** | `test/k6/main.js`, `setup()`: executa uma única vez antes da carga, verifica se a API está no ar (`/status`, interrompe o teste se não estiver), busca as categorias em `GET /categories` e devolve `{ baseUrl, categories }` para todos os VUs. |
| **Métricas customizadas** | `test/k6/main.js`: `search_products_duration` (`Trend`) e `users_registered_total` (`Counter`). `test/k6/config/metrics.js`: `application_error_rate` e `transport_error_rate` (`Rate`), registradas com a tag `endpoint`. |
| **Modelo fechado (VUs)** | `test/k6/main.js`, cenário `closed_journey`, executor `ramping-vus`: a carga é definida pela quantidade de usuários virtuais que repetem a jornada. É o modo padrão (`RUN_MODE=closed`). |
| **Modelo aberto (throughput)** | `test/k6/main.js`, cenário `open_journey`, executor `constant-arrival-rate`: a carga é definida pela taxa de chegada (`ARRIVAL_RATE` iterações/s), independente do tempo de resposta. É selecionado com `RUN_MODE=open`. |
| **Modularização** | As requests ficam em `test/k6/services/auth.js` e `test/k6/services/catalog.js`, a geração de dados em `test/k6/utils/data-generator.js`, as métricas de erro em `test/k6/config/metrics.js` e a massa em `test/k6/data/`. O `main.js` só orquestra cenários, thresholds e jornada. |

### Dashboards das execuções

- Modelo fechado (5 VUs, todos os thresholds aprovados): [`test/k6/results/closed-load-dashboard.html`](test/k6/results/closed-load-dashboard.html)
- Modelo aberto, usado no bônus (13 iterações/s): [`test/k6/results/open-load-dashboard.html`](test/k6/results/open-load-dashboard.html)

Para ver um dashboard, abra o arquivo HTML no navegador.

### Bônus: SLO e resultado observado

A análise do bônus usa requests válidas e tags por endpoint. A métrica de aplicação conta respostas HTTP 4xx/5xx, e falhas sem status HTTP são registradas à parte, como erro de transporte.

Na rodada aberta foram configuradas 13 iterações/s por 30 s, com 80 VUs prealocados e limite de 120. Foram concluídas 391 iterações, sem nenhuma descartada, com 1.957 requests HTTP (60,57 requests/s). Todos os checks passaram, e as taxas de erro de aplicação e de transporte ficaram em 0%. Os thresholds de latência foram excedidos:

- `GET /products`: média de 718,60 ms (SLO: até 400 ms).
- `GET /search/products`: média de 1,68 s (SLO: até 400 ms).

Na rodada fechada, com carga baixa, as mesmas rotas ficaram em cerca de 59 ms. Ou seja, a lentidão aparece com o aumento da carga.

Explicação, prints, trechos de código e métricas estão em [EVIDENCIAS_BONUS.md](EVIDENCIAS_BONUS.md). A mesma evidência, em PDF para entrega, está em [EVIDENCIAS_BONUS.pdf](EVIDENCIAS_BONUS.pdf).

### Reproduzir a execução do bônus

Com a API já iniciada em outro terminal, execute na raiz do projeto.

PowerShell:

```powershell
$env:BASE_URL = 'http://127.0.0.1:3000'
$env:RUN_MODE = 'open'
$env:ARRIVAL_RATE = '13'
$env:DURATION = '30s'
$env:PREALLOCATED_VUS = '80'
$env:MAX_VUS = '120'
$env:K6_WEB_DASHBOARD = 'true'
$env:K6_WEB_DASHBOARD_EXPORT = 'test/k6/results/open-load-dashboard.html'
$env:K6_WEB_DASHBOARD_PERIOD = '1s'

k6 run --summary-export test/k6/results/open-load-summary.json .\test\k6\main.js
```

Bash:

```bash
BASE_URL=http://127.0.0.1:3000 RUN_MODE=open ARRIVAL_RATE=13 DURATION=30s PREALLOCATED_VUS=80 MAX_VUS=120 \
K6_WEB_DASHBOARD=true K6_WEB_DASHBOARD_EXPORT=test/k6/results/open-load-dashboard.html K6_WEB_DASHBOARD_PERIOD=1s \
k6 run --summary-export test/k6/results/open-load-summary.json test/k6/main.js
```

Ao final, o k6 salva o dashboard HTML e o sumário nos caminhos acima. Como essa carga leva os endpoints a passarem do SLO de 400 ms, é esperado que os thresholds de latência falhem e que o k6 termine avisando que eles foram excedidos. Esse é o resultado que o exercício pede para medir, e não um erro no script. Os thresholds de erros de aplicação, checks e iterações descartadas devem passar.

Uma nova execução com esses caminhos substitui os arquivos existentes. Para preservar a rodada atual, copie os arquivos ou mude os nomes de saída antes de rodar de novo.
