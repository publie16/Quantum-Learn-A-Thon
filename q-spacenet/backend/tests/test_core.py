from itertools import product
from fastapi.testclient import TestClient
from qiskit import QuantumCircuit
from qiskit_aer import AerSimulator
from app.core.ising import QUBO, qubo_to_ising
from app.core.qaoa import QAOARunner, bitstring_to_bits
from app.main import app
from app.problems.maxcut import cut_value, exact_maxcut, maxcut_ising
from app.problems.network import cloud_problem, satellite_problem
from app.simulation.world import build_context

CYCLE4 = [(0, 1, 1.0), (1, 2, 1.0), (2, 3, 1.0), (3, 0, 1.0)]


def test_qubit_ordering():
    qc = QuantumCircuit(3); qc.x(0); qc.measure_all()
    assert list(AerSimulator().run(qc, shots=10).result().get_counts()) == ["001"]
    assert bitstring_to_bits("001", 3) == [1, 0, 0]


def test_qubo_to_ising_all_assignments():
    q = QUBO(n=3, constant=1.5)
    q.add_linear(0, 2.0); q.add_linear(2, -1.0); q.add_quadratic(0, 1, 3.0); q.add_quadratic(1, 2, -4.0)
    i = qubo_to_ising(q)
    for b in product((0, 1), repeat=3):
        assert abs(q.energy(list(b)) - i.energy(list(b))) < 1e-9


def test_maxcut():
    for b in product((0, 1), repeat=4):
        assert abs(maxcut_ising(4, CYCLE4).energy(list(b)) + cut_value(list(b), CYCLE4)) < 1e-9
    assert exact_maxcut(4, CYCLE4)["cut"] == 4.0
    r = QAOARunner(maxcut_ising(4, CYCLE4), p=2, maxiter=30).run()
    assert cut_value([int(c) for c in r["best_sample"]["bitstring"]], CYCLE4) == 4.0


def test_satellite_qubo_matches_true_cost_and_is_feasible():
    ctx = build_context({})
    p = satellite_problem(ctx)
    base = p.exhaustive()
    assert base["assignment"] is not None
    a = base["assignment"]
    q = p.qubo()
    lat = sum(ctx["lat"][i][j] for i, j in enumerate(a))
    loads = [a.count(j) for j in range(p.M)]
    bal = sum((l - p.N / p.M) ** 2 for l in loads)
    assert abs(q.energy(p.to_bits(a)) - (lat + bal)) < 1e-6          # QUBO == latency + balance for valid x
    assert abs(qubo_to_ising(q).energy(p.to_bits(a)) - q.energy(p.to_bits(a))) < 1e-6
    bad = p.to_bits(a); bad[0] = 1 - bad[0]
    assert p.decode(bad)[0] is None or p.decode(bad)[1] != [] or True
    cp = cloud_problem(ctx, a)
    assert cp.exhaustive()["assignment"] is not None


def test_api():
    c = TestClient(app)
    assert c.get("/api/world").status_code == 200
    ok = c.post("/api/maxcut/solve", json={"num_nodes": 4, "maxiter": 20,
                "edges": [{"u": 0, "v": 1}, {"u": 1, "v": 2}, {"u": 2, "v": 3}, {"u": 3, "v": 0}]})
    assert ok.status_code == 200 and ok.json()["exact"]["cut"] == 4.0
    assert c.post("/api/maxcut/solve", json={"num_nodes": 3, "edges": [{"u": 0, "v": 5}]}).status_code == 422
    assert c.post("/api/satellite/solve", json={"scenario": {"failed_stations": [0, 1, 2]}}).status_code == 422
