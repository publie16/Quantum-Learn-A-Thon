from pydantic import BaseModel, Field, model_validator


class EdgeIn(BaseModel):
    u: int = Field(ge=0)
    v: int = Field(ge=0)
    weight: float = Field(default=1.0, gt=0)


class MaxCutRequest(BaseModel):
    num_nodes: int = Field(ge=2, le=10)
    edges: list[EdgeIn] = Field(min_length=1)
    p: int = Field(default=2, ge=1, le=4)
    shots: int = Field(default=1024, ge=64, le=20000)
    maxiter: int = Field(default=40, ge=5, le=200)
    seed: int = 7

    @model_validator(mode="after")
    def validate_graph(self):
        seen = set()
        for e in self.edges:
            if e.u == e.v:
                raise ValueError(f"Self-loop on node {e.u} is not allowed")
            if e.u >= self.num_nodes or e.v >= self.num_nodes:
                raise ValueError(f"Edge ({e.u},{e.v}) references a node outside 0..{self.num_nodes - 1}")
            k = (min(e.u, e.v), max(e.u, e.v))
            if k in seen:
                raise ValueError(f"Duplicate edge {k}")
            seen.add(k)
        return self


class Scenario(BaseModel):
    failed_stations: list[int] = []
    failed_sats: list[int] = []
    congested_stations: list[int] = []
    demand_multiplier: float = Field(default=1.0, ge=0.1, le=10)
    emergency: bool = False
    bandwidth_scale: float = Field(default=1.0, ge=0.2, le=3.0)
    weather_degradation: float = Field(default=0.0, ge=0.0, le=0.7)
    station_capacities: dict[int, int] = {}
    disaster_type: str | None = None

    @model_validator(mode="after")
    def check_ids(self):
        if any(i not in (0, 1, 2) for i in self.failed_stations + self.congested_stations):
            raise ValueError("Unknown ground station id (valid: 0-2)")
        if any(i not in range(5) for i in self.failed_sats):
            raise ValueError("Unknown satellite id (valid: 0-4)")
        if len(self.failed_stations) >= 3 or len(self.failed_sats) >= 5:
            raise ValueError("At least one station and one satellite must remain active")
        return self


class PipelineRequest(BaseModel):
    scenario: Scenario = Scenario()
    p: int = Field(default=1, ge=1, le=3)
    shots: int = Field(default=1024, ge=64, le=8192)
    maxiter: int = Field(default=30, ge=5, le=120)
    seed: int = 7
    run_cloud: bool = True
