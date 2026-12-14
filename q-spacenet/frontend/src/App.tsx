import { useEffect, useState } from 'react'
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, Legend, LineChart, Line } from 'recharts'
import { api, fmt } from './api'
import Globe from './Globe'
import LoopViz from './LoopViz'
import CommunityPortal from './CommunityPortal'
import CacheManager from './CacheManager'
import ObjectDetailPanel from './ObjectDetailPanel'

const TABS = ['Overview', '3D Earth', 'Ground Station Optimization', 'Data Centre Optimization', 'Disaster Management', 'Community Portal']
const NOFAIL = { failed_stations: [], failed_sats: [], congested_stations: [], demand_multiplier: 1, emergency: false, bandwidth_scale: 1.0, weather_degradation: 0.0 }
const TT = { contentStyle: { background: '#0b1226', border: '1px solid #1c2a4d' } }

const Err = ({ e }: any) => e ? <div role="alert" className="glass border-red-500/60 p-3 text-red-300 text-sm">{e}</div> : null
const Stat = ({ a, b, c }: any) => <div className="glass p-4"><div className="text-xs text-slate-400">{a}</div><div className="text-2xl font-mono mt-1">{b}</div>{c && <div className="text-xs text-slate-400 mt-1">{c}</div>}</div>

function Compare({ r, kind, world }: any) {
  const q = r.chosen, c = r.classical, L = r.labels
  const names = (a: number[]) => a?.map((j, i) => `${L.items[i]} → ${L.options[j]}`) ?? []
  return (
    <div className="space-y-3">
      <div className="grid md:grid-cols-4 gap-3">
        <Stat a="QAOA best objective" b={fmt(q.energy)} c={q.valid ? 'valid solution' : 'INVALID – constraints violated'} />
        <Stat a="Classical optimum" b={fmt(c.cost)} c={c.method} />
        <Stat a="Gap to optimum" b={r.gap_pct == null ? '–' : fmt(r.gap_pct, 2) + '%'} c={r.gap_pct != null && r.gap_pct < 1e-6 ? 'QAOA sample matched the optimum' : 'lower is better'} />
        <Stat a="Valid-sample probability" b={fmt(r.valid_probability * 100, 2) + '%'} c={`share of ${r.qaoa.final_shots} shots that satisfy every constraint`} />
      </div>
      <div className="grid md:grid-cols-2 gap-3">
        <div className="glass p-4"><h3 className="font-medium mb-2">QAOA result {q.valid ? '' : '(invalid)'}</h3>
          {q.valid ? <ul className="text-sm font-mono">{names(q.assignment).map(x => <li key={x}>{x}</li>)}</ul> : <ul className="text-sm text-red-300 list-disc pl-5">{q.violations.map((v: string) => <li key={v}>{v}</li>)}</ul>}
          <div className="text-xs text-slate-400 mt-2">bitstring {q.bitstring} · runtime {fmt(r.qaoa.runtime_s, 1)} s · {r.qaoa.n_evaluations} circuit evaluations</div></div>
        <div className="glass p-4"><h3 className="font-medium mb-2">Classical baseline</h3>
          {c.assignment ? <ul className="text-sm font-mono">{names(c.assignment).map(x => <li key={x}>{x}</li>)}</ul> : <p className="text-red-300 text-sm">No feasible assignment exists.</p>}
          <div className="text-xs text-slate-400 mt-2">runtime {fmt(c.runtime_s * 1000, 1)} ms</div></div>
      </div>
      {kind === 'cloud' && r.input_source && <p className="text-sm text-violet-300">Input from satellite stage: {r.input_source}.</p>}
    </div>)
}

