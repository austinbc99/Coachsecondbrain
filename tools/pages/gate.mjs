/* Is an address behind the Cloudflare Access sign-in? Asked with no cookies, following nothing. */
export const LOGIN = process.env.LOGIN_HOST_SUFFIX || '.cloudflareaccess.com';   // the override is for local tests
export async function ask(url) {
  let r;
  try { r = await fetch(url, { redirect: 'manual', cache: 'no-store', signal: AbortSignal.timeout(20000) }); }
  catch (e) { return { state: 'unknown', why: 'no answer (' + ((e.cause && e.cause.code) || e.name) + ')' }; }
  await r.body?.cancel().catch(() => {});
  const to = r.headers.get('location') || '';
  if (r.status >= 300 && r.status < 400) {
    let host = ''; try { host = new URL(to, url).host; } catch (e) {}
    if (('.' + host).endsWith(LOGIN)) return { state: 'blocked', why: r.status + ' to the sign-in' };
    return { state: 'open', why: r.status + ' redirect that is not the sign-in' };
  }
  if (r.status === 401 || (r.status === 403 && /cloudflareaccess|cf-access/i.test([...r.headers].join()))) return { state: 'blocked', why: String(r.status) };
  if (r.status >= 500 || r.status === 429 || r.status === 403) return { state: 'unknown', why: String(r.status) };
  return { state: 'open', why: String(r.status) };                                // a 404 also means nobody asked for a sign-in
}
