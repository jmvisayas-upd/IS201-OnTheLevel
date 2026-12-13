import { createServer } from 'node:http';

const { RECORDS_USERNAME, RECORDS_PASSWORD } = process.env;
if (!RECORDS_USERNAME || !RECORDS_PASSWORD) {
  throw new Error('Set RECORDS_USERNAME and RECORDS_PASSWORD.');
}

const upstream = 'https://snazzy-chocolate-starling-53.hostingersite.com/';

async function fetchRecords() {
  const cookies = new Map();
  const signal = AbortSignal.timeout(12_000);

  async function request(url, options = {}) {
    const cookie = [...cookies.values()].join('; ');
    const response = await fetch(url, {
      ...options,
      headers: cookie ? { Cookie: cookie } : {},
      redirect: 'manual',
      signal,
    });

    for (const value of response.headers.getSetCookie()) {
      const pair = value.split(';', 1)[0];
      cookies.set(pair.split('=', 1)[0], pair);
    }
    return response;
  }

  const page = await request(upstream);
  const csrf = /name="csrf" value="([^"]+)"/.exec(await page.text())?.[1];
  if (!page.ok || !csrf) throw new Error('Could not read the upstream login form.');

  const login = await request(upstream, {
    method: 'POST',
    body: new URLSearchParams({
      csrf,
      name: RECORDS_USERNAME,
      password: RECORDS_PASSWORD,
      login: '1',
    }),
  });
  await login.body?.cancel();
  if (!login.ok && ![302, 303].includes(login.status)) {
    throw new Error(`Upstream login returned HTTP ${login.status}.`);
  }

  const records = await request(`${upstream}?api=records`);
  if (!records.ok) {
    await records.body?.cancel();
    throw new Error(`Upstream records returned HTTP ${records.status}.`);
  }
  return JSON.stringify(await records.json());
}

createServer(async (request, response) => {
  response.setHeader('Cache-Control', 'no-store');
  response.setHeader('Content-Type', 'application/json; charset=utf-8');
  response.setHeader('Vary', 'Origin');

  const origin = request.headers.origin;
  if (origin === 'null' || origin === 'https://s4m0k.github.io') {
    response.setHeader('Access-Control-Allow-Origin', origin);
    response.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  }

  function send(status, body) {
    response.writeHead(status).end(body);
  }

  if (request.url !== '/api/v1/is201/data') return send(404, '{"error":"Not found"}');
  if (request.method === 'OPTIONS') return send(204);
  if (request.method !== 'GET') {
    response.setHeader('Allow', 'GET, OPTIONS');
    return send(405, '{"error":"Method not allowed"}');
  }

  try {
    send(200, await fetchRecords());
  } catch (error) {
    console.error('Records request failed:', error.message);
    send(502, '{"error":"Upstream records unavailable"}');
  }
}).listen(8080, '0.0.0.0');
