import { useEffect, useState } from 'react'
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts'
import { api, fmt } from './api'

const USER_CATS = [
  'Disaster Management Authority',
  'Farmers',
  'Researchers',
  'Universities',
  'NGOs',
  'Local Communities',
]

const PRIORITIES = ['normal', 'high', 'emergency']

export default function CommunityPortal({ onNotify }: { onNotify?: () => void }) {
  const [data, setData] = useState<any>(null)
  const [impact, setImpact] = useState<any>(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [lastReq, setLastReq] = useState<any>(null)
  const [form, setForm] = useState({
    user_category: 'Disaster Management Authority',
    geo_region_id: 'south-asia',
    data_type: 'SAR Emergency Imagery',
    asset_id: 'AST-004',
    priority: 'emergency',
    required_delivery_s: 5.0,
  })

  const load = async () => {
    try {
      const [reqs, imp] = await Promise.all([api('/api/requests'), api('/api/impact/metrics')])
      setData(reqs)
      setImpact(imp)
    } catch (e: any) {
      setErr(e.message)
    }
  }

  useEffect(() => { load() }, [])

  const submit = async () => {
    setBusy(true); setErr('')
    try {
      const res = await api('/api/requests/submit', form)
      setLastReq(res.request)
      await load()
      onNotify?.()
    } catch (e: any) {
      setErr(e.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div>
          <h2 className="text-lg font-medium">Community Data Request Portal & Impact</h2>
          <p className="text-xs text-slate-400">Simulated satellite data delivery workflow. All assets and metrics are simulated.</p>
        </div>
        <span className="text-xs px-2 py-1 rounded bg-cyan-500/10 border border-cyan-500/30 text-cyan-300">Simulated Assets</span>
      </div>

      {err && <div className="glass border-red-500/60 p-3 text-red-300 text-sm">{err}</div>}

      <div className="grid md:grid-cols-2 gap-4">
        <div className="glass p-4 space-y-3">
          <h3 className="font-medium text-cyan-300">Submit Satellite Data Request</h3>
          <div className="grid grid-cols-2 gap-2 text-sm">
            <label className="space-y-1">
              <span className="text-xs text-slate-400">User Category</span>
              <select value={form.user_category} onChange={e => setForm({ ...form, user_category: e.target.value })} className="w-full bg-ink border border-line rounded px-2 py-1.5">
                {USER_CATS.map(c => <option key={c} value={c}>{c}</option>)}
              </select>
            </label>
            <label className="space-y-1">
              <span className="text-xs text-slate-400">Geographical Region</span>
              <select value={form.geo_region_id} onChange={e => setForm({ ...form, geo_region_id: e.target.value })} className="w-full bg-ink border border-line rounded px-2 py-1.5">
                {(data?.geo_regions ?? []).map((g: any) => <option key={g.id} value={g.id}>{g.name}</option>)}
              </select>
            </label>
            <label className="space-y-1">
              <span className="text-xs text-slate-400">Satellite Asset (Simulated)</span>
              <select value={form.asset_id} onChange={e => {
                const a = data?.assets?.find((x: any) => x.id === e.target.value)
                setForm({ ...form, asset_id: e.target.value, data_type: a?.data_type ?? form.data_type })
              }} className="w-full bg-ink border border-line rounded px-2 py-1.5">
                {(data?.assets ?? []).map((a: any) => <option key={a.id} value={a.id}>{a.id} · {a.name} ({a.size_tb} TB)</option>)}
              </select>
            </label>
            <label className="space-y-1">
              <span className="text-xs text-slate-400">Priority</span>
              <select value={form.priority} onChange={e => setForm({ ...form, priority: e.target.value })} className="w-full bg-ink border border-line rounded px-2 py-1.5">
                {PRIORITIES.map(p => <option key={p} value={p}>{p.toUpperCase()}</option>)}
              </select>
            </label>
          </div>
          <button className="btn w-full" disabled={busy} onClick={submit}>
            {busy ? 'Routing & Delivering…' : 'Submit Data Request'}
          </button>

          {lastReq && (
            <div className="p-3 rounded bg-cyan-500/10 border border-cyan-500/30 text-xs space-y-1">
              <div className="font-medium text-cyan-200">{lastReq.id} · {lastReq.status}</div>
              <div>Route: {lastReq.satellite} → {lastReq.ground_station} → {lastReq.served_from}</div>
              <div>Cache: <b>{lastReq.cache_hit ? 'HIT' : 'MISS'}</b> · Latency: <b>{lastReq.delivery_latency_ms} ms</b> · Cost: ${lastReq.transfer_cost}</div>
            </div>
          )}
        </div>

        <div className="glass p-4 space-y-3">
          <h3 className="font-medium text-violet-300">Data Accessibility & Community Impact</h3>
          {impact && (
            <>
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="p-2.5 rounded bg-ink border border-line">
                  <div className="text-slate-400">Avg Delivery Latency</div>
                  <div className="text-lg font-mono">{fmt(impact.avg_delivery_latency_ms, 1)} ms</div>
                </div>
                <div className="p-2.5 rounded bg-ink border border-line">
                  <div className="text-slate-400">Emergency SLA Rate</div>
                  <div className="text-lg font-mono">{fmt(impact.emergency_completion_rate * 100, 0)}%</div>
                </div>
                <div className="p-2.5 rounded bg-ink border border-line">
                  <div className="text-slate-400">Cache Hit Ratio</div>
                  <div className="text-lg font-mono">{fmt(impact.cache_hit_ratio * 100, 1)}%</div>
                </div>
                <div className="p-2.5 rounded bg-ink border border-line">
                  <div className="text-slate-400">Network Availability</div>
                  <div className="text-lg font-mono">{fmt(impact.network_availability * 100, 1)}%</div>
                </div>
              </div>
              <div className="h-36">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={impact.geo_accessibility}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1c2a4d" />
                    <XAxis dataKey="id" tick={{ fill: '#94a3b8', fontSize: 10 }} />
                    <YAxis domain={[0, 1]} tick={{ fill: '#94a3b8', fontSize: 10 }} />
                    <Tooltip contentStyle={{ background: '#0b1226', border: '1px solid #1c2a4d' }} />
                    <Bar dataKey="accessibility_score" name="Accessibility" fill="#22d3ee" />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </>
          )}
        </div>
      </div>

      <div className="glass p-4">
        <h3 className="font-medium mb-2">Recent Community Requests ({data?.requests?.length ?? 0})</h3>
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="text-slate-400 border-b border-line">
              <tr><th className="py-1.5">ID</th><th>User</th><th>Region</th><th>Asset</th><th>Priority</th><th>Cache</th><th>Latency</th><th>Status</th></tr>
            </thead>
            <tbody>
              {(data?.requests ?? []).map((r: any) => (
                <tr key={r.id} className="border-b border-line/40">
                  <td className="py-1.5 font-mono">{r.id}</td>
                  <td>{r.user_category}</td>
                  <td>{r.geo_region}</td>
                  <td>{r.asset_name}</td>
                  <td className={r.priority === 'emergency' ? 'text-red-300 font-medium' : ''}>{r.priority}</td>
                  <td className={r.cache_hit ? 'text-emerald-300' : 'text-amber-300'}>{r.cache_hit ? 'HIT' : 'MISS'}</td>
                  <td className="font-mono">{r.delivery_latency_ms} ms</td>
                  <td>{r.status}</td>
                </tr>
              ))}
              {(!data?.requests || data.requests.length === 0) && (
                <tr><td colSpan={8} className="py-3 text-slate-400 text-center">No requests yet. Submit one above to trace end-to-end delivery.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
