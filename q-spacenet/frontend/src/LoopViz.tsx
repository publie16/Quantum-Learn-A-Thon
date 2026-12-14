import { useEffect, useState } from 'react'
import { Line, LineChart, XAxis, YAxis, Tooltip, ResponsiveContainer, BarChart, Bar, CartesianGrid } from 'recharts'
import { fmt } from './api'

const STAGES = ['Classical optimizer', 'Parameterized circuit', 'QPU simulator (Aer)', 'Shots → evaluation']

export function Architecture({ active }: { active: number }) {
  const box = (x: number, y: number, t: string, sub: string, i: number, c: string) => (
    <g key={i}><rect x={x} y={y} width={170} height={70} rx={10} fill={active === i ? c + '33' : '#0b1226'} stroke={active === i ? c : '#2a3b6b'} strokeWidth={active === i ? 2 : 1} />
      <text x={x + 85} y={y + 30} textAnchor="middle" fill="#e6edff" fontSize={14} fontWeight={600}>{t}</text>
      <text x={x + 85} y={y + 50} textAnchor="middle" fill="#8fa3d6" fontSize={11}>{sub}</text></g>)
  const arrow = (d: string, on: boolean) => <path d={d} fill="none" stroke={on ? '#22d3ee' : '#2a3b6b'} strokeWidth={2} className={on ? 'flow' : ''} markerEnd="url(#ar)" />
  return (
    <svg viewBox="0 0 760 250" className="w-full" role="img" aria-label="CPU to QPU simulator feedback loop">
      <defs><marker id="ar" markerWidth="8" markerHeight="8" refX="6" refY="4" orient="auto"><path d="M0,0 L8,4 L0,8 z" fill="#22d3ee" /></marker></defs>
      <text x={10} y={18} fill="#22d3ee" fontSize={12}>CPU (classical)</text><text x={400} y={18} fill="#8b5cf6" fontSize={12}>Simulated QPU (classical program emulating a quantum circuit)</text>
      {box(10, 30, 'Classical optimizer', 'COBYLA proposes γ, β', 0, '#22d3ee')}
      {box(400, 30, 'Parameterized circuit', 'H · RZZ(γ) · RX(β)', 1, '#8b5cf6')}
      {box(400, 150, 'Measurement shots', 'counts per bitstring', 2, '#8b5cf6')}
      {box(10, 150, 'Evaluation', 'bitstring → objective ⟨E⟩', 3, '#22d3ee')}
      {arrow('M180,65 L398,65', active === 0)}{arrow('M485,102 L485,148', active === 1)}
      {arrow('M398,185 L182,185', active === 2)}{arrow('M95,148 L95,102', active === 3)}
      <text x={290} y={58} textAnchor="middle" fill="#8fa3d6" fontSize={11}>γ, β</text><text x={290} y={178} textAnchor="middle" fill="#8fa3d6" fontSize={11}>counts</text>
      <text x={105} y={128} fill="#8fa3d6" fontSize={11}>feedback ⟨E⟩</text><text x={495} y={128} fill="#8fa3d6" fontSize={11}>N shots</text>
    </svg>)
}

