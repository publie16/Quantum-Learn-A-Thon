const BASE = (import.meta as any).env?.VITE_API_BASE_URL || (import.meta as any).env?.VITE_API || 'http://127.0.0.1:8000'
export async function api(path: string, body?: any) {
  let res: Response
  try { res = await fetch(BASE + path, body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : undefined) }
  catch { throw new Error('Cannot reach the backend at ' + BASE + '. Start it with: uvicorn app.main:app --port 8000') }
  if (!res.ok) {
    let d: any = ''; try { d = (await res.json()).detail } catch {}
    throw new Error(typeof d === 'string' ? d : Array.isArray(d) ? d.map((x: any) => x.msg).join('; ') : 'Request failed (' + res.status + ')')
  }
  return res.json()
}
export const fmt = (x: number, d = 2) => (x == null || isNaN(x) ? '–' : x.toFixed(d))