function Explain({ kind }: any) {
  return <details className="glass p-4 text-sm"><summary className="cursor-pointer font-medium">How this is formulated (QUBO → Ising)</summary>
    {kind === 'sat' ? <div className="mt-2 space-y-2 text-slate-300"><p>Variable x(i,j)=1 if satellite i uses ground station j. Energy: Σ w·latency(i,j)·x(i,j) + A·Σᵢ(Σⱼx(i,j) − 1)² + A·x(i,j) for non-visible links + B·Σⱼ(load_j − N/M)².</p>
      <p>The one-hot penalty enforces “exactly one station per satellite”; the visibility penalty enforces connectivity; the balance term spreads load. Station capacity cannot be written exactly without slack variables, so it is checked after sampling and shown as a violation if broken.</p></div>
      : <div className="mt-2 space-y-2 text-slate-300"><p>Variable y(a,r)=1 if asset a is stored in region r. Cost = transfer cost from the asset’s ingress region (set by the satellite stage’s chosen ground station) + demand-weighted access latency to research centres + storage price × size, plus a one-hot penalty and pairwise capacity penalties.</p>
        <p>Pairwise penalties are exact when at most two assets fit per region; the full capacity is verified after sampling and any violation is reported.</p></div>}
    <p className="mt-2 text-slate-300">QUBO variables become Ising spins with x=(1−z)/2; the cost layer is RZZ(2γJ) and RZ(2γh), the mixer is RX(2β). A simulator, not quantum hardware, executes the circuit.</p></details>
}

function Params({ cfg, set }: any) {
  return <div className="flex gap-3 flex-wrap text-sm items-center">
    {[['p', 'layers p', 1, 3], ['shots', 'shots', 64, 8192], ['maxiter', 'max iterations', 5, 120]].map(([k, l, mn, mx]: any) =>
      <label key={k} className="flex items-center gap-1">{l}<input type="number" min={mn} max={mx} value={cfg[k]} onChange={e => set({ ...cfg, [k]: +e.target.value })} className="w-20 bg-ink border border-line rounded px-2 py-1" /></label>)}</div>
}

