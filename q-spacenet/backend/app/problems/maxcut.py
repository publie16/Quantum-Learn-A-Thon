from __future__ import annotations
import time
from itertools import product
from ..core.ising import IsingModel


def maxcut_ising(n, edges):
    """cut(z)=sum w(1-z_u z_v)/2 ; minimise E=-cut = sum (w/2) z_u z_v - sum w/2."""
    J, off = {}, 0.0
    for u, v, w in edges:
        k = (min(u, v), max(u, v))
        J[k] = J.get(k, 0.0) + w / 2
        off -= w / 2
    return IsingModel(n=n, J=J, offset=off)


def cut_value(bits, edges):
    return sum(w for u, v, w in edges if bits[u] != bits[v])


def exact_maxcut(n, edges):
    t0 = time.perf_counter()
    best, bb = -1.0, None
    for bits in product((0, 1), repeat=n):
        c = cut_value(bits, edges)
        if c > best + 1e-12:
            best, bb = c, list(bits)
    return {"bits": bb, "cut": best, "energy": -best, "runtime_s": time.perf_counter() - t0,
            "method": "Exhaustive search (all 2^n partitions)"}
