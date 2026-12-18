import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';

const files = new Map([
  ['/', ['index.html', 'text/html']],
  ['/style.css', ['style.css', 'text/css']],
  ['/app.js', ['app.js', 'text/javascript']],
]);

function send(response, status, type, body) {
  response.writeHead(status, {
    'Content-Type': `${type}; charset=utf-8`,
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  });
  response.end(body);
}

function json(response, status, body) {
  send(response, status, 'application/json', JSON.stringify(body));
}

function validDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value ?? '') || value.startsWith('0000')) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

function lines(value) {
  return String(value ?? '').split(/<br\s*\/?\s*>|\r?\n/i).map(line => line.trim()).filter(Boolean);
}

export function createMealServer(fetchMeals = fetch) {
  return createServer(async (request, response) => {
    try {
      const url = new URL(request.url, 'http://localhost');
      if (request.method !== 'GET') {
        response.setHeader('Allow', 'GET');
        return json(response, 405, { error: '지원하지 않는 요청입니다.' });
      }

      if (url.pathname !== '/api/meals') {
        const file = files.get(url.pathname);
        if (!file) return send(response, 404, 'text/plain', '페이지를 찾을 수 없습니다.');
        const [filename, type] = file;
        const body = await readFile(new URL(filename, import.meta.url));
        return send(response, 200, type, body);
      }

      const date = url.searchParams.get('date');
      if (!validDate(date)) return json(response, 400, { error: '올바른 날짜를 선택해 주세요.' });

      const upstream = new URL('https://open.neis.go.kr/hub/mealServiceDietInfo');
      const key = process.env.NEIS_API_KEY?.trim();
      upstream.search = new URLSearchParams({
        Type: 'json', pIndex: '1', pSize: key ? '100' : '5',
        ATPT_OFCDC_SC_CODE: 'C10', SD_SCHUL_CODE: '7150107', MLSV_YMD: date.replaceAll('-', ''),
      });
      if (key) upstream.searchParams.set('KEY', key);

      const reply = await fetchMeals(upstream, { signal: AbortSignal.timeout(10000) });
      if (!reply.ok) throw new Error('Unexpected upstream HTTP status');
      const data = await reply.json();
      if (data.RESULT?.CODE === 'INFO-200') return json(response, 200, { meals: [] });
      if (data.RESULT?.CODE === 'ERROR-290') {
        const error = key ? '나이스 API 인증키를 확인해 주세요.' : '나이스 API 인증키가 필요합니다. 서버의 NEIS_API_KEY를 설정해 주세요.';
        return json(response, 502, { error });
      }

      const rows = data.mealServiceDietInfo?.find(block => Array.isArray(block.row))?.row;
      if (!rows) throw new Error('Unexpected upstream response');
      const meals = rows.map(row => ({
        name: row.MMEAL_SC_NM || '급식',
        dishes: lines(row.DDISH_NM),
        calories: row.CAL_INFO || '',
        nutrition: lines(row.NTR_INFO),
        origin: lines(row.ORPLC_INFO),
      }));
      return json(response, 200, { meals });
    } catch {
      return json(response, 502, { error: '급식 정보를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.' });
    }
  });
}
