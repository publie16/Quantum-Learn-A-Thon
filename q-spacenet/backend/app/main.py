import os
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from .api import maxcut, network, requests, nasa

app = FastAPI(title="Q-SpaceNet API", version="1.0.0")
_origins = ["http://localhost:5173", "http://127.0.0.1:5173"]
_extra = [o.strip() for o in os.environ.get("CORS_ORIGINS", "").split(",") if o.strip()]
app.add_middleware(CORSMiddleware, allow_origins=_origins + _extra,
                   allow_methods=["*"], allow_headers=["*"])
app.include_router(maxcut.router)
app.include_router(network.router)
app.include_router(requests.router)
app.include_router(nasa.router)


@app.get("/api/health")
def health():
    import qiskit, qiskit_aer
    return {"status": "ok", "qiskit": qiskit.__version__, "qiskit_aer": qiskit_aer.__version__,
            "backend": "AerSimulator (classical simulation)"}
