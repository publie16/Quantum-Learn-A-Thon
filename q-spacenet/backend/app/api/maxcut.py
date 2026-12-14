from fastapi import APIRouter, HTTPException
from ..core.qaoa import QAOARunner
from ..problems.maxcut import cut_value, exact_maxcut, maxcut_ising
from ..schemas import MaxCutRequest

router = APIRouter(prefix="/api/maxcut", tags=["maxcut"])


def _part(bits, edges):
    return {"set_a": [i for i, b in enumerate(bits) if b == 0], "set_b": [i for i, b in enumerate(bits) if b == 1],
            "cut_edges": [[u, v] for u, v, _ in edges if bits[u] != bits[v]]}


@router.post("/solve")
def solve(req: MaxCutRequest):
    n, edges = req.num_nodes, [(e.u, e.v, e.weight) for e in req.edges]
    try:
        ising = maxcut_ising(n, edges)
        exact = exact_maxcut(n, edges)
        q = QAOARunner(ising, p=req.p, shots=req.shots, maxiter=req.maxiter, seed=req.seed).run()
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Optimization failed: {exc}") from exc
    best_bits = [int(c) for c in q["best_sample"]["bitstring"]]
    opt = exact["cut"]
    for r in q["final_distribution"]:
        r["cut"] = cut_value([int(c) for c in r["bitstring"]], edges)
        r["is_optimal"] = abs(r["cut"] - opt) < 1e-9
    for h in q["history"]:
        h["expected_cut"] = -h["expectation"]
    qc = cut_value(best_bits, edges)
    q["final_distribution"] = q["final_distribution"][:40]
    return {"problem": {"num_nodes": n, "edges": [e.model_dump() for e in req.edges]},
            "exact": {**exact, "partition": _part(exact["bits"], edges)},
            "qaoa": {**q, "best_bits": best_bits, "best_cut": qc, "partition": _part(best_bits, edges),
                     "expected_cut": -q["best_expectation"],
                     "approximation_ratio": (-q["best_expectation"]) / opt if opt else None,
                     "probability_of_optimal": sum(r["probability"] for r in q["final_distribution"] if r["is_optimal"]),
                     "found_optimum": abs(qc - opt) < 1e-9},
            "notes": ["Executed on the Qiskit Aer simulator (a classical program), not quantum hardware.",
                      "Complementary bitstrings describe the same cut.",
                      "Brute force is exact and fast at this size; no quantum advantage is claimed."]}
