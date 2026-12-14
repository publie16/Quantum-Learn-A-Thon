"""Simulated world (snapshot). No external data. Distances are great-circle; latency = slant range / c + backhaul."""
from __future__ import annotations
import math

R_E, ALT, C_KMS, VIS_DEG = 6371.0, 20000.0, 299792.0, 75.0  # MEO-class relay altitude

STATIONS = [  # id, name, lat, lon, capacity, backhaul_ms, ingress cloud region, bandwidth_gbps, weather_loss
    {"id": 0, "name": "Svalbard", "lat": 78.2, "lon": 15.4, "cap": 3, "backhaul_ms": 2.0, "ingress": 1, "bandwidth_gbps": 12.0, "weather_loss": 0.05},
    {"id": 1, "name": "Alice Springs", "lat": -23.7, "lon": 133.9, "cap": 3, "backhaul_ms": 3.5, "ingress": 2, "bandwidth_gbps": 10.0, "weather_loss": 0.02},
    {"id": 2, "name": "Santiago", "lat": -33.4, "lon": -70.6, "cap": 3, "backhaul_ms": 3.0, "ingress": 0, "bandwidth_gbps": 11.0, "weather_loss": 0.04},
]
SATS = [  # snapshot sub-satellite points; size = data volume (TB); freq = access frequency
    {"id": 0, "name": "SAT-A Polar-1", "lat": 30.0, "lon": -60.0, "size": 2, "freq": 3.0, "critical": False},
    {"id": 1, "name": "SAT-B Climate", "lat": 20.0, "lon": 80.0, "size": 3, "freq": 2.0, "critical": False},
    {"id": 2, "name": "SAT-C Ocean", "lat": -35.0, "lon": -150.0, "size": 2, "freq": 1.5, "critical": False},
    {"id": 3, "name": "SAT-D Disaster", "lat": 15.0, "lon": -20.0, "size": 1, "freq": 4.0, "critical": True},
    {"id": 4, "name": "SAT-E Land", "lat": 30.0, "lon": 100.0, "size": 2, "freq": 2.5, "critical": False},
]
REGIONS = [  # cap = storage capacity (TB), price per TB
    {"id": 0, "name": "us-east", "lat": 39.0, "lon": -77.0, "cap": 5, "price": 1.0},
    {"id": 1, "name": "eu-west", "lat": 53.3, "lon": -6.3, "cap": 5, "price": 1.2},
    {"id": 2, "name": "ap-south", "lat": 19.1, "lon": 72.9, "cap": 5, "price": 0.8},
]
USERS = [{"id": 0, "name": "Geneva Research Centre", "lat": 46.2, "lon": 6.1},
         {"id": 1, "name": "Boston Research Centre", "lat": 42.4, "lon": -71.1},
         {"id": 2, "name": "Bengaluru Research Centre", "lat": 13.0, "lon": 77.6}]
SHARE = {0: [0.5, 0.3, 0.2], 1: [0.2, 0.2, 0.6], 2: [0.1, 0.1, 0.8], 3: [0.4, 0.3, 0.3], 4: [0.2, 0.7, 0.1]}


def central_deg(a, b):
    p1, p2 = math.radians(a["lat"]), math.radians(b["lat"])
    dl = math.radians(b["lon"] - a["lon"])
    c = math.sin(p1) * math.sin(p2) + math.cos(p1) * math.cos(p2) * math.cos(dl)
    return math.degrees(math.acos(max(-1.0, min(1.0, c))))


def dist_km(a, b):
    return math.radians(central_deg(a, b)) * R_E


def slant_ms(sat, st):
    th = math.radians(central_deg(sat, st))
    d = math.sqrt(R_E**2 + (R_E + ALT) ** 2 - 2 * R_E * (R_E + ALT) * math.cos(th))
    return d / C_KMS * 1000 + st["backhaul_ms"]


def base_world():
    vis = [[central_deg(s, t) <= VIS_DEG for t in STATIONS] for s in SATS]
    lat = [[round(slant_ms(s, t), 3) for t in STATIONS] for s in SATS]
    return {"stations": STATIONS, "satellites": SATS, "regions": REGIONS, "users": USERS, "share": SHARE,
            "visibility": vis, "latency_ms": lat, "visibility_threshold_deg": VIS_DEG}


def build_context(sc: dict) -> dict:
    """Apply a scenario: failed_stations, failed_sats, demand_multiplier, congested_stations, emergency, bandwidth_scale, weather_degradation, station_capacities."""
    fs, fsat = set(sc.get("failed_stations", [])), set(sc.get("failed_sats", []))
    cong = set(sc.get("congested_stations", []))
    bw_scale = float(sc.get("bandwidth_scale", 1.0))
    weather_deg = float(sc.get("weather_degradation", 0.0))
    custom_caps = sc.get("station_capacities", {}) or {}
    sats = [s for s in SATS if s["id"] not in fsat]
    stations = []
    for t in STATIONS:
        if t["id"] in fs:
            continue
        cap = int(custom_caps.get(str(t["id"]), custom_caps.get(t["id"], t["cap"])))
        if t["id"] in cong:
            cap = max(1, cap - 1)
        bw = max(1.0, t["bandwidth_gbps"] * bw_scale * (0.65 if t["id"] in cong else 1.0))
        w_loss = min(0.85, t["weather_loss"] + weather_deg)
        reliability = round(max(0.15, 1.0 - w_loss - (0.15 if t["id"] in cong else 0.0)), 3)
        stations.append(dict(t, cap=cap, bandwidth_gbps=round(bw, 2), weather_loss=round(w_loss, 3), reliability=reliability))
    emergency = bool(sc.get("emergency", False))
    w = [4.0 if (emergency and s["critical"]) else 1.0 for s in sats]
    # Effective latency includes propagation + backhaul + congestion + weather/bandwidth penalty
    lat = []
    for s in sats:
        row = []
        for t in stations:
            base = slant_ms(s, t) + (8.0 if t["id"] in cong else 0.0)
            weather_pen = t["weather_loss"] * 12.0
            bw_pen = (s["size"] * 8.0) / t["bandwidth_gbps"]  # transfer overhead factor
            row.append(round(base + weather_pen + bw_pen, 3))
        lat.append(row)
    vis = [[central_deg(s, t) <= VIS_DEG for t in stations] for s in sats]
    return {"sats": sats, "stations": stations, "lat": lat, "vis": vis, "w": w, "emergency": emergency,
            "demand": float(sc.get("demand_multiplier", 1.0))}
