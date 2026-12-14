from __future__ import annotations
from ..problems.network import cloud_problem, satellite_problem
from ..simulation.world import build_context
from .ising import qubo_to_ising
from .qaoa import QAOARunner


def solve_one(prob, p, shots, maxiter, seed, extra=None):
    q = prob.qubo()
    ising = qubo_to_ising(q)
    res = QAOARunner(ising, p=p, shots=shots, maxiter=maxiter, seed=seed).run()
    classical = prob.exhaustive()
    rows, best_valid, best_any, valid_p = [], None, None, 0.0
    for r in res["final_distribution"]:
        assign, viol = prob.decode([int(c) for c in r["bitstring"]])
        row = {**r, "valid": not viol, "violations": viol}
        rows.append(row)
        if not viol:
            valid_p += r["probability"]
            if best_valid is None or r["energy"] < best_valid["energy"]:
                best_valid = {**row, "assignment": assign}
        if best_any is None or r["energy"] < best_any["energy"]:
            best_any = {**row, "assignment": assign}
    chosen = best_valid or best_any
    gap = None
    if best_valid and classical["cost"] is not None:
        gap = 100 * (best_valid["energy"] - classical["cost"]) / abs(classical["cost"])
    res["final_distribution"] = rows[:25]
    res["best_expectation_note"] = "mean QUBO energy over shots (penalties included)"
    return {"labels": {"items": prob.items, "options": prob.opts}, "n_qubits": prob.N * prob.M,
            "penalty_A": prob.A, "valid_found": best_valid is not None, "valid_probability": valid_p,
            "chosen": chosen, "qaoa": res, "classical": classical, "gap_pct": gap,
            "classical_valid": classical["assignment"] is not None, **(extra or {})}


def run_pipeline(scenario, p=1, shots=1024, maxiter=30, seed=7, run_cloud=True):
    ctx = build_context(scenario)
    out = {"scenario": scenario, "satellites": [s["id"] for s in ctx["sats"]],
           "stations": [t["id"] for t in ctx["stations"]]}
    sp = satellite_problem(ctx)
    sat = solve_one(sp, p, shots, maxiter, seed)
    out["satellite"] = sat
    if sat["valid_found"]:
        assign, src = sat["chosen"]["assignment"], "QAOA (valid)"
    elif sat["classical_valid"]:
        assign, src = sat["classical"]["assignment"], "classical fallback (QAOA result violated constraints)"
    else:
        out["cloud"] = None
        out["error"] = "No feasible satellite assignment exists in this scenario."
        return out
    out["assignment"] = [{"sat": ctx["sats"][i]["id"], "station": ctx["stations"][j]["id"]} for i, j in enumerate(assign)]
    if run_cloud:
        cp = cloud_problem(ctx, assign)
        out["cloud"] = solve_one(cp, p, shots, maxiter, seed + 1, {"input_source": src})
        c = out["cloud"]
        pick = c["chosen"]["assignment"] if c["valid_found"] else c["classical"]["assignment"]
        if pick:
            out["placement"] = [{"sat": ctx["sats"][i]["id"], "region": j} for i, j in enumerate(pick)]
    return out
