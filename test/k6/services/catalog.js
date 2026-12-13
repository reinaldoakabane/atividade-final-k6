import http from 'k6/http';

export function searchProducts(baseUrl, query) {
    const url =
        `${baseUrl}/search/products?q=${encodeURIComponent(query)}&page=1&limit=2`;

    return http.get(url, {
        tags: { endpoint: 'search_products' },
    });
}

export function listProducts(baseUrl) {
    return http.get(`${baseUrl}/products?page=1&limit=10`, {
        tags: { endpoint: 'products_list' },
    });
}