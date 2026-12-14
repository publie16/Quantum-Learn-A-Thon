"""Intelligent Cloud Storage & Caching Manager (classical simulation + analytics).

Clearly separates:
- Original object storage (ingested at ground station -> ingress region)
- Cached replicas in cloud regions
- Asset metadata (ID, data type, region, size, timestamp, priority, freshness, access_freq)
- Cache hit/miss handling, multi-factor eviction, and classical predictive caching.
"""
from __future__ import annotations
import time
from typing import Any
from .world import REGIONS, SATS, USERS, SHARE, dist_km

# Simulated satellite data assets
ASSETS_CATALOG = [
    {
        "id": "AST-001",
        "sat_id": 0,
        "name": "Polar-1 Multispectral",
        "data_type": "Multispectral Imagery",
        "region": "North Atlantic / Europe",
        "size_tb": 2.0,
        "capture_ts": "2026-12-14T06:00:00Z",
        "priority": 2,
        "freshness": 0.92,
        "access_freq": 3.0,
        "simulated": True,
    },
    {
        "id": "AST-002",
        "sat_id": 1,
        "name": "Climate-2 Thermal & Rainfall",
        "data_type": "Climate & Precipitation",
        "region": "South Asia",
        "size_tb": 3.0,
        "capture_ts": "2026-12-14T05:30:00Z",
        "priority": 3,
        "freshness": 0.88,
        "access_freq": 2.0,
        "simulated": True,
    },
    {
        "id": "AST-003",
        "sat_id": 2,
        "name": "Ocean-3 Sea Surface Altimetry",
        "data_type": "Oceanography",
        "region": "South Pacific",
        "size_tb": 2.0,
        "capture_ts": "2026-12-14T04:15:00Z",
        "priority": 1,
        "freshness": 0.78,
        "access_freq": 1.5,
        "simulated": True,
    },
    {
        "id": "AST-004",
        "sat_id": 3,
        "name": "Disaster-4 SAR Flood & Fire",
        "data_type": "SAR Emergency Imagery",
        "region": "West Africa / Global",
        "size_tb": 1.0,
        "capture_ts": "2026-12-14T07:10:00Z",
        "priority": 5,
        "freshness": 0.99,
        "access_freq": 4.0,
        "simulated": True,
    },
    {
        "id": "AST-005",
        "sat_id": 4,
        "name": "Land-5 Vegetation & Soil",
        "data_type": "Land Cover & Agriculture",
        "region": "East Asia",
        "size_tb": 2.0,
        "capture_ts": "2026-12-14T05:00:00Z",
        "priority": 2,
        "freshness": 0.85,
        "access_freq": 2.5,
        "simulated": True,
    },
]


