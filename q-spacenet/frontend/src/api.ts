const _env = (import.meta as any).env || {}
const BASE = _env.VITE_API_BASE_URL || _env.VITE_API || (_env.PROD ? '' : 'http://127.0.0.1:8000')
export async function api(path: string, body?: any) {
  let res: Response
  try { res = await fetch(BASE + path, body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : undefined) }
  catch { throw new Error('Cannot reach the backend at ' + (BASE || window.location.origin) + ' (request may have timed out on Render free tier — try fewer layers/shots).') }
  if (!res.ok) {
    let d: any = ''; try { d = (await res.json()).detail } catch {}
    throw new Error(typeof d === 'string' ? d : Array.isArray(d) ? d.map((x: any) => x.msg).join('; ') : 'Request failed (' + res.status + ')')
  }
  return res.json()
}
export const fmt = (x: number, d = 2) => (x == null || isNaN(x) ? '–' : x.toFixed(d))
