import http from 'k6/http';

const JSON_HEADERS = { 'Content-Type': 'application/json' };

export function registerUser(baseUrl, user) {
    return http.post(`${baseUrl}/auth/register`, JSON.stringify(user), {
        headers: JSON_HEADERS,
        tags: { endpoint: 'auth_register' },
    });
}

export function login(baseUrl, email, password) {
    return http.post(`${baseUrl}/auth/login`, JSON.stringify({ email, password }), {
        headers: JSON_HEADERS,
        tags: { endpoint: 'auth_login' },
    });
}

export function getMe(baseUrl, token) {
    return http.get(`${baseUrl}/auth/me`, {
        headers: { Authorization: `Bearer ${token}` },
        tags: { endpoint: 'auth_me' },
    });
}
