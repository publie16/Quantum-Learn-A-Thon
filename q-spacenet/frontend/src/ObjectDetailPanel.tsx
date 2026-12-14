import { useState } from 'react'
import { fmt } from './api'

const SAT_META: Record<number, { realName: string; norad: string; type: string; mission: string; year: number; alt: string; speed: string; imagery: string; photo: string; credit: string }> = {
  0: {
    realName: 'NOAA-20 (JPSS-1)',
    norad: '43013',
    type: 'Polar-Orbiting Weather & Earth Obs',
    mission: 'Global multispectral weather, atmospheric & polar monitoring',
    year: 2017,
    alt: '824 km (LEO Sun-Sync)',
    speed: '7.4 km/s',
    imagery: 'Multispectral, Ice & Coastal',
    photo: '/media/noaa20.jpg',
    credit: 'NASA / NOAA · JPSS-1 (NOAA-20)',
  },
  1: {
    realName: 'Terra (EOS AM-1)',
    norad: '25994',
    type: 'Climate & Earth Observation',
    mission: 'Thermal infrared, radiation budget & precipitation tracking',
    year: 1999,
    alt: '705 km (LEO Sun-Sync)',
    speed: '7.5 km/s',
    imagery: 'Rainfall, Thermal, Cyclone',
    photo: '/media/terra.jpg',
    credit: 'NASA · Terra Spacecraft',
  },
  2: {
    realName: 'Aqua (EOS PM-1)',
    norad: '27424',
    type: 'Oceanography & Water Cycle',
    mission: 'Sea-surface temperature, ocean altimetry & water cycle telemetry',
    year: 2002,
    alt: '705 km (LEO Sun-Sync)',
    speed: '7.5 km/s',
    imagery: 'Ocean Current, Sea Level',
    photo: '/media/aqua.jpg',
    credit: 'NASA · Aqua Spacecraft',
  },
  3: {
    realName: 'Sentinel-1A / Disaster SAR',
    norad: '39634',
    type: 'Emergency C-Band SAR',
    mission: 'All-weather flood & wildfire radar imaging',
    year: 2014,
    alt: '693 km (LEO Sun-Sync)',
    speed: '7.5 km/s',
    imagery: 'Flood SAR, Forest Fire',
    photo: '/media/sentinel1.jpg',
    credit: 'NASA / ESA · Sentinel-1',
  },
  4: {
    realName: 'Landsat 9',
    norad: '49260',
    type: 'Land & Agriculture',
    mission: 'Vegetation index, land cover & soil moisture mapping',
    year: 2021,
    alt: '705 km (LEO Sun-Sync)',
    speed: '7.5 km/s',
    imagery: 'Agriculture, Soil, Drought',
    photo: '/media/landsat9.jpg',
    credit: 'NASA / USGS · Landsat 9',
  },
}

const STATION_META: Record<number, { country: string; type: string; weather: string; photo?: string; credit?: string }> = {
  0: {
    country: 'Norway (Arctic)',
    type: 'Polar Tracking & Ka-Band Gateway',
    weather: 'Light Snow / Clear',
    photo: '/media/svalbard.jpg',
    credit: 'NASA GSFC · Svalbard Satellite Station',
  },
  1: {
    country: 'Australia (NT)',
    type: 'Deep-Space & MEO Relay Station',
    weather: 'Clear / Dry',
    photo: 'https://upload.wikimedia.org/wikipedia/commons/thumb/3/3b/Alice_Springs_Earth_Station.jpg/640px-Alice_Springs_Earth_Station.jpg',
    credit: 'Wikimedia Commons · Alice Springs Earth Station',
  },
  2: {
    country: 'Chile (Andes)',
    type: 'Southern Hemisphere Telemetry Hub',
    weather: 'Partly Cloudy',
    photo: 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/a2/Santiago_Tracking_Station.jpg/640px-Santiago_Tracking_Station.jpg',
    credit: 'Wikimedia Commons · Santiago Tracking Station',
  },
}

function PhotoCard({ src, alt, credit, fallbackLabel }: { src?: string; alt: string; credit?: string; fallbackLabel: string }) {
  const [failed, setFailed] = useState(false)
  if (!src || failed) {
    return (
      <div className="rounded-lg bg-ink/80 border border-line p-4 text-center text-xs text-slate-400">
        {fallbackLabel}
      </div>
    )
  }
  return (
    <div className="space-y-1">
      <img
        src={src}
        alt={alt}
        loading="lazy"
        onError={() => setFailed(true)}
        className="w-full h-36 object-cover rounded-lg border border-line"
      />
      {credit && <div className="text-[11px] text-slate-400">{credit}</div>}
    </div>
  )
}

