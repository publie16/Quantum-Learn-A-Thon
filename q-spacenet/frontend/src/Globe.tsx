import { useRef, useMemo, useEffect, useState } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { OrbitControls, Html, Stars, Line } from '@react-three/drei'
import * as THREE from 'three'

const R = 1
export const ll = (lat: number, lon: number, r = R) => { const a = lat * Math.PI / 180, b = lon * Math.PI / 180; return new THREE.Vector3(r * Math.cos(a) * Math.cos(b), r * Math.sin(a), -r * Math.cos(a) * Math.sin(b)) }

const DISASTER_MARKERS = [
  { id: 'flood', name: 'Assam / Bangladesh Flood (Sim)', lat: 26.1, lon: 91.7, color: '#22d3ee' },
  { id: 'fire', name: 'California Wildfire (Sim)', lat: 37.8, lon: -120.4, color: '#f97316' },
  { id: 'cyclone', name: 'Bay of Bengal Cyclone (Sim)', lat: 16.5, lon: 86.2, color: '#eab308' },
]

function makeProceduralEarthTexture(mode: 'day' | 'night' | 'disaster') {
  const c = document.createElement('canvas')
  c.width = 512; c.height = 256
  const ctx = c.getContext('2d')!
  ctx.fillStyle = mode === 'night' ? '#04091a' : mode === 'disaster' ? '#08182e' : '#0b2b5e'
  ctx.fillRect(0, 0, 512, 256)
  // Continents (stylized geographic landmasses)
  ctx.fillStyle = mode === 'night' ? '#132240' : mode === 'disaster' ? '#16384d' : '#1e5245'
  const blobs = [
    [110, 80, 45, 30], [140, 155, 28, 42], [255, 72, 35, 22],
    [275, 130, 32, 42], [355, 82, 65, 35], [405, 175, 26, 20],
  ]
  blobs.forEach(([x, y, rx, ry]) => {
    ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0.2, 0, Math.PI * 2); ctx.fill()
  })
  if (mode === 'night') {
    ctx.fillStyle = '#fbbf24'
    for (let i = 0; i < 60; i++) {
      ctx.fillRect((i * 73) % 500, 40 + ((i * 37) % 170), 2, 2)
    }
  }
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

function Pulse({ a, b, color, speed = 0.5, offset = 0 }: any) {
  const ref = useRef<THREE.Mesh>(null!)
  useFrame(({ clock }) => { const t = ((clock.elapsedTime * speed + offset) % 1); ref.current.position.lerpVectors(a, b, t) })
  return <mesh ref={ref}><sphereGeometry args={[0.012, 12, 12]} /><meshBasicMaterial color={color} /></mesh>
}
function Arc({ a, b, color, width = 1, opacity = 1, lift = 0.25 }: any) {
  const pts = useMemo(() => { const m = a.clone().add(b).multiplyScalar(0.5).normalize().multiplyScalar(1 + lift * a.distanceTo(b)); return new THREE.QuadraticBezierCurve3(a, m, b).getPoints(32) }, [a, b])
  return <Line points={pts} color={color} lineWidth={width} transparent opacity={opacity} />
}

function SelectionRing({ pos, color = '#22d3ee' }: { pos: THREE.Vector3; color?: string }) {
  const ref = useRef<THREE.Mesh>(null!)
  useFrame(({ clock }) => {
    const s = 1 + 0.25 * Math.sin(clock.elapsedTime * 4)
    ref.current.scale.set(s, s, s)
    ref.current.lookAt(0, 0, 0)
  })
  return (
    <mesh ref={ref} position={pos}>
      <ringGeometry args={[0.065, 0.082, 32]} />
      <meshBasicMaterial color={color} side={THREE.DoubleSide} transparent opacity={0.9} />
    </mesh>
  )
}

function CameraRig({ targetPos }: { targetPos: THREE.Vector3 | null }) {
  const { camera } = useThree()
  const goal = useRef<THREE.Vector3 | null>(null)
  useEffect(() => {
    if (targetPos) {
      goal.current = targetPos.clone().normalize().multiplyScalar(2.45)
    } else {
      goal.current = null
    }
  }, [targetPos])
  useFrame((_, dt) => {
    if (goal.current) {
      camera.position.lerp(goal.current, Math.min(1, dt * 3.5))
      if (camera.position.distanceTo(goal.current) < 0.04) goal.current = null
    }
  })
  return null
}

