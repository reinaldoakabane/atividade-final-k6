# Evidências do bônus de performance

Este documento registra a execução usada para o bônus do desafio: identificar pelo menos dois endpoints da API de e-commerce com duração média acima de 400 ms e/ou mais de 1% de erros de aplicação.

**Resultado:** dois endpoints violaram o SLO de latência, `GET /products` (média de **718,60 ms**) e `GET /search/products` (média de **1,68 s**). Os dois responderam HTTP 200 em 100% das chamadas, com requests válidas.

## 1. SLO avaliado

| Indicador | Valor esperado |
|---|---|
| Duração média das requests | até 400 ms |
| Erros de aplicação | até 1% |

## 2. Cenário de carga executado

Foi usado o modelo aberto (`constant-arrival-rate`): **13 iterações por segundo durante 30 segundos**, com 80 VUs prealocados e limite de 120. Cada iteração executa a jornada completa (cadastro, login, `/auth/me`, listagem de produtos e busca), o que gera cerca de 60 requests/s na API.

Comando usado (PowerShell, na raiz do projeto, com a API já iniciada):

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

## 3. Requests realizadas para os endpoints

As duas requests são `GET` válidas, sem autenticação obrigatória e com parâmetros aceitos pela API. Cada uma recebe uma tag `endpoint`, para que as métricas sejam separadas por rota (`test/k6/services/catalog.js`):

```javascript
export function searchProducts(baseUrl, query) {
    const url =
        `${baseUrl}/search/products?q=${encodeURIComponent(query)}&page=1&limit=2`;

    return http.get(url, {
        tags: { endpoint: 'search_products' },
    });
}

export function listProducts(baseUrl, category) {
    const categoryFilter = category ? `&category=${encodeURIComponent(category)}` : '';

    return http.get(`${baseUrl}/products?page=1&limit=10${categoryFilter}`, {
        tags: { endpoint: 'products_list' },
    });
}
```

Exemplos reais de URL enviadas: `/products?page=1&limit=10&category=Computers` (categoria obtida no `setup()`) e `/search/products?q=notebook&page=1&limit=2` (termo lido de `test/k6/data/search-queries.json`).

## 4. Como o teste mede o SLO

Os thresholds de `test/k6/main.js` reproduzem o SLO, endpoint por endpoint:

```javascript
thresholds: {
    http_req_duration: ['avg<=400'],
    'http_req_duration{endpoint:products_list}': ['avg<=400'],
    'http_req_duration{endpoint:search_products}': ['avg<=400'],
    'application_error_rate{endpoint:products_list}': ['rate<=0.01'],
    'application_error_rate{endpoint:search_products}': ['rate<=0.01'],
    checks: ['rate>=0.99'],
    dropped_iterations: ['count==0'],
},
```

A métrica customizada `application_error_rate` (`test/k6/config/metrics.js`) conta só respostas HTTP 4xx/5xx. Falhas sem resposta HTTP (timeout, conexão recusada) vão para `transport_error_rate`, para não confundir erro da aplicação com erro do teste:

```javascript
export function recordResponseErrors(response, endpoint) {
  const receivedHttpResponse = response.status > 0;
  transportErrorRate.add(!receivedHttpResponse, { endpoint });
  if (receivedHttpResponse) {
    applicationErrorRate.add(response.status >= 400, { endpoint });
  }
}
```

## 5. Resultado medido

![Thresholds por endpoint](docs/prints/open-load-thresholds.png)

| Medida | Resultado |
|---|---:|
| Iterações concluídas | 391 |
| Iterações descartadas (`dropped_iterations`) | 0 |
| Requests HTTP | 1.957 (60,57 requests/s) |
| Checks | 3.523/3.523 passaram (100%) |
| `http_req_failed` | 0% |
| Erros de aplicação nas rotas analisadas | 0% |
| Erros de transporte nas rotas analisadas | 0% |
| **`GET /products` — duração média** | **718,60 ms** (mediana 804,20 ms, p95 825,26 ms) |
| **`GET /search/products` — duração média** | **1,68 s** (mediana 2,01 s, p95 2,03 s) |
| SLO de duração média | até 400 ms |

Saída do k6 no terminal (trecho):

```text
http_req_duration
✗ 'avg<=400' avg=487.91ms
  {endpoint:products_list}
  ✗ 'avg<=400' avg=718.6ms
  {endpoint:search_products}
  ✗ 'avg<=400' avg=1.68s

http_req_duration{endpoint:products_list}...: avg=718.6ms  min=53.36ms med=804.19ms max=833.27ms p(95)=825.25ms
http_req_duration{endpoint:search_products}.: avg=1.68s    min=52.65ms med=2s       max=2.04s    p(95)=2.02s
dropped_iterations..........................: 0
http_req_failed.............................: 0.00%  0 out of 1957
```

Como as requests são válidas, os checks passaram e não houve erro de aplicação nem de transporte, a lentidão vem da API, e não de uma requisição mal formada ou de falha do gerador de carga. Também não houve iterações descartadas, então o k6 entregou a carga configurada.

## 6. Dashboard da execução

![Dashboard da execução aberta](docs/prints/open-load-dashboard.png)

No gráfico **HTTP Request Duration**, o p95 sobe para cerca de 2 s assim que a taxa passa de ~60 requests/s (por volta de 16:53:20) e fica nesse patamar até o fim. A média sobe junto e se mantém acima de 400 ms. O gráfico **Request Failed Rate** fica em 0% o tempo todo.

## 7. Causa observada no código da API

No arquivo `src/utils/performance.js`, a API aplica atrasos que dependem da taxa de requests recebida:

```javascript
if (profile === 'gradual-latency') delay = rate <= 30 ? 50 : rate <= 60 ? 200 : rate <= 100 ? 800 : 2500;
if (profile === 'abrupt-latency') delay = rate <= 60 ? 50 : 2000;
```

Em `src/app.js`, `GET /products` usa o perfil `gradual-latency` e `GET /search/products` usa `abrupt-latency`. Isso explica o resultado: `/products` sobe aos poucos até ~800 ms, e `/search/products` salta de ~50 ms para ~2 s quando a carga passa de 60 requests/s.

## 8. Comparação com a carga baixa (modelo fechado)

Na execução fechada (5 VUs, ~8 requests/s), as mesmas rotas ficaram dentro do SLO: `GET /products` com média de 59,36 ms e `GET /search/products` com 59,48 ms. O problema só aparece com carga, o que confirma que é um gargalo de performance e não um defeito funcional.

![Dashboard da execução fechada](docs/prints/closed-load-dashboard.png)

## 9. Arquivos gerados

- Dashboard HTML (modelo aberto, bônus): `test/k6/results/open-load-dashboard.html`
- Sumário: `test/k6/results/open-load-summary.json`
- Dashboard HTML (modelo fechado): `test/k6/results/closed-load-dashboard.html`
- Sumário do modelo fechado: `test/k6/results/closed-load-summary.json`
- Prints: `docs/prints/`
