import http from 'k6/http';
import { check, sleep } from 'k6';
import exec from 'k6/execution';
import { SharedArray } from 'k6/data';
import { Trend } from 'k6/metrics';
import { listProducts, searchProducts } from './services/catalog.js';
import { recordResponseErrors } from './config/metrics.js';

const BASE_URL = __ENV.BASE_URL || 'http://127.0.0.1:3000';

const searchQueries = new SharedArray('search queries', () =>
    JSON.parse(open('./data/search-queries.json'))
);

const searchProductsDuration = new Trend('search_products_duration', true);

const RUN_MODE = __ENV.RUN_MODE || 'closed';
const ARRIVAL_RATE = Number(__ENV.ARRIVAL_RATE || 1);
const DURATION = __ENV.DURATION || '10s';
const PREALLOCATED_VUS = Number(__ENV.PREALLOCATED_VUS || 2);
const MAX_VUS = Number(__ENV.MAX_VUS || 5);

const CLOSED_SCENARIOS = {
    closed_journey: {
        executor: 'ramping-vus',
        startVUs: 0,
        stages: [
            { duration: '5s', target: 1 },
            { duration: '5s', target: 0 },
        ],
    },
};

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

        dropped_iterations: ['count==0'],
    },
};

export function setup() {
    const response = http.get(`${BASE_URL}/status`);

    check(response, {
        'setup status is 200': (r) => r.status === 200,
        'setup body reports ok': (r) => r.json('status') === 'ok',
    });

    return { baseUrl: BASE_URL };
}

export default function (data) {
    const uniqueId = `${Date.now()}-${exec.vu.idInTest}-${exec.vu.iterationInInstance}`;
    const name = `Cliente K6 ${uniqueId}`;
    const email = `k6-${uniqueId}@example.local`;
    const password = 'PerfTest123!';

    const registerResponse = http.post(
        `${data.baseUrl}/auth/register`,
        JSON.stringify({ name, email, password }),
        { headers: { 'Content-Type': 'application/json' } },
    );

    check(registerResponse, {
        'register status is 201': (r) => r.status === 201,
    });

    const loginResponse = http.post(
        `${data.baseUrl}/auth/login`,
        JSON.stringify({ email, password }),
        { headers: { 'Content-Type': 'application/json' } },
    );

    check(loginResponse, {
        'login status is 200': (r) => r.status === 200,
        'login returns a token': (r) => typeof r.json('token') === 'string',
    });

    const token = loginResponse.json('token');
    sleep(1);

    const meResponse = http.get(
        `${data.baseUrl}/auth/me`,
        {
            headers: {
                Authorization: `Bearer ${token}`,
            },
        },
    );

    check(meResponse, {

        'auth me status is 200': (r) => r.status === 200,
    });

    const productsResponse = listProducts(data.baseUrl);
    recordResponseErrors(productsResponse, 'products_list');

    check(productsResponse, {
        'products status is 200': (r) => r.status === 200,
        'products response has items': (r) => Array.isArray(r.json('items')),
    });

    const queryIndex = exec.vu.iterationInInstance % searchQueries.length;
    const query = searchQueries[queryIndex];

    const searchResponse = searchProducts(data.baseUrl, query);
    recordResponseErrors(searchResponse, 'search_products');

    searchProductsDuration.add(searchResponse.timings.duration);

    check(searchResponse, {
        'search status is 200': (r) => r.status === 200,
        'search response has items': (r) => Array.isArray(r.json('items')),
    });

}
