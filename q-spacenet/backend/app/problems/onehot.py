"""Generic 'assign each item to exactly one option' QUBO, used by satellite assignment and cloud placement.
Variable x[i,j] = 1 if item i uses option j, index i*M + j.
 E(x) = sum_ij u_ij x_ij + sum pair terms + A * sum_i (sum_j x_ij - 1)^2
The one-hot penalty expands (binary x) to A*(-sum x + 2*sum_{j<k} x_j x_k + 1)."""
from __future__ import annotations
import time
from itertools import product
from ..core.ising import QUBO


class OneHotProblem:
    def __init__(self, items, opts, unary, A, pair=None, lin=None, const=0.0, check=None):
        self.items, self.opts, self.unary, self.A = items, opts, unary, A
        self.N, self.M = len(items), len(opts)
        self.pair, self.lin, self.const = pair or {}, lin or {}, const
        self.check = check or (lambda assign: [])
        self._q = None

    def var(self, i, j):
        return i * self.M + j

    def qubo(self):
        if self._q:
            return self._q
        q = QUBO(n=self.N * self.M, constant=self.const)
        for i in range(self.N):
            vs = [self.var(i, j) for j in range(self.M)]
            for j in range(self.M):
                q.add_linear(vs[j], self.unary[i][j] - self.A)
            for a in range(self.M):
                for b in range(a + 1, self.M):
                    q.add_quadratic(vs[a], vs[b], 2 * self.A)
            q.constant += self.A
        for v, c in self.lin.items():
            q.add_linear(v, c)
        for (a, b), c in self.pair.items():
            q.add_quadratic(a, b, c)
        self._q = q
        return q

    def to_bits(self, assign):
        bits = [0] * (self.N * self.M)
        for i, j in enumerate(assign):
            bits[self.var(i, j)] = 1
        return bits

    def decode(self, bits):
        """Returns (assignment or None, violations). Never silently accepts an invalid bitstring."""
        assign, viol = [], []
        for i in range(self.N):
            ch = [j for j in range(self.M) if bits[self.var(i, j)]]
            if len(ch) != 1:
                viol.append(f"{self.items[i]}: {len(ch)} options selected (needs exactly 1)")
            assign.append(ch[0] if len(ch) == 1 else None)
        if viol:
            return None, viol
        return assign, self.check(assign)

    def exhaustive(self):
        """Classical baseline: all M^N one-hot assignments, feasibility-checked, minimum QUBO energy."""
        t0, q = time.perf_counter(), self.qubo()
        best, be = None, float("inf")
        for a in product(range(self.M), repeat=self.N):
            if self.check(list(a)):
                continue
            e = q.energy(self.to_bits(a))
            if e < be - 1e-12:
                best, be = list(a), e
        return {"assignment": best, "cost": be if best else None, "runtime_s": time.perf_counter() - t0,
                "method": f"Exhaustive search over {self.M}^{self.N} feasible assignments"}
