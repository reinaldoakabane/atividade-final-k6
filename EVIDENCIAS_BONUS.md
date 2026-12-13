# Evidências do bônus de performance

Este documento registra a execução usada para verificar o bônus do desafio: identificar pelo menos dois endpoints da API de e-commerce com média de latência acima de 400 ms e/ou mais de 1% de erros de aplicação.

## Como interpretar o resultado

As chamadas a `GET /products` e `GET /search/products` usam parâmetros válidos. Os checks de resposta passaram. A métrica `application_error_rate` considera respostas HTTP 4xx/5xx, enquanto `transport_error_rate` registra falhas sem resposta HTTP. Assim, as latências observadas não foram causadas por requests inválidas nem por falhas de conexão.

## Execução principal registrada

Configuração do cenário aberto: 13 iterações por segundo durante 30 segundos, 60 VUs prealocados e máximo de 100 VUs.

| Medida | Resultado |
|---|---:|
| Iterações concluídas | 391 |
| Iterações descartadas | 0 |
| Requests HTTP | 1.956 (60,80 requests/s) |
| Checks | 3.130/3.130 passaram |
| Erros de aplicação nas rotas analisadas | 0% |
| Erros de transporte nas rotas analisadas | 0% |
| `GET /products` — duração média | 762,84 ms |
| `GET /search/products` — duração média | 1,82 s |
| SLO de duração média | até 400 ms |

As duas rotas excederam a duração média esperada. Portanto, ambas são evidências válidas para o critério de bônus, mesmo sem taxa elevada de erros de aplicação nessa execução.

## Requisições e implementação

A jornada usa `GET /products?page=1&limit=10` e `GET /search/products?q=<termo>&page=1&limit=2`, com termos lidos de `test/k6/data/search-queries.json`. As funções HTTP estão em `test/k6/services/catalog.js`, e `test/k6/main.js` registra as métricas e aplica thresholds por endpoint. O código separa erro de aplicação de erro de transporte em `test/k6/config/metrics.js`.

## Arquivos gerados

- Dashboard HTML: `test/k6/results/open-load-v60-dashboard.html`
- Sumário: `test/k6/results/open-load-v60-summary.json`
- Métricas brutas: `test/k6/results/open-load-v60-metrics.json`

Também foi feita uma rodada preliminar com 40 VUs prealocados. Ela observou as mesmas duas rotas acima de 400 ms, mas teve 11 iterações descartadas. Para a evidência principal, foi usada a rodada seguinte, com 60 VUs prealocados e zero iterações descartadas.
