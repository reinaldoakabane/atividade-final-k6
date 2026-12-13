import { Rate } from 'k6/metrics';

export const applicationErrorRate = new Rate('application_error_rate');
export const transportErrorRate = new Rate('transport_error_rate');

export function recordResponseErrors(response, endpoint) {
  const receivedHttpResponse = response.status > 0;

  transportErrorRate.add(!receivedHttpResponse, { endpoint });

  if (receivedHttpResponse) {
    applicationErrorRate.add(response.status >= 400, { endpoint });
  }
}