export default function App() {
  const [tab, setTab] = useState(0), [world, setWorld] = useState<any>(null), [err, setErr] = useState(''), [busy, setBusy] = useState(false)
  const [cfg, setCfg] = useState({ p: 1, shots: 1024, maxiter: 30 }), [sc, setSc] = useState<any>(NOFAIL)
  const [pipe, setPipe] = useState<any>(null), [mc, setMc] = useState<any>(null), [dis, setDis] = useState<any>(null), [labSrc, setLabSrc] = useState('sat'), [selected, setSel] = useState<any>(null)
  const [gsInfoOpen, setGsInfoOpen] = useState(false), [dcInfoOpen, setDcInfoOpen] = useState(false), [showMaxCut, setShowMaxCut] = useState(false)
  const [dark, setDark] = useState(false)
  const [health, setHealth] = useState<any>(null)
  useEffect(() => { document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light') }, [dark])
  useEffect(() => { api('/api/world').then(setWorld).catch(e => setErr(e.message)); api('/api/health').then(setHealth).catch(() => {}) }, [])

  const run = async (path: string, body: any, set: any) => { setBusy(true); setErr(''); try { set(await api(path, body)) } catch (e: any) { setErr(e.message) } finally { setBusy(false) } }
  const runPipe = (cloud: boolean, scenario = sc) => run(cloud ? '/api/cloud/solve' : '/api/satellite/solve', { ...cfg, scenario }, setPipe)

  if (!world) return <div className="p-10"><h1 className="text-2xl">Q-SpaceNet</h1><Err e={err || null} />{!err && <p>Loading…</p>}</div>

  const sat = pipe?.satellite, cld = pipe?.cloud
  const lab = labSrc === 'maxcut' ? mc?.qaoa : labSrc === 'cloud' ? cld?.qaoa : sat?.qaoa
  const activeLinks = pipe?.assignment?.length ?? world.visibility.flat().filter(Boolean).length
  const avgLat = pipe?.assignment ? pipe.assignment.reduce((s: number, a: any) => s + world.latency_ms[a.sat][a.station], 0) / pipe.assignment.length : null
  const util = pipe?.placement ? pipe.placement.reduce((s: number, x: any) => s + world.satellites[x.sat].size, 0) / world.regions.reduce((s: number, r: any) => s + r.cap, 0) : null

  const toggle = (key: string, id: number) => setSc((s: any) => ({ ...s, [key]: s[key].includes(id) ? s[key].filter((x: number) => x !== id) : [...s[key], id] }))
  const SelInfo = () => { if (!selected) return <p className="text-sm text-slate-400">Click a satellite, ground station or cloud region in the globe.</p>
    const { type, id } = selected
    if (type === 'sat') { const s = world.satellites[id], a = pipe?.assignment?.find((x: any) => x.sat === id), pl = pipe?.placement?.find((x: any) => x.sat === id)
      return <div className="text-sm space-y-1"><b>{s.name}</b><div>Data {s.size} TB · access {s.freq}/h{s.critical ? ' · critical' : ''}</div>
        <div>Visible stations: {world.stations.filter((_: any, j: number) => world.visibility[id][j]).map((t: any) => t.name).join(', ')}</div>
        {a && <div className="text-cyan-300">Assigned → {world.stations[a.station].name} ({fmt(world.latency_ms[id][a.station], 1)} ms)</div>}{pl && <div className="text-violet-300">Cached in {world.regions[pl.region].name}</div>}</div> }
    if (type === 'station') { const t = world.stations[id], l = pipe?.assignment?.filter((x: any) => x.station === id) ?? []
      return <div className="text-sm space-y-1"><b>{t.name}</b><div>Capacity {t.cap} · ingress {world.regions[t.ingress].name}</div><div>Load {l.length}: {l.map((x: any) => world.satellites[x.sat].name.split(' ')[0]).join(', ') || 'none'}</div></div> }
    const r = world.regions[id], l = pipe?.placement?.filter((x: any) => x.region === id) ?? []
    return <div className="text-sm space-y-1"><b>{r.name}</b><div>Capacity {r.cap} TB · {r.price}/TB</div><div>Stores: {l.map((x: any) => world.satellites[x.sat].name.split(' ')[0]).join(', ') || 'nothing'} ({l.reduce((s: number, x: any) => s + world.satellites[x.sat].size, 0)} TB)</div></div> }

  const Run = ({ cloud }: any) => <button className="btn" disabled={busy} onClick={() => runPipe(cloud)}>{busy ? 'Running QAOA…' : cloud ? 'Run satellite → cloud pipeline' : 'Run satellite QAOA'}</button>

  return (
    <div className="min-h-full flex flex-col">
      <header className="px-4 py-3 border-b border-line flex items-center gap-4 flex-wrap">
        <h1 className="text-xl font-bold tracking-tight"><span className="text-cy">Q</span>-SpaceNet</h1>
        <nav className="flex gap-1 flex-wrap" aria-label="Sections">{TABS.map((t, i) => <button key={t} onClick={() => setTab(i)} className={'btn2 text-sm ' + (tab === i ? 'on' : '')}>{t}</button>)}</nav>
        <span className="ml-auto text-xs opacity-75">{health ? `Qiskit ${health.qiskit} · Aer simulator` : 'backend offline'}</span>
        <button className="btn2 text-xs" onClick={() => setDark(d => !d)} aria-label="Toggle theme">{dark ? 'Light Mode' : 'Dark Mode'}</button>
      </header>
      <main className="p-4 space-y-4 max-w-7xl w-full mx-auto">
        <Err e={err} />

        {tab === 0 && <>
          <h2 className="text-lg font-medium">Network overview</h2>
          <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
            <Stat a="Satellites" b={pipe ? pipe.satellites.length : world.satellites.length} c="in current scenario" />
            <Stat a="Active ground stations" b={pipe ? pipe.stations.length : world.stations.length} />
            <Stat a={pipe?.assignment ? 'Selected links' : 'Possible links'} b={activeLinks} />
            <Stat a="Cloud storage used" b={util == null ? '–' : fmt(util * 100, 0) + '%'} c={util == null ? 'run the pipeline' : 'of total region capacity'} />
            <Stat a="Mean selected latency" b={avgLat == null ? '–' : fmt(avgLat, 1) + ' ms'} c="satellite → ground (+ backhaul)" />
            <Stat a="Optimization" b={busy ? 'running' : pipe ? 'complete' : 'idle'} c={pipe ? (sat.valid_found ? 'valid QAOA solution' : 'QAOA violated constraints') : ''} />
          </div>
          <div className="flex gap-3 items-center flex-wrap"><Run cloud /><Params cfg={cfg} set={setCfg} /></div>
          <Globe world={world} failed={sc} result={pipe} selected={selected} onSelect={setSel} height={420} />
        </>}

        {tab === 1 && <div className="grid lg:grid-cols-[1fr_340px] gap-4">
          <Globe world={world} failed={sc} result={pipe} selected={selected} onSelect={setSel} height={620} />
          <div className="space-y-3">
            <ObjectDetailPanel world={world} sc={sc} pipe={pipe} selected={selected} onSelect={setSel} />
            <div className="glass p-4 space-y-2"><h3 className="font-medium">Simulate failures</h3>
              <div className="flex flex-wrap gap-1">{world.stations.map((t: any) => <button key={t.id} className={'btn2 text-xs ' + (sc.failed_stations.includes(t.id) ? 'on' : '')} onClick={() => toggle('failed_stations', t.id)}>{t.name}</button>)}</div>
              <div className="flex flex-wrap gap-1">{world.satellites.map((s: any) => <button key={s.id} className={'btn2 text-xs ' + (sc.failed_sats.includes(s.id) ? 'on' : '')} onClick={() => toggle('failed_sats', s.id)}>{s.name.split(' ')[0]}</button>)}</div>
              <p className="text-xs text-slate-400">Highlighted buttons are failed. Run to re-optimise.</p>
              <Run cloud /></div>
            <div className="glass p-4"><Params cfg={cfg} set={setCfg} /></div>
            <p className="text-xs text-slate-400">Satellites are drawn at the snapshot positions used by the optimizer; the camera slowly rotates. Cyan = satellite→ground, violet = ground→cloud, pulses show data flow.</p>
          </div></div>}

        {tab === 2 && <>
          <div className="flex gap-3 items-center flex-wrap justify-between">
            <div>
              <h2 className="text-lg font-medium">Ground Station Optimization</h2>
              <p className="text-xs text-slate-400">Which ground station should each satellite communicate with?</p>
            </div>
            <div className="flex gap-2 items-center flex-wrap">
              <Run cloud={false} />
              <Params cfg={cfg} set={setCfg} />
              <button className={'btn2 text-sm ' + (gsInfoOpen ? 'on' : '')} onClick={() => setGsInfoOpen(v => !v)}>
                {gsInfoOpen ? 'Close Info & Quantum Lab' : 'Info & Quantum Lab'}
              </button>
            </div>
          </div>
          <div className="glass p-3 flex flex-wrap gap-4 items-center text-xs">
            <label className="flex items-center gap-2">Bandwidth scale: <b>{sc.bandwidth_scale}×</b>
              <input type="range" min={0.3} max={2.0} step={0.1} value={sc.bandwidth_scale} onChange={e => setSc({ ...sc, bandwidth_scale: +e.target.value })} />
            </label>
            <label className="flex items-center gap-2">Weather degradation: <b>{Math.round(sc.weather_degradation * 100)}%</b>
              <input type="range" min={0} max={0.6} step={0.05} value={sc.weather_degradation} onChange={e => setSc({ ...sc, weather_degradation: +e.target.value })} />
            </label>
          </div>
          {gsInfoOpen && (
            <div className="glass p-4 space-y-4 border-cyan-500/40">
              <div className="flex justify-between items-center">
                <h3 className="font-medium text-cyan-300">Quantum Lab — Ground Station Assignment QUBO</h3>
                <button className="btn2 text-xs" onClick={() => setShowMaxCut(v => !v)}>
                  {showMaxCut ? 'Hide Max-Cut Example' : 'Understanding QAOA through Max-Cut'}
                </button>
              </div>
              <Explain kind="sat" />
              {sat?.qaoa ? <LoopViz q={sat.qaoa} /> : <p className="text-xs text-slate-400">Run Ground Station Optimization above to inspect live QAOA γ/β iterations and measurement shots.</p>}
              {showMaxCut && <div className="border-t border-line pt-4"><MaxCut run={run} cfg={cfg} setCfg={setCfg} mc={mc} setMc={setMc} busy={busy} /></div>}
            </div>
          )}
          {sat ? <Compare r={sat} kind="sat" world={world} /> : <p className="text-slate-400">Run the optimizer to compare QAOA with the exhaustive classical baseline.</p>}</>}

        {tab === 3 && <>
          <div className="flex gap-3 items-center flex-wrap justify-between">
            <div>
              <h2 className="text-lg font-medium">Data Centre Optimization</h2>
              <p className="text-xs text-slate-400">In which data centre should each satellite data asset be stored?</p>
            </div>
            <div className="flex gap-2 items-center flex-wrap">
              <Run cloud />
              <Params cfg={cfg} set={setCfg} />
              <button className={'btn2 text-sm ' + (dcInfoOpen ? 'on' : '')} onClick={() => setDcInfoOpen(v => !v)}>
                {dcInfoOpen ? 'Close Info & Quantum Lab' : 'Info & Quantum Lab'}
              </button>
            </div>
          </div>
          {dcInfoOpen && (
            <div className="glass p-4 space-y-4 border-violet-500/40">
              <div className="flex justify-between items-center">
                <h3 className="font-medium text-violet-300">Quantum Lab — Data Centre Cache Placement QUBO</h3>
                <button className="btn2 text-xs" onClick={() => setShowMaxCut(v => !v)}>
                  {showMaxCut ? 'Hide Max-Cut Example' : 'Understanding QAOA through Max-Cut'}
                </button>
              </div>
              <Explain kind="cloud" />
              {cld?.qaoa ? <LoopViz q={cld.qaoa} /> : <p className="text-xs text-slate-400">Run Data Centre Optimization above to inspect live QAOA γ/β iterations and measurement shots.</p>}
              {showMaxCut && <div className="border-t border-line pt-4"><MaxCut run={run} cfg={cfg} setCfg={setCfg} mc={mc} setMc={setMc} busy={busy} /></div>}
            </div>
          )}
          <CacheManager />
          {cld ? <Compare r={cld} kind="cloud" world={world} /> : <p className="text-slate-400">Runs the satellite stage first, then places each data asset starting from the chosen ground station’s ingress region.</p>}</>}

        {tab === 4 && <Disaster world={world} cfg={cfg} setCfg={setCfg} run={run} dis={dis} setDis={setDis} busy={busy} selected={selected} setSel={setSel} />}

        {tab === 5 && <CommunityPortal />}
      </main>
    </div>)
}

function MaxCut({ run, cfg, setCfg, mc, setMc, busy }: any) {
  const n = 5, pos = Array.from({ length: n }, (_, i) => [200 + 130 * Math.cos(2 * Math.PI * i / n - Math.PI / 2), 160 + 120 * Math.sin(2 * Math.PI * i / n - Math.PI / 2)])
  const [edges, setEdges] = useState<[number, number][]>([[0, 1], [1, 2], [2, 3], [3, 4], [4, 0], [0, 2]]), [pick, setPick] = useState<number | null>(null), [view, setView] = useState('qaoa')
  const click = (i: number) => { if (pick == null) return setPick(i); if (pick !== i) { const k = edges.findIndex(([a, b]) => (a === pick && b === i) || (a === i && b === pick)); setEdges(k >= 0 ? edges.filter((_, x) => x !== k) : [...edges, [pick, i]]) } setPick(null) }
  const part = mc ? (view === 'qaoa' ? mc.qaoa.partition : mc.exact.partition) : null
  const color = (i: number) => !part ? '#64748b' : part.set_a.includes(i) ? '#22d3ee' : '#8b5cf6'
  return <>
    <div className="flex gap-3 items-center flex-wrap"><h2 className="text-lg font-medium">Max-Cut playground</h2>
      <button className="btn" disabled={busy || !edges.length} onClick={() => run('/api/maxcut/solve', { num_nodes: n, edges: edges.map(([u, v]) => ({ u, v })), p: Math.max(cfg.p, 2), shots: cfg.shots, maxiter: cfg.maxiter }, setMc)}>{busy ? 'Running…' : 'Run QAOA'}</button><Params cfg={cfg} set={setCfg} /></div>
    <p className="text-sm text-slate-300 max-w-3xl">Split the nodes into two groups to cut as many edges as possible. Click one node, then another, to add or remove an edge. QAOA samples candidate splits (each shot is one bitstring: bit i is node i’s group); the CPU adjusts γ and β to make high-cut splits more likely.</p>
    <div className="grid lg:grid-cols-2 gap-4">
      <div className="glass p-3"><div className="flex gap-2 mb-1"><button className={'btn2 text-xs ' + (view === 'qaoa' ? 'on' : '')} onClick={() => setView('qaoa')}>QAOA best</button><button className={'btn2 text-xs ' + (view === 'exact' ? 'on' : '')} onClick={() => setView('exact')}>Exact optimum</button></div>
        <svg viewBox="0 0 400 320" className="w-full">{edges.map(([a, b], k) => { const cut = part && part.cut_edges.some(([u, v]: any) => (u === a && v === b) || (u === b && v === a)); return <line key={k} x1={pos[a][0]} y1={pos[a][1]} x2={pos[b][0]} y2={pos[b][1]} stroke={cut ? '#fbbf24' : '#334155'} strokeWidth={cut ? 4 : 2} strokeDasharray={cut ? '' : '4 3'} /> })}
          {pos.map(([x, y], i) => <g key={i} onClick={() => click(i)} className="cursor-pointer"><circle cx={x} cy={y} r={20} fill={color(i)} stroke={pick === i ? '#fff' : '#0b1226'} strokeWidth={3} /><text x={x} y={y + 5} textAnchor="middle" fontWeight={700} fill="#04111c">{i}</text></g>)}</svg>
        <p className="text-xs text-slate-400">Cyan / violet = the two groups. Amber edges are cut.</p></div>
      <div className="space-y-3">{mc ? <>
        <div className="grid grid-cols-2 gap-3"><Stat a="QAOA best cut" b={mc.qaoa.best_cut} c={mc.qaoa.found_optimum ? 'matches optimum' : 'below optimum'} /><Stat a="Exact optimum" b={mc.exact.cut} c="brute force over 2ⁿ splits" />
          <Stat a="Approximation ratio" b={fmt(mc.qaoa.approximation_ratio, 3)} c="expected cut ÷ optimum" /><Stat a="P(optimal) in final shots" b={fmt(mc.qaoa.probability_of_optimal * 100, 1) + '%'} /></div>
        <div className="glass p-3 max-h-56 overflow-auto"><table className="w-full text-sm font-mono"><thead><tr className="text-slate-400 text-left"><th>bitstring</th><th>shots</th><th>cut</th></tr></thead><tbody>{mc.qaoa.final_distribution.slice(0, 12).map((r: any) => <tr key={r.bitstring} className={r.is_optimal ? 'text-emerald-300' : ''}><td>{r.bitstring}</td><td>{r.count}</td><td>{r.cut}</td></tr>)}</tbody></table></div>
        <ul className="text-xs text-slate-400 list-disc pl-4">{mc.notes.map((x: string) => <li key={x}>{x}</li>)}</ul></> : <p className="text-slate-400">Run QAOA to see the loop, measured bitstrings and the comparison with the exact answer.</p>}</div></div>
    {mc && <LoopViz q={mc.qaoa} />}</>
}

function Disaster({ world, cfg, setCfg, run, dis, setDis, busy, selected, setSel }: any) {
  const [kind, setKind] = useState('station'), [target, setTarget] = useState(0), [emerg, setEmerg] = useState(false)
  const build = () => ({ failed_stations: kind === 'station' ? [target] : [], failed_sats: kind === 'sat' ? [target] : [], congested_stations: kind === 'congestion' ? [target] : [], demand_multiplier: kind === 'surge' ? 3 : 1, emergency: emerg || kind === 'emergency' })
  const list = kind === 'sat' ? world.satellites : world.stations, noTarget = kind === 'surge' || kind === 'emergency'
  const a = dis?.after, b = dis?.before
  const row = (res: any) => res?.assignment?.map((x: any) => `${world.satellites[x.sat].name.split(' ')[0]}→${world.stations[x.station].name}`).join(', ')
  const prow = (res: any) => res?.placement?.map((x: any) => `${world.satellites[x.sat].name.split(' ')[0]}→${world.regions[x.region].name}`).join(', ')
  return <>
    <h2 className="text-lg font-medium">Disaster simulator</h2>
    <div className="glass p-4 flex gap-3 items-center flex-wrap">
      <select aria-label="Event" value={kind} onChange={e => { setKind(e.target.value); setTarget(0) }} className="bg-ink border border-line rounded px-2 py-1"><option value="station">Ground station failure</option><option value="sat">Satellite failure</option><option value="surge">Demand surge (×3)</option><option value="congestion">Network congestion</option><option value="emergency">Emergency transmission</option></select>
      {!noTarget && <select aria-label="Target" value={target} onChange={e => setTarget(+e.target.value)} className="bg-ink border border-line rounded px-2 py-1">{list.map((x: any) => <option key={x.id} value={x.id}>{x.name}</option>)}</select>}
      <label className="text-sm flex items-center gap-1"><input type="checkbox" checked={emerg || kind === 'emergency'} disabled={kind === 'emergency'} onChange={e => setEmerg(e.target.checked)} />Emergency mode (critical data ×4 priority)</label>
      <button className="btn" disabled={busy} onClick={() => run('/api/disaster/run', { ...cfg, scenario: build() }, setDis)}>{busy ? 'Re-optimising…' : 'Trigger event'}</button><Params cfg={cfg} set={setCfg} /></div>
    {!dis ? <p className="text-slate-400">Trigger an event to re-run both QAOA stages and compare the network before and after.</p> : <>
      {a?.error && <Err e={a.error} />}
      <div className="grid md:grid-cols-4 gap-3"><Stat a="Affected satellites" b={dis.affected_sats.length} c={dis.affected_sats.map((i: number) => world.satellites[i].name.split(' ')[0]).join(', ') || 'none'} />
        <Stat a="Re-routed links" b={dis.rerouted.length} /><Stat a="Moved cloud assets" b={dis.moved_assets.length} />
        <Stat a="Satellite objective" b={`${fmt(b.satellite.chosen.energy, 1)} → ${a.satellite?.chosen ? fmt(a.satellite.chosen.energy, 1) : '–'}`} c="before → after (QAOA best)" /></div>
      <div className="grid lg:grid-cols-2 gap-4"><Globe world={world} failed={dis.after.scenario} result={a} selected={selected} onSelect={setSel} height={420} />
        <div className="glass p-4 text-sm space-y-3"><div><b className="text-cyan-300">Before</b><div className="font-mono text-xs mt-1">{row(b)}</div><div className="font-mono text-xs text-violet-300">{prow(b)}</div></div>
          <div><b className="text-amber-300">After</b>{a.error ? null : <><div className="font-mono text-xs mt-1">{row(a)}</div><div className="font-mono text-xs text-violet-300">{prow(a)}</div></>}</div>
          <div className="text-xs text-slate-400">Cloud objective {fmt(b.cloud?.chosen.energy, 1)} → {fmt(a.cloud?.chosen.energy, 1)}. Satellite stage after the event: {a.satellite.valid_found ? 'QAOA produced a valid assignment' : 'QAOA sample violated constraints; classical fallback used'}.</div>
          {a.satellite?.chosen && !a.satellite.chosen.valid && <ul className="text-red-300 text-xs list-disc pl-4">{a.satellite.chosen.violations.map((v: string) => <li key={v}>{v}</li>)}</ul>}</div></div></>}</>
}

function Analytics({ sat, cld, mc }: any) {
  const rows = [sat && { n: 'Satellite', r: sat }, cld && { n: 'Cloud', r: cld }].filter(Boolean) as any[]
  const runtime = [...rows.map(x => ({ n: x.n, qaoa: x.r.qaoa.runtime_s, classical: x.r.classical.runtime_s })), ...(mc ? [{ n: 'Max-Cut', qaoa: mc.qaoa.runtime_s, classical: mc.exact.runtime_s }] : [])]
  const gap = [...rows.map(x => ({ n: x.n, gap: x.r.gap_pct ?? 0, valid: +(x.r.valid_probability * 100).toFixed(2) })), ...(mc ? [{ n: 'Max-Cut', gap: 100 * (mc.exact.cut - mc.qaoa.best_cut) / mc.exact.cut, valid: 100 }] : [])]
  const len = Math.max(0, ...rows.map(x => x.r.qaoa.history.length), mc ? mc.qaoa.history.length : 0)
  const conv = Array.from({ length: len }, (_, i) => ({ it: i + 1, ...Object.fromEntries(rows.map(x => [x.n, x.r.qaoa.history[i]?.best_energy_so_far])) }))
  if (!rows.length && !mc) return <p className="text-slate-400">Run at least one optimizer (Max-Cut, Satellite or Cloud) to populate the analytics.</p>
  return <div className="space-y-4"><h2 className="text-lg font-medium">QAOA vs classical</h2>
    <div className="grid md:grid-cols-2 gap-4">
      <div className="glass p-4"><h3 className="font-medium mb-2">Runtime (seconds)</h3><ResponsiveContainer width="100%" height={240}><BarChart data={runtime}><CartesianGrid stroke="#1c2a4d" /><XAxis dataKey="n" stroke="#8fa3d6" /><YAxis stroke="#8fa3d6" /><Tooltip {...TT} /><Legend /><Bar dataKey="qaoa" fill="#8b5cf6" name="QAOA (simulated)" /><Bar dataKey="classical" fill="#22d3ee" name="Classical" /></BarChart></ResponsiveContainer></div>
      <div className="glass p-4"><h3 className="font-medium mb-2">Solution quality gap to classical optimum (%)</h3><ResponsiveContainer width="100%" height={240}><BarChart data={gap}><CartesianGrid stroke="#1c2a4d" /><XAxis dataKey="n" stroke="#8fa3d6" /><YAxis stroke="#8fa3d6" /><Tooltip {...TT} /><Bar dataKey="gap" fill="#fbbf24" name="gap %" /></BarChart></ResponsiveContainer></div>
      <div className="glass p-4"><h3 className="font-medium mb-2">Constraint satisfaction: valid share of final shots (%)</h3><ResponsiveContainer width="100%" height={240}><BarChart data={gap}><CartesianGrid stroke="#1c2a4d" /><XAxis dataKey="n" stroke="#8fa3d6" /><YAxis stroke="#8fa3d6" /><Tooltip {...TT} /><Bar dataKey="valid" fill="#34d399" name="valid %" /></BarChart></ResponsiveContainer></div>
      <div className="glass p-4"><h3 className="font-medium mb-2">Convergence: best sampled energy per iteration</h3><ResponsiveContainer width="100%" height={240}><LineChart data={conv}><CartesianGrid stroke="#1c2a4d" /><XAxis dataKey="it" stroke="#8fa3d6" /><YAxis stroke="#8fa3d6" domain={['auto', 'auto']} /><Tooltip {...TT} /><Legend />{rows.map((x, i) => <Line key={x.n} dataKey={x.n} stroke={i ? '#8b5cf6' : '#22d3ee'} dot={false} />)}</LineChart></ResponsiveContainer></div></div>
    <p className="glass p-4 text-sm text-slate-300">Reading these honestly: the classical baselines are exact and run in milliseconds at these sizes, while QAOA runs on a classical simulator and takes seconds. Nothing here demonstrates quantum advantage. The point is a working hybrid loop on problems small enough to verify.</p></div>
}
