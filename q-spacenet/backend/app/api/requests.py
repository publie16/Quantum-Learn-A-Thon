"""Community Data Request Portal, Cloud Cache Analytics, and Community Impact APIs."""
from __future__ import annotations
import time
from fastapi import APIRouter
from pydantic import BaseModel, Field
from ..simulation.cache_manager import CACHE_MANAGER, ASSETS_CATALOG
from ..simulation.world import REGIONS, STATIONS, SATS

router = APIRouter(prefix="/api", tags=["community-cache"])

GEO_REGIONS = [
    {"id": "south-asia", "name": "South Asia (Assam / Bangladesh)", "lat": 26.1, "lon": 91.7, "accessibility_score": 0.62},
    {"id": "west-africa", "name": "West Africa (Sahel)", "lat": 13.5, "lon": 2.1, "accessibility_score": 0.48},
    {"id": "europe", "name": "Western Europe (Geneva)", "lat": 46.2, "lon": 6.1, "accessibility_score": 0.94},
    {"id": "north-america", "name": "North America (Boston)", "lat": 42.4, "lon": -71.1, "accessibility_score": 0.96},
    {"id": "south-america", "name": "South America (Andes)", "lat": -33.4, "lon": -70.6, "accessibility_score": 0.71},
    {"id": "pacific", "name": "South Pacific Islands", "lat": -18.1, "lon": 178.4, "accessibility_score": 0.55},
]

REQUEST_HISTORY: list[dict] = []


class CommunityRequestIn(BaseModel):
    user_category: str = Field(default="Disaster Management Authority")
    geo_region_id: str = Field(default="south-asia")
    data_type: str = Field(default="SAR Emergency Imagery")
    asset_id: str = Field(default="AST-004")
    priority: str = Field(default="emergency")  # normal | high | emergency
    required_delivery_s: float = Field(default=5.0, ge=0.5, le=120.0)


class PredictIn(BaseModel):
    disaster_type: str | None = "flood"
    region_id: int = Field(default=2, ge=0, le=2)


@router.get("/cache/analytics")
def get_cache_analytics():
    return CACHE_MANAGER.analytics()


@router.post("/cache/predict")
def run_predictive_cache(body: PredictIn):
    res = CACHE_MANAGER.predict_and_preposition(body.disaster_type, body.region_id)
    return {"prediction": res, "analytics": CACHE_MANAGER.analytics()}


@router.post("/cache/reset")
def reset_cache():
    CACHE_MANAGER.reset()
    REQUEST_HISTORY.clear()
    return {"status": "reset", "analytics": CACHE_MANAGER.analytics()}


@router.get("/requests")
def list_requests():
    return {"requests": REQUEST_HISTORY[-30:][::-1], "geo_regions": GEO_REGIONS, "assets": ASSETS_CATALOG}


@router.post("/requests/submit")
def submit_request(req: CommunityRequestIn):
    geo = next((g for g in GEO_REGIONS if g["id"] == req.geo_region_id), GEO_REGIONS[0])
    asset = next((a for a in ASSETS_CATALOG if a["id"] == req.asset_id), ASSETS_CATALOG[0])
    sat = SATS[asset["sat_id"]]
    # Ground station ingress
    station = STATIONS[asset["sat_id"] % len(STATIONS)]

    # Check cache hit/miss & deliver
    cache_res = CACHE_MANAGER.request_asset(asset["id"], geo["lat"], geo["lon"])
    # Simulated end-to-end delivery time (ms -> s)
    total_latency_ms = cache_res["latency_ms"] + (12.0 if req.priority == "emergency" else 28.0)
    sla_met = (total_latency_ms / 1000.0) <= req.required_delivery_s

    record = {
        "id": f"REQ-{len(REQUEST_HISTORY) + 1:03d}",
        "timestamp": time.strftime("%H:%M:%S"),
        "user_category": req.user_category,
        "geo_region": geo["name"],
        "geo_region_id": geo["id"],
        "data_type": req.data_type,
        "asset_id": asset["id"],
        "asset_name": asset["name"],
        "satellite": sat["name"],
        "ground_station": station["name"],
        "priority": req.priority,
        "cache_hit": cache_res["cache_hit"],
        "served_from": cache_res["served_from"],
        "delivery_latency_ms": round(total_latency_ms, 2),
        "transfer_cost": cache_res["transfer_cost"],
        "evicted": cache_res["evicted"],
        "status": "Delivered (SLA Met)" if sla_met else "Delivered (Delayed)",
        "simulated": True,
    }
    REQUEST_HISTORY.append(record)
    return {"request": record, "analytics": CACHE_MANAGER.analytics()}


@router.get("/impact/metrics")
def impact_metrics():
    analytics = CACHE_MANAGER.analytics()
    total_reqs = len(REQUEST_HISTORY)
    emerg_reqs = [r for r in REQUEST_HISTORY if r["priority"] == "emergency"]
    emerg_ok = [r for r in emerg_reqs if "SLA Met" in r["status"]]
    avg_deliv = round(sum(r["delivery_latency_ms"] for r in REQUEST_HISTORY) / total_reqs, 2) if total_reqs else 0.0
    return {
        "simulated_notice": "All metrics below are from the local Q-SpaceNet simulation.",
        "total_requests": total_reqs,
        "emergency_completion_rate": round(len(emerg_ok) / len(emerg_reqs), 3) if emerg_reqs else 1.0,
        "avg_delivery_latency_ms": avg_deliv,
        "cache_hit_ratio": analytics["hit_ratio"],
        "avg_cache_latency_ms": analytics["avg_latency_ms"],
        "total_transfer_cost": analytics["total_transfer_cost"],
        "network_availability": 0.985,
        "geo_accessibility": GEO_REGIONS,
    }
