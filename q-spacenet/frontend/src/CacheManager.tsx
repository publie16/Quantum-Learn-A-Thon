import { useEffect, useState } from 'react'
import { api, fmt } from './api'

export default function CacheManager() {
  const [analytics, setAnalytics] = useState<any>(null)
  const [disasterType, setDisasterType] = useState('flood')
  const [regionId, setRegionId] = useState(2)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')

  const load = async () => {
    try { setAnalytics(await api('/api/cache/analytics')) } catch {}
  }

  useEffect(() => { load() }, [])

  const predict = async () => {
    setBusy(true); setMsg('')
    try {
      const res = await api('/api/cache/predict', { disaster_type: disasterType, region_id: regionId })
      setAnalytics(res.analytics)
      const n = res.prediction?.prepositioned?.length ?? 0
      setMsg(`Classical demand predictor pre-positioned ${n} asset(s) for ${disasterType}.`)
    } finally { setBusy(false) }
  }

  const reset = async () => {
    setBusy(true); setMsg('')
    try {
      const res = await api('/api/cache/reset', {})
      setAnalytics(res.analytics)
      setMsg('Cache state reset.')
    } finally { setBusy(false) }
  }

  if (!analytics) return null

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        <div className="glass p-3"><div className="text-xs text-slate-400">Cache Hit Ratio</div><div className="text-xl font-mono">{fmt(analytics.hit_ratio * 100, 1)}%</div></div>
        <div className="glass p-3"><div className="text-xs text-slate-400">Cache Miss Ratio</div><div className="text-xl font-mono">{fmt(analytics.miss_ratio * 100, 1)}%</div></div>
        <div className="glass p-3"><div className="text-xs text-slate-400">Avg Access Latency</div><div className="text-xl font-mono">{fmt(analytics.avg_latency_ms, 1)} ms</div></div>
        <div className="glass p-3"><div className="text-xs text-slate-400">Storage Utilization</div><div className="text-xl font-mono">{fmt(analytics.storage_utilization * 100, 1)}%</div></div>
        <div className="glass p-3"><div className="text-xs text-slate-400">Transfer Cost</div><div className="text-xl font-mono">${fmt(analytics.total_transfer_cost, 2)}</div></div>
      </div>

      <div className="glass p-4 flex flex-wrap items-center gap-3 text-sm">
        <span className="font-medium text-cyan-300">Classical Predictive Caching:</span>
        <select value={disasterType} onChange={e => setDisasterType(e.target.value)} className="bg-ink border border-line rounded px-2 py-1">
          <option value="flood">Heavy Rainfall / Flood</option>
          <option value="forest_fire">Forest Fire</option>
          <option value="cyclone">Cyclone</option>
          <option value="network_failure">Network Failure</option>
        </select>
        <select value={regionId} onChange={e => setRegionId(+e.target.value)} className="bg-ink border border-line rounded px-2 py-1">
          {analytics.regions.map((r: any) => <option key={r.id} value={r.id}>{r.name}</option>)}
        </select>
        <button className="btn" disabled={busy} onClick={predict}>Run Demand Predictor & Pre-position</button>
        <button className="btn2" disabled={busy} onClick={reset}>Reset Cache</button>
        {msg && <span className="text-xs text-emerald-300">{msg}</span>}
      </div>

      <div className="grid md:grid-cols-3 gap-3">
        {analytics.regions.map((r: any) => (
          <div key={r.id} className="glass p-3 text-xs space-y-1">
            <div className="flex justify-between font-medium"><span>{r.name}</span><span>{r.used_tb} / {r.capacity_tb} TB</span></div>
            <div className="text-slate-400">Storage ${r.storage_cost_per_tb}/TB · Base {r.base_latency_ms} ms</div>
            <div className="pt-1">Cached: {r.cached_assets.length ? r.cached_assets.join(', ') : 'empty'}</div>
          </div>
        ))}
      </div>

      {analytics.evicted_assets?.length > 0 && (
        <div className="glass p-3 text-xs">
          <div className="font-medium mb-1 text-amber-300">Recent Cache Evictions</div>
          <ul className="space-y-0.5 text-slate-300">
            {analytics.evicted_assets.map((e: any, i: number) => (
              <li key={i}>[{e.timestamp}] Evicted <b>{e.asset_id}</b> ({e.asset_name}) from {e.region} — {e.reason}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}
