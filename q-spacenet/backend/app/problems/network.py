"""Problem A (satellite -> ground station) and Problem B (data asset -> cloud region) formulations."""
from __future__ import annotations
from ..simulation.world import REGIONS, USERS, SHARE, dist_km
from .onehot import OneHotProblem


def satellite_problem(ctx) -> OneHotProblem:
    sats, sts = ctx["sats"], ctx["stations"]
    N, M = len(sats), len(sts)
    wl = [[ctx["w"][i] * ctx["lat"][i][j] for j in range(M)] for i in range(N)]
    A = 2 * max(max(r) for r in wl) + 10          # one-hot / connectivity penalty weight
    unary = [[wl[i][j] + (0 if ctx["vis"][i][j] else A) for j in range(M)] for i in range(N)]
    Bw, m = 1.0, N / M                             # load balancing: Bw * sum_j (L_j - N/M)^2
    lin, pair = {}, {}
    for j in range(M):
        for i in range(N):
            lin[i * M + j] = Bw * (1 - 2 * m)      # L^2 = sum x + 2 sum_{i<k} x_i x_k
            for k in range(i + 1, N):
                pair[(i * M + j, k * M + j)] = 2 * Bw
    const = Bw * M * m * m

    def check(a):
        v = []
        for i, j in enumerate(a):
            if not ctx["vis"][i][j]:
                v.append(f"{sats[i]['name']} cannot see {sts[j]['name']} (connectivity)")
        for j in range(M):
            load = sum(1 for x in a if x == j)
            if load > sts[j]["cap"]:
                v.append(f"{sts[j]['name']} over capacity ({load}/{sts[j]['cap']})")
        return v

    return OneHotProblem([s["name"] for s in sats], [t["name"] for t in sts], unary, A, pair, lin, const, check)


def cloud_problem(ctx, sat_assign) -> OneHotProblem:
    """Ingress region of each asset comes from the satellite stage (chosen ground station)."""
    sats, sts = ctx["sats"], ctx["stations"]
    N, M = len(sats), len(REGIONS)
    unary = []
    for i, s in enumerate(sats):
        ing = REGIONS[sts[sat_assign[i]]["ingress"]]
        w = ctx["w"][i]
        row = []
        for r in REGIONS:
            xfer = 0.4 * s["size"] * dist_km(ing, r) / 1000                      # transfer cost
            acc = 0.5 * s["freq"] * ctx["demand"] * w * sum(                      # demand-weighted access latency
                SHARE[s["id"]][u["id"]] * dist_km(r, u) / 200 for u in USERS)
            row.append(xfer + acc + r["price"] * s["size"])                       # + storage cost
        unary.append(row)
    A = 2 * max(max(r) for r in unary) + 10
    pair, lin = {}, {}
    for j, r in enumerate(REGIONS):
        for i in range(N):
            if sats[i]["size"] > r["cap"]:
                lin[i * M + j] = A
            for k in range(i + 1, N):
                if sats[i]["size"] + sats[k]["size"] > r["cap"]:   # pairwise capacity penalty
                    pair[(i * M + j, k * M + j)] = A

    def check(a):  # exact capacity check (catches triples the pairwise penalty cannot)
        v = []
        for j, r in enumerate(REGIONS):
            used = sum(sats[i]["size"] for i, x in enumerate(a) if x == j)
            if used > r["cap"]:
                v.append(f"{r['name']} over capacity ({used}/{r['cap']} TB)")
        return v

    return OneHotProblem([s["name"] for s in sats], [r["name"] for r in REGIONS], unary, A, pair, lin, 0.0, check)
