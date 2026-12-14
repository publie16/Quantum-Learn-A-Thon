from fastapi import APIRouter, HTTPException
from ..core.pipeline import run_pipeline
from ..schemas import PipelineRequest, Scenario
from ..simulation.cache_manager import ASSETS_CATALOG, CACHE_MANAGER
from ..simulation.world import STATIONS, base_world

router = APIRouter(prefix="/api", tags=["network"])


@router.get("/world")
def world():
    return base_world()


def _sync_cache_from_pipeline(res: dict):
    sat_to_asset = {a["sat_id"]: a["id"] for a in ASSETS_CATALOG}
    for p in res.get("placement", []):
        aid = sat_to_asset.get(p["sat"])
        if aid:
            CACHE_MANAGER.put_in_cache(aid, p["region"])
    for a in res.get("assignment", []):
        aid = sat_to_asset.get(a["sat"])
        st = next((s for s in STATIONS if s["id"] == a["station"]), None)
        if aid and st:
            CACHE_MANAGER.request_asset(aid, st["lat"], st["lon"])


def _run(req: PipelineRequest, run_cloud=True):
    try:
        res = run_pipeline(req.scenario.model_dump(), req.p, req.shots, req.maxiter, req.seed, run_cloud)
        _sync_cache_from_pipeline(res)
        return res
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Optimization failed: {exc}") from exc


@router.post("/satellite/solve")
def satellite(req: PipelineRequest):
    return _run(req, run_cloud=False)


@router.post("/cloud/solve")
def cloud(req: PipelineRequest):
    """Runs the satellite stage first; its chosen ground stations set each asset's cloud ingress region."""
    return _run(req, run_cloud=True)


@router.post("/disaster/run")
def disaster(req: PipelineRequest):
    before_req = req.model_copy(update={"scenario": Scenario()})
    before, after = _run(before_req), _run(req)
    b = {a["sat"]: a["station"] for a in before.get("assignment", [])}
    sc = req.scenario
    affected = [s for s, st in b.items() if st in sc.failed_stations or s in sc.failed_sats]
    rerouted = [a for a in after.get("assignment", []) if a["sat"] in b and b[a["sat"]] != a["station"]]
    moved = []
    bp = {x["sat"]: x["region"] for x in before.get("placement", [])}
    for x in after.get("placement", []):
        if x["sat"] in bp and bp[x["sat"]] != x["region"]:
            moved.append(x)
    return {"before": before, "after": after, "affected_sats": affected, "rerouted": rerouted, "moved_assets": moved}