function SatIllustration({ failed }: { failed: boolean }) {
  return (
    <div className="relative rounded-lg bg-ink/80 border border-line p-3 flex items-center justify-center">
      <svg viewBox="0 0 180 70" className="w-40 h-16">
        <rect x="10" y="22" width="46" height="26" rx="2" fill="#0ea5e9" fillOpacity="0.35" stroke="#38bdf8" strokeWidth="1.5" />
        <rect x="124" y="22" width="46" height="26" rx="2" fill="#0ea5e9" fillOpacity="0.35" stroke="#38bdf8" strokeWidth="1.5" />
        <line x1="56" y1="35" x2="72" y2="35" stroke="#94a3b8" strokeWidth="2" />
        <line x1="108" y1="35" x2="124" y2="35" stroke="#94a3b8" strokeWidth="2" />
        <rect x="72" y="18" width="36" height="34" rx="4" fill={failed ? '#7f1d1d' : '#1e293b'} stroke={failed ? '#f87171' : '#22d3ee'} strokeWidth="2" />
        <circle cx="90" cy="35" r="7" fill={failed ? '#f87171' : '#22d3ee'} fillOpacity="0.7" />
      </svg>
      <span className="absolute bottom-1 right-2 text-[9px] text-slate-400">Illustrative</span>
    </div>
  )
}

function StationIllustration({ failed }: { failed: boolean }) {
  return (
    <div className="relative rounded-lg bg-ink/80 border border-line p-3 flex items-center justify-center">
      <svg viewBox="0 0 180 70" className="w-40 h-16">
        <line x1="20" y1="60" x2="160" y2="60" stroke="#334155" strokeWidth="2" />
        <rect x="78" y="42" width="24" height="18" fill="#1e293b" stroke={failed ? '#f87171' : '#34d399'} strokeWidth="1.5" />
        <path d="M62 24 Q90 48 118 24" fill="none" stroke={failed ? '#f87171' : '#34d399'} strokeWidth="3" />
        <line x1="90" y1="36" x2="90" y2="14" stroke="#94a3b8" strokeWidth="2" />
        <circle cx="90" cy="14" r="3.5" fill={failed ? '#f87171' : '#22d3ee'} />
      </svg>
      <span className="absolute bottom-1 right-2 text-[9px] text-slate-400">Illustrative</span>
    </div>
  )
}

