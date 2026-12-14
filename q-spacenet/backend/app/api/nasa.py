"""Real NASA (EONET, GIBS, CMR, FIRMS) and CelesTrak GP/OMM orbital data endpoints."""
from __future__ import annotations
import os
import json
import time
import urllib.request
import urllib.parse
from fastapi import APIRouter, Query

router = APIRouter(prefix="/api/nasa", tags=["nasa-real-data"])


def _fetch_json(url: str, timeout: int = 8):
    req = urllib.request.Request(url, headers={"User-Agent": "Q-SpaceNet/1.0"})
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return json.loads(resp.read().decode("utf-8"))


@router.get("/eonet")
def get_eonet_events(limit: int = Query(default=10, ge=1, le=30)):
    """Retrieve live natural disaster events from NASA EONET v3."""
    url = f"https://eonet.gsfc.nasa.gov/api/v3/events?status=open&limit={limit}"
    try:
        data = _fetch_json(url)
        events = []
        for ev in data.get("events", []):
            geom = ev.get("geometry", [{}])[-1]
            coords = geom.get("coordinates", [None, None])
            events.append({
                "id": ev.get("id"),
                "title": ev.get("title"),
                "category": (ev.get("categories") or [{}])[0].get("title", "Unknown"),
                "date": geom.get("date"),
                "lon": coords[0] if isinstance(coords, list) and len(coords) >= 2 else None,
                "lat": coords[1] if isinstance(coords, list) and len(coords) >= 2 else None,
                "source": "REAL NASA DATA (EONET v3)",
                "link": ev.get("link"),
            })
        return {"source": "REAL NASA DATA", "retrieved_at": time.strftime("%Y-%m-%dT%H:%M:%SZ"), "events": events}
    except Exception as exc:
        return {"source": "REAL NASA DATA (unavailable)", "error": str(exc), "events": []}


@router.get("/cmr")
def search_earthdata_cmr(keyword: str = Query(default="flood", min_length=2), limit: int = Query(default=6, ge=1, le=20)):
    """Search NASA Earthdata CMR collections."""
    q = urllib.parse.quote(keyword)
    url = f"https://cmr.earthdata.nasa.gov/search/collections.json?keyword={q}&page_size={limit}"
    try:
        data = _fetch_json(url)
        entries = []
        for e in data.get("feed", {}).get("entry", []):
            entries.append({
                "id": e.get("id"),
                "title": e.get("title"),
                "short_name": e.get("short_name"),
                "time_start": e.get("time_start"),
                "time_end": e.get("time_end"),
                "data_center": e.get("data_center"),
                "source": "REAL NASA DATA (Earthdata CMR)",
            })
        return {"source": "REAL NASA DATA", "keyword": keyword, "collections": entries}
    except Exception as exc:
        return {"source": "REAL NASA DATA (unavailable)", "error": str(exc), "collections": []}


@router.get("/celestrak")
def get_celestrak_gp(name: str = Query(default="ISS", min_length=2)):
    """Retrieve real GP/OMM orbital elements from CelesTrak."""
    q = urllib.parse.quote(name)
    url = f"https://celestrak.org/NORAD/elements/gp.php?NAME={q}&FORMAT=JSON"
    try:
        data = _fetch_json(url)
        if not isinstance(data, list):
            data = []
        sats = []
        for s in data[:8]:
            sats.append({
                "object_name": s.get("OBJECT_NAME"),
                "norad_cat_id": s.get("NORAD_CAT_ID"),
                "epoch": s.get("EPOCH"),
                "inclination_deg": s.get("INCLINATION"),
                "mean_motion": s.get("MEAN_MOTION"),
                "eccentricity": s.get("ECCENTRICITY"),
                "source": "REAL ORBITAL ELEMENTS (CelesTrak GP/OMM)",
            })
        return {"source": "REAL ORBITAL ELEMENTS", "query": name, "satellites": sats}
    except Exception as exc:
        return {"source": "REAL ORBITAL ELEMENTS (unavailable)", "error": str(exc), "satellites": []}


@router.get("/gibs")
def get_gibs_layers(date: str = Query(default="2026-12-10")):
    """Return NASA GIBS WMTS layer metadata."""
    return {
        "source": "REAL NASA DATA (GIBS)",
        "date": date,
        "layers": [
            {
                "id": "MODIS_Terra_CorrectedReflectance_TrueColor",
                "name": "MODIS Terra True Color",
                "tile_url": f"https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/MODIS_Terra_CorrectedReflectance_TrueColor/default/{date}/GoogleMapsCompatible_Level9/{{z}}/{{y}}/{{x}}.jpg",
            },
            {
                "id": "VIIRS_NOAA20_Thermal_Anomalies_375m_All",
                "name": "VIIRS Thermal Anomalies (Fires)",
                "tile_url": f"https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/VIIRS_NOAA20_Thermal_Anomalies_375m_All/default/{date}/GoogleMapsCompatible_Level9/{{z}}/{{y}}/{{x}}.png",
            },
        ],
    }


@router.get("/firms")
def get_firms_status():
    """Check NASA FIRMS MAP_KEY availability on backend (never exposed to frontend)."""
    key = os.environ.get("FIRMS_MAP_KEY")
    if not key:
        return {"source": "REAL NASA DATA (FIRMS)", "configured": False, "message": "Set FIRMS_MAP_KEY in backend environment to enable live fire hotspot CSV/JSON queries."}
    return {"source": "REAL NASA DATA (FIRMS)", "configured": True}
