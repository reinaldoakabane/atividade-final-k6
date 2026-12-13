import http from 'k6/http';

export function getCategories(baseUrl) {
    return http.get(`${baseUrl}/categories`, {
        tags: { endpoint: 'categories_list' },
    });
}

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
