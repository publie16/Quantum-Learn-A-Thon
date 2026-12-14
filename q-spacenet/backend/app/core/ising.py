"""Ising / QUBO models. Convention: bit b in {0,1} <-> spin z = 1-2b (b=0 -> Z=+1).
Ising: E = offset + sum h_i z_i + sum J_ij z_i z_j.  QUBO: E = c + sum a_i x_i + sum Q_ij x_i x_j."""
from __future__ import annotations
from dataclasses import dataclass, field


@dataclass
class IsingModel:
    n: int
    h: dict = field(default_factory=dict)
    J: dict = field(default_factory=dict)
    offset: float = 0.0

    def energy(self, bits):
        z = [1 - 2 * b for b in bits]
        e = self.offset
        for i, v in self.h.items():
            e += v * z[i]
        for (i, j), v in self.J.items():
            e += v * z[i] * z[j]
        return e


@dataclass
class QUBO:
    n: int
    linear: dict = field(default_factory=dict)
    quadratic: dict = field(default_factory=dict)
    constant: float = 0.0

    def energy(self, bits):
        e = self.constant
        for i, a in self.linear.items():
            e += a * bits[i]
        for (i, j), q in self.quadratic.items():
            e += q * bits[i] * bits[j]
        return e

    def add_linear(self, i, v):
        self.linear[i] = self.linear.get(i, 0.0) + v

    def add_quadratic(self, i, j, v):
        if i == j:  # x^2 = x for binary x
            return self.add_linear(i, v)
        k = (min(i, j), max(i, j))
        self.quadratic[k] = self.quadratic.get(k, 0.0) + v


def qubo_to_ising(q: QUBO) -> IsingModel:
    """x = (1-z)/2  =>  x_i = 1/2 - z_i/2 ;  x_i x_j = 1/4 - z_i/4 - z_j/4 + z_i z_j/4."""
    h, J, off = {}, {}, q.constant
    for i, a in q.linear.items():
        h[i] = h.get(i, 0.0) - a / 2
        off += a / 2
    for (i, j), c in q.quadratic.items():
        J[(i, j)] = J.get((i, j), 0.0) + c / 4
        h[i] = h.get(i, 0.0) - c / 4
        h[j] = h.get(j, 0.0) - c / 4
        off += c / 4
    return IsingModel(n=q.n, h=h, J=J, offset=off)
