# Q-SpaceNet
Hybrid quantum-classical (QAOA) satellite network + cloud cache optimizer. Quantum circuits run on the Qiskit Aer
**simulator** (a classical program), never on quantum hardware. No quantum advantage is claimed.

## Run (Windows / VS Code, two terminals)
Python 3.11 or 3.12 and Node 20+ required.

Terminal 1 (backend):
    cd backend
    py -3.12 -m venv .venv
    .\.venv\Scripts\Activate.ps1
    pip install -r requirements.txt
    python -m pytest -q
    uvicorn app.main:app --port 8000

Terminal 2 (frontend):
    cd frontend
    npm install
    npm run dev          # open http://localhost:5173

If PowerShell blocks activation: Set-ExecutionPolicy -Scope CurrentUser RemoteSigned

## Try it
1. Max-Cut Playground: edit edges, Run QAOA, compare with the exact optimum.
2. Satellite Optimizer, then Cloud Optimizer (cloud stage uses the satellite stage's chosen ground stations).
3. Quantum Lab: replay the recorded CPU<->QPU loop (gamma/beta, shots, energies).
4. 3D Network Explorer: toggle failures, re-run, click objects.
5. Disaster Simulator: before/after comparison and emergency mode.

## Honest scope notes
- Satellite stage: 5 sats x 3 stations = 15 qubits. Cloud stage: 5 assets x 3 regions = 15 qubits.
- Station/region capacity is exact only after sampling (checked and reported as violations); QUBO uses
  load-balance and pairwise-capacity penalties.
- Classical baselines are exhaustive search (exact at this size). OR-Tools is not used.
- 3D scene shows satellites at the snapshot positions used by the optimizer (no live orbital motion);
  Earth is a graticule sphere, no texture.
- Quantum Lab "replay" animates real recorded backend iterations; it does not stream live.