export default function ObjectDetailPanel({ world, sc, pipe, selected, onSelect }: any) {
  const [query, setQuery] = useState('')
  const fs = new Set(sc?.failed_stations ?? [])
  const fsat = new Set(sc?.failed_sats ?? [])

  const filteredSats = world.satellites.filter((s: any) => s.name.toLowerCase().includes(query.toLowerCase()))
  const filteredSts = world.stations.filter((t: any) => t.name.toLowerCase().includes(query.toLowerCase()))

  if (!selected) {
    return (
      <div className="glass p-4 space-y-3">
        <h3 className="font-medium text-sm">Mission Control Inspector</h3>
        <input
          type="text"
          placeholder="Search satellite or station..."
          value={query}
          onChange={e => setQuery(e.target.value)}
          className="w-full bg-ink border border-line rounded px-2.5 py-1.5 text-xs"
        />
        <div className="space-y-1.5 max-h-56 overflow-y-auto text-xs">
          <div className="text-slate-400 font-medium">Satellites ({filteredSats.length})</div>
          {filteredSats.map((s: any) => (
            <button key={s.id} onClick={() => onSelect({ type: 'sat', id: s.id })} className="w-full text-left px-2 py-1 rounded bg-ink/70 hover:bg-cyan-500/10 flex justify-between">
              <span>{s.name}</span>
              <span className={fsat.has(s.id) ? 'text-red-400' : 'text-cyan-300'}>{fsat.has(s.id) ? 'OFFLINE' : 'ACTIVE'}</span>
            </button>
          ))}
          <div className="text-slate-400 font-medium pt-1">Ground Stations ({filteredSts.length})</div>
          {filteredSts.map((t: any) => (
            <button key={t.id} onClick={() => onSelect({ type: 'station', id: t.id })} className="w-full text-left px-2 py-1 rounded bg-ink/70 hover:bg-emerald-500/10 flex justify-between">
              <span>{t.name}</span>
              <span className={fs.has(t.id) ? 'text-red-400' : 'text-emerald-300'}>{fs.has(t.id) ? 'OFFLINE' : 'ONLINE'}</span>
            </button>
          ))}
        </div>
      </div>
    )
  }

  if (selected.type === 'sat') {
    const s = world.satellites[selected.id]
    const meta = SAT_META[s.id] ?? SAT_META[0]
    const isFailed = fsat.has(s.id)
    const assign = pipe?.assignment?.find((a: any) => a.sat === s.id)
    const place = pipe?.placement?.find((p: any) => p.sat === s.id)
    const st = assign ? world.stations[assign.station] : null
    const latMs = assign ? world.latency_ms[s.id][assign.station] : null
    const bw = st ? (st.bandwidth_gbps ?? 10) * (sc?.bandwidth_scale ?? 1) : 10 * (sc?.bandwidth_scale ?? 1)
    const weatherDeg = Math.round((sc?.weather_degradation ?? 0) * 100)

    return (
      <div className="glass p-5 space-y-4 text-sm">
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="text-base font-semibold text-cyan-200">{meta.realName}</div>
            <div className="text-xs text-slate-400">NORAD {meta.norad} · {meta.type}</div>
          </div>
          <div className="flex items-center gap-1.5">
            <span className={`px-2 py-0.5 rounded text-xs font-medium ${isFailed ? 'bg-red-500/20 text-red-300' : 'bg-emerald-500/20 text-emerald-300'}`}>
              {isFailed ? 'OFFLINE' : 'ACTIVE'}
            </span>
            <button onClick={() => onSelect(null)} className="text-slate-400 hover:text-white px-1.5 py-0.5">✕</button>
          </div>
        </div>

        <PhotoCard
          src={meta.photo}
          alt={meta.realName}
          credit={meta.credit}
          fallbackLabel={`Image unavailable — ${meta.realName}`}
        />

        <div className="space-y-1 text-slate-300">
          <div><b>Mission:</b> {meta.mission}</div>
          <div><b>Orbit:</b> {meta.alt} · {meta.speed} · Launch {meta.year} (sim)</div>
          <div><b>Position:</b> {s.lat}°, {s.lon}°</div>
        </div>

        <div className="border-t border-line pt-2 space-y-1">
          <div className="font-medium text-cyan-300">Communication (Simulated Live)</div>
          <div><b>Connected Station:</b> {st ? st.name : 'Run pipeline to assign'}</div>
          <div><b>Latency:</b> {latMs ? `${fmt(latMs, 1)} ms` : '–'} · <b>Bandwidth:</b> {fmt(bw, 1)} Gbps</div>
          <div><b>Weather Degradation:</b> {weatherDeg}% · <b>Reliability:</b> {Math.max(15, 98 - weatherDeg)}%</div>
        </div>

        <div className="border-t border-line pt-2 space-y-1">
          <div className="font-medium text-violet-300">Data & Assets</div>
          <div><b>Imagery:</b> {meta.imagery}</div>
          <div><b>Payload Size:</b> {s.size} TB · <b>Access:</b> {s.freq}/h</div>
          <div><b>Cloud Cache:</b> {place ? world.regions[place.region].name : 'Not cached yet'}</div>
        </div>
      </div>
    )
  }

  if (selected.type === 'station') {
    const t = world.stations[selected.id]
    const meta = STATION_META[t.id] ?? STATION_META[0]
    const isFailed = fs.has(t.id)
    const connected = pipe?.assignment?.filter((a: any) => a.station === t.id) ?? []
    const bw = (t.bandwidth_gbps ?? 10) * (sc?.bandwidth_scale ?? 1)
    const weatherDeg = Math.round((sc?.weather_degradation ?? 0) * 100)

    return (
      <div className="glass p-4 space-y-3 text-xs">
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="text-sm font-semibold text-emerald-200">{t.name}</div>
            <div className="text-slate-400">GS-{t.id} · {meta.country}</div>
          </div>
          <div className="flex items-center gap-1.5">
            <span className={`px-2 py-0.5 rounded text-[10px] font-medium ${isFailed ? 'bg-red-500/20 text-red-300' : 'bg-emerald-500/20 text-emerald-300'}`}>
              {isFailed ? 'OFFLINE' : 'ONLINE'}
            </span>
            <button onClick={() => onSelect(null)} className="text-slate-400 hover:text-white px-1.5 py-0.5">✕</button>
          </div>
        </div>

        <PhotoCard
          src={meta.photo}
          alt={t.name}
          credit={meta.credit}
          fallbackLabel="Image unavailable — Representative ground station"
        />

        <div className="space-y-1 text-slate-300">
          <div><b>Type:</b> {meta.type}</div>
          <div><b>Coordinates:</b> {t.lat}°, {t.lon}°</div>
          <div><b>Ingress Cloud:</b> {world.regions[t.ingress].name}</div>
        </div>

        <div className="border-t border-line pt-2 space-y-1">
          <div className="font-medium text-emerald-300">Network & Capacity (Simulated)</div>
          <div><b>Load:</b> {connected.length} / {t.cap} satellites</div>
          <div><b>Bandwidth:</b> {fmt(bw, 1)} Gbps · <b>Backhaul:</b> {t.backhaul_ms} ms</div>
          <div><b>Weather:</b> {meta.weather} ({weatherDeg}% loss)</div>
          <div><b>Connected:</b> {connected.length ? connected.map((c: any) => world.satellites[c.sat].name.split(' ')[0]).join(', ') : 'None'}</div>
        </div>
      </div>
    )
  }

  const r = world.regions[selected.id]
  const stored = pipe?.placement?.filter((x: any) => x.region === r.id) ?? []
  return (
    <div className="glass p-4 space-y-2 text-xs">
      <div className="flex justify-between items-center">
        <b className="text-sm text-violet-200">{r.name}</b>
        <button onClick={() => onSelect(null)} className="text-slate-400 hover:text-white">✕</button>
      </div>
      <div>Capacity: {r.cap} TB · Cost: ${r.price}/TB</div>
      <div>Cached Assets: {stored.length ? stored.map((x: any) => world.satellites[x.sat].name.split(' ')[0]).join(', ') : 'None'}</div>
    </div>
  )
}