export default function Globe({ world, failed, result, selected, onSelect, height = 520 }: any) {
  const [viewMode, setViewMode] = useState<'day' | 'night' | 'disaster'>('day')
  const earthTex = useMemo(() => makeProceduralEarthTexture(viewMode), [viewMode])
  const sats = world.satellites, sts = world.stations, regs = world.regions, users = world.users
  const fs = new Set(failed?.failed_stations ?? []), fsat = new Set(failed?.failed_sats ?? [])
  const assign = result?.assignment ?? [], place = result?.placement ?? []
  const P = (o: any, r: number) => ll(o.lat, o.lon, r)
  const sel = (type: string, id: number) => selected?.type === type && selected.id === id
  const selPos = useMemo(() => {
    if (!selected) return null
    if (selected.type === 'sat' && sats[selected.id]) return P(sats[selected.id], 1.45)
    if (selected.type === 'station' && sts[selected.id]) return P(sts[selected.id], 1.01)
    if (selected.type === 'region' && regs[selected.id]) return P(regs[selected.id], 1.15)
    return null
  }, [selected, sats, sts, regs])
  return (
    <div style={{ height }} className="relative rounded-xl overflow-hidden glass">
      <Canvas camera={{ position: [0, 0.6, 3.2], fov: 45 }}>
        <CameraRig targetPos={selPos} />
        <ambientLight intensity={0.9} /><directionalLight position={[3, 2, 4]} intensity={1.2} />
        <Stars radius={50} depth={30} count={1500} factor={2} fade />
        <mesh><sphereGeometry args={[R, 64, 64]} /><meshStandardMaterial map={earthTex} roughness={0.85} metalness={0.05} /></mesh>
        <mesh><sphereGeometry args={[R * 1.035, 48, 48]} /><meshBasicMaterial color="#38bdf8" transparent opacity={0.1} side={THREE.BackSide} /></mesh>
        <mesh><sphereGeometry args={[R * 1.003, 24, 18]} /><meshBasicMaterial color="#1e3a8a" wireframe transparent opacity={0.22} /></mesh>
        {viewMode === 'disaster' && DISASTER_MARKERS.map(d => (
          <mesh key={d.id} position={P(d, 1.02)}>
            <sphereGeometry args={[0.028, 16, 16]} />
            <meshBasicMaterial color={d.color} />
            <Html distanceFactor={7} position={[0, 0.06, 0]} style={{ pointerEvents: 'none' }}>
              <span className="text-[11px] font-medium px-1.5 py-0.5 rounded bg-ink/80 text-amber-200 whitespace-nowrap">{d.name}</span>
            </Html>
          </mesh>
        ))}
        {/* all visible links, faint */}
        {sats.map((s: any, i: number) => fsat.has(s.id) ? null : sts.map((t: any, j: number) => world.visibility[i][j] && !fs.has(t.id) &&
          <Arc key={`v${i}-${j}`} a={P(s, 1.45)} b={P(t, 1.0)} color="#38bdf8" opacity={0.12} lift={0} />))}
        {assign.map((a: any, k: number) => { const s = sats[a.sat], t = sts[a.station]; if (!s || !t) return null
          const A = P(s, 1.45), B = P(t, 1.0), reg = place.find((x: any) => x.sat === a.sat), g = reg && regs[reg.region]
          return <group key={'a' + k}><Arc a={A} b={B} color="#22d3ee" width={2.5} lift={0} />
            <Pulse a={A} b={B} color="#a5f3fc" offset={k * 0.2} />
            {g && <><Arc a={P(t, 1.0)} b={P(g, 1.15)} color="#8b5cf6" width={2} /><Pulse a={P(t, 1.0)} b={P(g, 1.15)} color="#ddd6fe" speed={0.35} offset={k * 0.15} /></>}</group> })}
        {sts.map((t: any) => <mesh key={'t' + t.id} position={P(t, 1.01)} onClick={(e) => { e.stopPropagation(); onSelect?.({ type: 'station', id: t.id }) }}>
          <boxGeometry args={[0.045, 0.045, 0.045]} /><meshStandardMaterial color={fs.has(t.id) ? '#f87171' : sel('station', t.id) ? '#ffffff' : '#34d399'} emissive={fs.has(t.id) ? '#7f1d1d' : '#065f46'} />
          {sel('station', t.id) && (
            <mesh position={[0, 0.14, 0]}>
              <cylinderGeometry args={[0.004, 0.012, 0.28, 12]} />
              <meshBasicMaterial color="#34d399" transparent opacity={0.75} />
            </mesh>
          )}
          <Html distanceFactor={7} position={[0, 0.07, 0]} style={{ pointerEvents: 'none' }}><span className="text-[11px] font-medium text-emerald-200 whitespace-nowrap">{t.name}</span></Html></mesh>)}
        {sats.map((s: any) => <mesh key={'s' + s.id} position={P(s, 1.45)} onClick={(e) => { e.stopPropagation(); onSelect?.({ type: 'sat', id: s.id }) }}>
          <octahedronGeometry args={[0.05]} /><meshStandardMaterial color={fsat.has(s.id) ? '#f87171' : sel('sat', s.id) ? '#ffffff' : s.critical ? '#fbbf24' : '#67e8f9'} emissive="#0e7490" />
          <Html distanceFactor={7} position={[0, 0.08, 0]} style={{ pointerEvents: 'none' }}><span className="text-[10px] text-cyan-100 whitespace-nowrap">{s.name.split(' ')[0]}</span></Html></mesh>)}
        {regs.map((r: any) => { const used = place.some((x: any) => x.region === r.id)
          return <mesh key={'r' + r.id} position={P(r, 1.15)} onClick={(e) => { e.stopPropagation(); onSelect?.({ type: 'region', id: r.id }) }}>
            <icosahedronGeometry args={[used ? 0.065 : 0.045]} /><meshStandardMaterial color={used ? '#a78bfa' : '#6d28d9'} emissive={used ? '#7c3aed' : '#2e1065'} />
            <Html distanceFactor={7} position={[0, 0.09, 0]} style={{ pointerEvents: 'none' }}><span className="text-[10px] text-violet-200 whitespace-nowrap">{r.name}</span></Html></mesh> })}
        {users.map((u: any) => <mesh key={'u' + u.id} position={P(u, 1.01)}><sphereGeometry args={[0.02]} /><meshBasicMaterial color="#fbbf24" /></mesh>)}
        {selPos && <SelectionRing pos={selPos} color={selected?.type === 'station' ? '#34d399' : '#22d3ee'} />}
        <OrbitControls enablePan={false} minDistance={1.6} maxDistance={6} autoRotate={!selected} autoRotateSpeed={0.4} />
      </Canvas>
      <div className="absolute top-3 left-3 flex gap-1.5 bg-ink/80 backdrop-blur p-1 rounded-lg border border-line">
        {([['day', 'Realistic Earth'], ['night', 'Night Lights'], ['disaster', 'Disaster View']] as const).map(([m, label]) => (
          <button key={m} onClick={() => setViewMode(m)} className={`text-xs px-2.5 py-1 rounded ${viewMode === m ? 'bg-cyan-500/20 text-cyan-200 border border-cyan-500/40' : 'text-slate-400 hover:text-white'}`}>
            {label}
          </button>
        ))}
      </div>
      {selected && (
        <button onClick={() => onSelect?.(null)} className="absolute top-3 right-3 btn2 text-xs bg-ink/80 backdrop-blur">
          Reset Earth View
        </button>
      )}
      <div className="absolute bottom-2 left-3 text-xs text-slate-300 flex gap-3 flex-wrap bg-ink/75 backdrop-blur px-2.5 py-1 rounded-md border border-line/60">
        <span>◆ Satellite</span>
        <span className="text-emerald-300">■ Ground station</span>
        <span className="text-violet-300">⬢ Cloud region</span>
        <span className="text-cyan-300">— QAOA active link</span>
        <span className="text-sky-300/70">— Geometric visibility</span>
        <span className="text-red-300">Red = failed</span>
      </div>
    </div>)
}
