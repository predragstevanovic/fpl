export const headers = {
  'access-control-allow-origin': '*', 'access-control-allow-headers': 'authorization',
  'cache-control': 'no-store', 'x-robots-tag': 'noindex',
};
export const send = (data, status = 200) => Response.json(data, { status, headers });

/** The key comes in the Authorization header or as ?key=. */
export function keyOf(request) {
  const query = new URL(request.url, 'http://localhost').searchParams;
  return { query, key: request.headers.get('authorization')?.replace(/^Bearer\s+/i, '') ?? query.get('key') ?? '' };
}
