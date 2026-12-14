/* global __ENV */
import http from 'k6/http';
import { check } from 'k6';

// 30 s smoke load (LT-NF / NF-1 shape, reduced to a smoke): 10 VUs for 30 s, 100% guest
// page GETs. Targets from docs/testing/PERFORMANCE_AND_LOAD_TESTS.md §3a NF-1:
// guest-view p95 ≤ 150 ms, error rate < 0.1%.
const BASE = __ENV.BASE_URL;

export const options = {
  scenarios: {
    smoke: { executor: 'constant-vus', vus: 10, duration: '30s' },
  },
  thresholds: {
    http_req_failed: ['rate<0.001'],
    http_req_duration: ['p(95)<150'],
  },
};

export function setup() {
  const created = http.post(`${BASE}/v1/events`, JSON.stringify({ title: 'P5-12 k6 smoke' }), {
    headers: { 'Content-Type': 'application/json' },
  });
  check(created, { 'event created': (r) => r.status === 201 });
  return { guestPath: created.json('guestPath') };
}

export default function (data) {
  const response = http.get(`${BASE}${data.guestPath}`);
  check(response, { 'guest page 200': (r) => r.status === 200 });
}

export function handleSummary(data) {
  const file = __ENV.K6_SUMMARY_FILE;
  return file ? { [file]: JSON.stringify(data, null, 2) } : { stdout: JSON.stringify(data) };
}