export default function LoopViz({ q, labelOf }: { q: any; labelOf?: (bits: string) => string }) {
  const H = q.history, [k, setK] = useState(H.length - 1), [play, setPlay] = useState(false), [tick, setTick] = useState(0)
  useEffect(() => { setK(H.length - 1); setPlay(false) }, [q])
  useEffect(() => { if (!play) return; setK(0); let i = 0
    const t = setInterval(() => { i++; setTick(i); setK(Math.min(Math.floor(i / 4), H.length - 1)); if (i >= H.length * 4 - 1) { clearInterval(t); setPlay(false) } }, 160)
    return () => clearInterval(t) }, [play])
  const h = H[k], active = play ? tick % 4 : -1
  const data = H.map((x: any) => ({ it: x.iteration, e: x.expectation, best: x.best_energy_so_far }))
  const pdata = H.map((x: any) => ({ it: x.iteration, ...Object.fromEntries(x.gammas.map((g: number, i: number) => ['γ' + (i + 1), g])), ...Object.fromEntries(x.betas.map((b: number, i: number) => ['β' + (i + 1), b])) }))
  return (
    <div className="space-y-4">
      <div className="glass p-4"><Architecture active={active} />
        <div className="flex flex-wrap items-center gap-3 mt-2">
          <button className="btn" onClick={() => setPlay(true)} disabled={play}>Replay loop</button>
          <input aria-label="iteration" type="range" min={0} max={H.length - 1} value={k} onChange={e => { setPlay(false); setK(+e.target.value) }} className="flex-1 min-w-40 accent-cyan-400" />
          <span className="font-mono text-sm">iteration {h.iteration}/{H.length}</span>
        </div>
        <p className="text-xs text-slate-400 mt-1">Replay steps through the real recorded evaluations from the backend run; nothing here is simulated in the browser.{play && ' Active stage: ' + STAGES[active]}</p>
      </div>
      <div className="grid md:grid-cols-4 gap-3">
        {[['γ values', h.gammas.map((g: number) => fmt(g, 3)).join(', ')], ['β values', h.betas.map((g: number) => fmt(g, 3)).join(', ')],
          ['Shots / evaluation', h.shots], ['Mean objective ⟨E⟩', fmt(h.expectation)], ['Best sample so far', fmt(h.best_energy_so_far)], ['Qubits', q.n_qubits ?? '–'],
          ['Circuit depth', q.circuit_depth], ['Runtime', fmt(q.runtime_s, 1) + ' s']].map(([a, b]: any) =>
          <div key={a} className="glass p-3"><div className="text-xs text-slate-400">{a}</div><div className="font-mono text-lg break-all">{b}</div></div>)}
      </div>
      <div className="grid md:grid-cols-2 gap-4">
        <div className="glass p-4"><h3 className="font-medium mb-2">Objective vs iteration</h3>
          <ResponsiveContainer width="100%" height={220}><LineChart data={data}><CartesianGrid stroke="#1c2a4d" /><XAxis dataKey="it" stroke="#8fa3d6" /><YAxis stroke="#8fa3d6" domain={['auto', 'auto']} /><Tooltip contentStyle={{ background: '#0b1226', border: '1px solid #1c2a4d' }} />
            <Line dataKey="e" name="mean ⟨E⟩" stroke="#22d3ee" dot={false} /><Line dataKey="best" name="best sample" stroke="#34d399" dot={false} /></LineChart></ResponsiveContainer></div>
        <div className="glass p-4"><h3 className="font-medium mb-2">γ and β updates</h3>
          <ResponsiveContainer width="100%" height={220}><LineChart data={pdata}><CartesianGrid stroke="#1c2a4d" /><XAxis dataKey="it" stroke="#8fa3d6" /><YAxis stroke="#8fa3d6" /><Tooltip contentStyle={{ background: '#0b1226', border: '1px solid #1c2a4d' }} />
            {Object.keys(pdata[0]).filter(x => x !== 'it').map((key, i) => <Line key={key} dataKey={key} stroke={i % 2 ? '#8b5cf6' : '#22d3ee'} strokeDasharray={i > 1 ? '4 3' : ''} dot={false} />)}</LineChart></ResponsiveContainer></div>
        <div className="glass p-4"><h3 className="font-medium mb-2">Shots at iteration {h.iteration} (top 8 of {h.shots})</h3>
          <ResponsiveContainer width="100%" height={220}><BarChart data={h.top_counts.map((r: any) => ({ s: r.bitstring, c: r.count }))}><CartesianGrid stroke="#1c2a4d" /><XAxis dataKey="s" stroke="#8fa3d6" tick={{ fontSize: 9 }} interval={0} angle={-30} height={50} /><YAxis stroke="#8fa3d6" /><Tooltip contentStyle={{ background: '#0b1226', border: '1px solid #1c2a4d' }} /><Bar dataKey="c" fill="#8b5cf6" /></BarChart></ResponsiveContainer></div>
        <div className="glass p-4"><h3 className="font-medium mb-2">Final distribution at best parameters ({q.final_shots} shots)</h3>
          <ResponsiveContainer width="100%" height={220}><BarChart data={q.final_distribution.slice(0, 12).map((r: any) => ({ s: r.bitstring, p: +(r.probability * 100).toFixed(2) }))}><CartesianGrid stroke="#1c2a4d" /><XAxis dataKey="s" stroke="#8fa3d6" tick={{ fontSize: 9 }} interval={0} angle={-30} height={50} /><YAxis stroke="#8fa3d6" unit="%" /><Tooltip contentStyle={{ background: '#0b1226', border: '1px solid #1c2a4d' }} /><Bar dataKey="p" fill="#22d3ee" /></BarChart></ResponsiveContainer></div>
      </div>
      <details className="glass p-4"><summary className="cursor-pointer font-medium">Qiskit circuit at best parameters (gate counts: {Object.entries(q.circuit_gate_counts).map(([a, b]) => a + '×' + b).join(' ')})</summary>
        <pre className="text-[10px] leading-3 overflow-x-auto mt-3 font-mono text-cyan-200">{q.circuit_text}</pre></details>
    </div>)
}