class CacheManager:
    """In-memory intelligent cache simulator with hit/miss, eviction, and predictive pre-positioning."""

    def __init__(self):
        self.reset()

    def reset(self):
        self.regions = {
            r["id"]: {
                "id": r["id"],
                "name": r["name"],
                "capacity_tb": float(r["cap"]),
                "used_tb": 0.0,
                "storage_cost_per_tb": float(r["price"]),
                "transfer_cost_per_tb": 0.4,
                "base_latency_ms": 18.0 + r["id"] * 4.0,
                "cached_assets": [],  # list of asset_ids
            }
            for r in REGIONS
        }
        # Original object storage: every asset starts in its satellite's default ingress region
        self.origin_storage = {a["id"]: (a["sat_id"] % len(REGIONS)) for a in ASSETS_CATALOG}
        self.assets = {a["id"]: dict(a, hits=0, misses=0, predicted_demand=a["access_freq"]) for a in ASSETS_CATALOG}
        self.hits = 0
        self.misses = 0
        self.total_transfer_cost = 0.0
        self.total_latency_ms = 0.0
        self.request_count = 0
        self.evicted_log: list[dict[str, Any]] = []
        # Seed initial cache with high-priority assets
        self.put_in_cache("AST-004", 1)
        self.put_in_cache("AST-002", 2)
        # Seed baseline requests so hit/miss ratios are non-zero on startup
        self.request_asset("AST-004", 50.1, 8.6)
        self.request_asset("AST-002", 35.6, 139.6)
        self.request_asset("AST-004", 37.7, -122.4)
        self.request_asset("AST-001", 28.6, 77.2)

    def _eviction_score(self, asset_id: str) -> float:
        """Lower score = better candidate to evict. Considers freq, freshness, priority, predicted demand, size."""
        a = self.assets[asset_id]
        value = (a["access_freq"] * 0.3 + a["predicted_demand"] * 0.3 + a["freshness"] * 2.0 + a["priority"] * 0.8)
        return value / max(0.5, a["size_tb"])

    def put_in_cache(self, asset_id: str, region_id: int) -> list[str]:
        """Place asset in region cache, evicting lowest-value assets if capacity is exceeded."""
        reg = self.regions[region_id]
        asset = self.assets[asset_id]
        evicted = []
        if asset_id in reg["cached_assets"]:
            return evicted
        if asset["size_tb"] > reg["capacity_tb"]:
            return evicted
        while reg["used_tb"] + asset["size_tb"] > reg["capacity_tb"] and reg["cached_assets"]:
            victim_id = min(reg["cached_assets"], key=self._eviction_score)
            reg["cached_assets"].remove(victim_id)
            reg["used_tb"] -= self.assets[victim_id]["size_tb"]
            evicted.append(victim_id)
            self.evicted_log.append({
                "asset_id": victim_id,
                "asset_name": self.assets[victim_id]["name"],
                "region": reg["name"],
                "reason": "Capacity limit (lowest utility/TB)",
                "timestamp": time.strftime("%H:%M:%S"),
            })
        reg["cached_assets"].append(asset_id)
        reg["used_tb"] += asset["size_tb"]
        return evicted

    def request_asset(self, asset_id: str, user_lat: float, user_lon: float) -> dict[str, Any]:
        """Serve an asset from the closest suitable cache, or fetch from origin storage on miss."""
        asset = self.assets[asset_id]
        self.request_count += 1
        user_pt = {"lat": user_lat, "lon": user_lon}

        # Find closest region
        sorted_regs = sorted(REGIONS, key=lambda r: dist_km(user_pt, r))
        closest_reg = sorted_regs[0]

        # Check if cached in any region (prefer closest)
        cached_reg = next((r for r in sorted_regs if asset_id in self.regions[r["id"]]["cached_assets"]), None)
        if cached_reg is not None:
            self.hits += 1
            asset["hits"] += 1
            asset["access_freq"] += 0.25
            lat_ms = self.regions[cached_reg["id"]]["base_latency_ms"] + dist_km(user_pt, cached_reg) / 200.0
            xfer_cost = 0.05 * asset["size_tb"]
            self.total_latency_ms += lat_ms
            self.total_transfer_cost += xfer_cost
            return {
                "cache_hit": True,
                "served_from": cached_reg["name"],
                "latency_ms": round(lat_ms, 2),
                "transfer_cost": round(xfer_cost, 3),
                "evicted": [],
            }

        # Cache miss: retrieve from original object storage and cache in closest region
        self.misses += 1
        asset["misses"] += 1
        asset["access_freq"] += 0.25
        origin_id = self.origin_storage[asset_id]
        origin_reg = REGIONS[origin_id]
        lat_ms = (
            self.regions[origin_id]["base_latency_ms"]
            + dist_km(origin_reg, closest_reg) / 150.0
            + dist_km(user_pt, closest_reg) / 200.0
            + 25.0  # origin fetch overhead
        )
        xfer_cost = 0.4 * asset["size_tb"] * (1.0 + dist_km(origin_reg, closest_reg) / 5000.0)
        self.total_latency_ms += lat_ms
        self.total_transfer_cost += xfer_cost
        evicted = self.put_in_cache(asset_id, closest_reg["id"])
        return {
            "cache_hit": False,
            "served_from": f"origin ({origin_reg['name']}) -> cached in {closest_reg['name']}",
            "latency_ms": round(lat_ms, 2),
            "transfer_cost": round(xfer_cost, 3),
            "evicted": evicted,
        }

    def predict_and_preposition(self, disaster_type: str | None = None, region_id: int = 2) -> dict[str, Any]:
        """Lightweight classical demand prediction model (distinct from QAOA).

        Predicts higher demand for relevant imagery during weather/disaster events and pre-positions assets.
        """
        multipliers = {
            "flood": {"AST-004": 3.5, "AST-002": 2.8},
            "forest_fire": {"AST-004": 3.2, "AST-005": 2.5},
            "cyclone": {"AST-002": 3.5, "AST-003": 2.6, "AST-004": 3.0},
            "network_failure": {"AST-004": 2.5, "AST-001": 2.0},
        }
        boosts = multipliers.get(disaster_type or "", {})
        prepositioned = []
        for aid, a in self.assets.items():
            mult = boosts.get(aid, 1.0)
            a["predicted_demand"] = round(a["access_freq"] * mult, 2)
            if mult >= 2.5:
                evicted = self.put_in_cache(aid, region_id)
                prepositioned.append({"asset_id": aid, "region": self.regions[region_id]["name"], "evicted": evicted})
        return {"disaster_type": disaster_type, "prepositioned": prepositioned}

    def analytics(self) -> dict[str, Any]:
        total = self.hits + self.misses
        total_cap = sum(r["capacity_tb"] for r in self.regions.values())
        total_used = sum(r["used_tb"] for r in self.regions.values())
        return {
            "hits": self.hits,
            "misses": self.misses,
            "hit_ratio": round(self.hits / total, 3) if total else 0.0,
            "miss_ratio": round(self.misses / total, 3) if total else 0.0,
            "avg_latency_ms": round(self.total_latency_ms / self.request_count, 2) if self.request_count else 0.0,
            "storage_utilization": round(total_used / total_cap, 3) if total_cap else 0.0,
            "total_transfer_cost": round(self.total_transfer_cost, 3),
            "evicted_assets": self.evicted_log[-10:],
            "regions": list(self.regions.values()),
            "assets": list(self.assets.values()),
        }


CACHE_MANAGER = CacheManager()
