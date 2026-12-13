import http from 'k6/http';
import { check, sleep } from 'k6';
import exec from 'k6/execution';
import { SharedArray } from 'k6/data';
import { Counter, Trend } from 'k6/metrics';
import { getCategories, listProducts, searchProducts } from './services/catalog.js';
import { getMe, login, registerUser } from './services/auth.js';
import { generateUniqueUser } from './utils/data-generator.js';
import { recordResponseErrors } from './config/metrics.js';

// Variáveis de ambiente
const BASE_URL = __ENV.BASE_URL || 'http://127.0.0.1:3000';
const RUN_MODE = __ENV.RUN_MODE || 'closed';
const ARRIVAL_RATE = Number(__ENV.ARRIVAL_RATE || 1);
const DURATION = __ENV.DURATION || '10s';
const PREALLOCATED_VUS = Number(__ENV.PREALLOCATED_VUS || 2);
const MAX_VUS = Number(__ENV.MAX_VUS || 5);
const CLOSED_VUS = Number(__ENV.CLOSED_VUS || 5);

// Massa de dados externa (Data Driven Test) compartilhada entre os VUs
const searchQueries = new SharedArray('search queries', () =>
    JSON.parse(open('./data/search-queries.json'))
);

// Métricas customizadas
const searchProductsDuration = new Trend('search_products_duration', true);
const usersRegistered = new Counter('users_registered_total');

// Modelo fechado: quantidade de VUs com ramp-up, platô e ramp-down
const CLOSED_SCENARIOS = {
    closed_journey: {
        executor: 'ramping-vus',
        startVUs: 0,
        stages: [
            { duration: '15s', target: CLOSED_VUS }, // ramp-up
            { duration: '20s', target: CLOSED_VUS }, // platô
            { duration: '15s', target: 0 },          // ramp-down
        ],
        gracefulRampDown: '10s',
    },
};

// Modelo aberto: taxa de chegada de iterações por segundo
const OPEN_SCENARIOS = {
    open_journey: {
        executor: 'constant-arrival-rate',
        rate: ARRIVAL_RATE,
        timeUnit: '1s',
        duration: DURATION,
        preAllocatedVUs: PREALLOCATED_VUS,
        maxVUs: MAX_VUS,
    },
};

export const options = {
    scenarios: RUN_MODE === 'open' ? OPEN_SCENARIOS : CLOSED_SCENARIOS,
    thresholds: {
        http_req_duration: ['avg<=400'],

        'http_req_duration{endpoint:products_list}': ['avg<=400'],
        'http_req_duration{endpoint:search_products}': ['avg<=400'],

        'application_error_rate{endpoint:products_list}': ['rate<=0.01'],
        'application_error_rate{endpoint:search_products}': ['rate<=0.01'],

        checks: ['rate>=0.99'],
        dropped_iterations: ['count==0'],
    },
};

// Executa uma única vez antes da carga: valida a API e prepara dados para os VUs
export function setup() {
    const statusResponse = http.get(`${BASE_URL}/status`);

    const apiIsUp = check(statusResponse, {
        'setup status is 200': (r) => r.status === 200,
        'setup body reports ok': (r) => r.json('status') === 'ok',
    });

    if (!apiIsUp) {
        throw new Error(`API indisponível em ${BASE_URL} (HTTP ${statusResponse.status})`);
    }

    const categoriesResponse = getCategories(BASE_URL);

    check(categoriesResponse, {
        'setup categories status is 200': (r) => r.status === 200,
        'setup categories has items': (r) => r.json('items').length > 0,
    });

    // Usa só as categorias principais, para que o filtro sempre retorne produtos
    const categories = categoriesResponse.json('items')
        .slice(0, 10)
        .map((category) => category.name);

    return { baseUrl: BASE_URL, categories };
}

export default function (data) {
    // Cadastro com dados únicos
    const user = generateUniqueUser();
    const registerResponse = registerUser(data.baseUrl, user);

    const registered = check(registerResponse, {
        'register status is 201': (r) => r.status === 201,
    });
    if (registered) usersRegistered.add(1);

    // Login: o token desta response é reaproveitado na próxima request
    const loginResponse = login(data.baseUrl, user.email, user.password);

    check(loginResponse, {
        'login status is 200': (r) => r.status === 200,
        'login returns a token': (r) => typeof r.json('token') === 'string',
    });

    const token = loginResponse.json('token');

    sleep(1); // think time

    const meResponse = getMe(data.baseUrl, token);

    check(meResponse, {
        'auth me status is 200': (r) => r.status === 200,
        'auth me returns the registered user': (r) => r.json('user.email') === user.email,
    });

    // Categoria preparada pelo setup()
    const category = data.categories[exec.vu.iterationInInstance % data.categories.length];
    const productsResponse = listProducts(data.baseUrl, category);
    recordResponseErrors(productsResponse, 'products_list');

    check(productsResponse, {
        'products status is 200': (r) => r.status === 200,
        'products response has items': (r) => Array.isArray(r.json('items')),
    });

    sleep(1); // think time

    // Termo de busca lido da massa externa
    const query = searchQueries[exec.vu.iterationInInstance % searchQueries.length];
    const searchResponse = searchProducts(data.baseUrl, query);
    recordResponseErrors(searchResponse, 'search_products');

    searchProductsDuration.add(searchResponse.timings.duration);

    check(searchResponse, {
        'search status is 200': (r) => r.status === 200,
        'search response has items': (r) => Array.isArray(r.json('items')),
    });
}
