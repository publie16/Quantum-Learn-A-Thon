"""Hybrid QAOA loop. CPU: SciPy COBYLA proposes (gamma, beta). QPU *simulator*: Qiskit circuit run on Aer
for a finite number of shots. CPU: counts -> bitstrings -> objective -> average energy fed back to COBYLA."""
from __future__ import annotations
import math, time
import numpy as np
from qiskit import QuantumCircuit, transpile
from qiskit.circuit import ParameterVector
from qiskit_aer import AerSimulator
from scipy.optimize import minimize
from .ising import IsingModel


def build_qaoa_circuit(ising: IsingModel, gammas, betas, measure=True) -> QuantumCircuit:
    """|+>^n then per layer: cost exp(-i*gamma*H_C) = RZZ(2*gamma*J), RZ(2*gamma*h); mixer RX(2*beta)."""
    n = ising.n
    qc = QuantumCircuit(n)
    qc.h(range(n))
    for g, b in zip(gammas, betas):
        qc.barrier()
        for (i, j), jij in ising.J.items():
            qc.rzz(2 * g * jij, i, j)
        for i, hi in ising.h.items():
            qc.rz(2 * g * hi, i)
        qc.barrier()
        qc.rx(2 * b, range(n))
    if measure:
        qc.measure_all()
    return qc


def bitstring_to_bits(s, n):
    """Qiskit prints qubit 0 as the rightmost character."""
    return [int(s[n - 1 - i]) for i in range(n)]


def bits_to_str(bits):
    return "".join(map(str, bits))  # display: char i = variable i


class QAOARunner:
    def __init__(self, ising, p=1, shots=1024, maxiter=40, seed=7, evaluate=None):
        self.ising, self.p, self.shots, self.maxiter, self.seed = ising, p, shots, maxiter, seed
        self.evaluate = evaluate or ising.energy
        self.backend = AerSimulator()
        self._gammas = ParameterVector("g", p)
        self._betas = ParameterVector("b", p)
        qc = build_qaoa_circuit(self.ising, self._gammas, self._betas)
        self._tqc = transpile(qc, self.backend, optimization_level=0)

    def _execute(self, gammas, betas, shots, seed):
        binds = {self._gammas[k]: float(gammas[k]) for k in range(self.p)}
        binds.update({self._betas[k]: float(betas[k]) for k in range(self.p)})
        bound = self._tqc.assign_parameters(binds, inplace=False)
        return self.backend.run(bound, shots=shots, seed_simulator=seed).result().get_counts()

    def _score(self, counts):
        n, total, exp, rows = self.ising.n, sum(counts.values()), 0.0, []
        for s, c in counts.items():
            bits = bitstring_to_bits(s, n)
            e = self.evaluate(bits)
            exp += c * e
            rows.append({"bitstring": bits_to_str(bits), "count": c, "probability": c / total, "energy": e})
        rows.sort(key=lambda r: (-r["count"], r["bitstring"]))
        return exp / total, rows

    def run(self):
        p = self.p
        rng = np.random.default_rng(self.seed)
        x0 = np.concatenate([rng.uniform(0, math.pi, p), rng.uniform(0, math.pi / 2, p)])
        history, best = [], {"energy": float("inf"), "bitstring": None}
        bp = {"e": float("inf"), "x": x0.copy()}
        t0 = time.perf_counter()

        def objective(x):
            counts = self._execute(x[:p], x[p:], self.shots, self.seed)   # QPU simulator
            exp, rows = self._score(counts)                                # classical processing
            for r in rows:
                if r["energy"] < best["energy"] - 1e-12:
                    best.update(energy=r["energy"], bitstring=r["bitstring"])
            if exp < bp["e"]:
                bp.update(e=exp, x=x.copy())
            history.append({"iteration": len(history) + 1, "gammas": [float(v) for v in x[:p]],
                            "betas": [float(v) for v in x[p:]], "shots": self.shots, "expectation": exp,
                            "best_energy_so_far": best["energy"], "best_bitstring_so_far": best["bitstring"],
                            "top_counts": rows[:8]})
            return exp                                                     # feedback to optimizer

        opt = minimize(objective, x0, method="COBYLA", options={"maxiter": self.maxiter, "rhobeg": 0.5})
        runtime = time.perf_counter() - t0
        xb = bp["x"]
        fs = max(self.shots * 4, 4096)
        fexp, frows = self._score(self._execute(xb[:p], xb[p:], fs, self.seed + 1))
        for r in frows:
            if r["energy"] < best["energy"] - 1e-12:
                best.update(energy=r["energy"], bitstring=r["bitstring"])
        circ = build_qaoa_circuit(self.ising, xb[:p], xb[p:], measure=False)
        return {"p": p, "optimizer": "COBYLA (SciPy)", "optimizer_message": str(opt.message),
                "n_qubits": self.ising.n, "n_evaluations": len(history), "runtime_s": runtime,
                "best_gammas": [float(v) for v in xb[:p]], "best_betas": [float(v) for v in xb[p:]],
                "best_expectation": float(bp["e"]), "final_shots": fs, "final_expectation": fexp,
                "best_sample": dict(best), "final_distribution": frows, "history": history,
                "circuit_text": str(circ.draw(output="text", fold=140)) if self.ising.n <= 8
                else f"(circuit has {self.ising.n} qubits; text drawing omitted)",
                "circuit_depth": circ.depth(),
                "circuit_gate_counts": {k: int(v) for k, v in circ.count_ops().items()}}
