import exec from 'k6/execution';

// Gera um usuário que não se repete entre VUs, iterações ou execuções.
export function generateUniqueUser() {
    const uniqueId = `${Date.now()}-${exec.vu.idInTest}-${exec.vu.iterationInInstance}`;

    return {
        name: `Cliente K6 ${uniqueId}`,
        email: `k6-${uniqueId}@example.local`,
        password: 'PerfTest123!',
    };
}
