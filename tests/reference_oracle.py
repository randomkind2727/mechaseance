"""
Independent Python/NumPy Reference Oracle for MechaSéance Kinematics.
Independently solves Four-Bar and Slider-Crank using law of cosines / quadratic formula
and compares every pose against the Node.js engine output to < 1e-9.
"""
import json
import math
import subprocess
import sys
import numpy as np

def py_four_bar(a, b, c, d, theta, branch=1):
    O2 = np.array([0.0, 0.0])
    O4 = np.array([d, 0.0])
    A = np.array([a * math.cos(theta), a * math.sin(theta)])
    v = O4 - A
    dist_AO4 = np.linalg.norm(v)
    if dist_AO4 > b + c + 1e-10 or dist_AO4 < abs(b - c) - 1e-10 or dist_AO4 < 1e-10:
        return None
    cos_alpha = np.clip((b*b + dist_AO4*dist_AO4 - c*c) / (2.0 * b * dist_AO4), -1.0, 1.0)
    alpha = math.acos(cos_alpha)
    base_angle = math.atan2(v[1], v[0])
    ang = base_angle + branch * alpha
    B = A + np.array([b * math.cos(ang), b * math.sin(ang)])
    return {"A": A.tolist(), "B": B.tolist()}

def py_slider_crank(r, L, offset, theta, branch=1):
    Ax = r * math.cos(theta)
    Ay = r * math.sin(theta)
    dy = offset - Ay
    disc = L*L - dy*dy
    if disc < -1e-10:
        return None
    dx = math.sqrt(max(0.0, disc))
    Bx = Ax + (dx if branch >= 0 else -dx)
    return {"A": [Ax, Ay], "B": [Bx, offset]}

def main():
    rng = np.random.default_rng(20261130)
    cases_4b = []
    # Include the 2 bundled four-bar fixtures + 100 random feasible cases
    fixtures_4b = [
        {"name": "pumpjack", "a": 1.8, "b": 4.8, "c": 3.4, "d": 5.2, "branch": 1},
        {"name": "wiper_crank_rocker", "a": 1.4, "b": 4.2, "c": 2.8, "d": 4.6, "branch": 1},
    ]
    for f in fixtures_4b:
        for deg in range(0, 360, 15):
            cases_4b.append({**f, "theta": math.radians(deg)})

    while len(cases_4b) < 200:
        a = float(rng.uniform(0.8, 6.0))
        b = float(rng.uniform(1.5, 10.0))
        c = float(rng.uniform(1.5, 10.0))
        d = float(rng.uniform(1.5, 10.0))
        theta = float(rng.uniform(0, 2 * math.pi))
        branch = 1 if rng.random() < 0.5 else -1
        if py_four_bar(a, b, c, d, theta, branch) is not None:
            cases_4b.append({"a": a, "b": b, "c": c, "d": d, "theta": theta, "branch": branch})

    cases_sc = []
    # Bundled piston fixture + random cases
    for deg in range(0, 360, 15):
        cases_sc.append({"r": 1.6, "L": 4.5, "offset": 0.4, "theta": math.radians(deg), "branch": 1})
    while len(cases_sc) < 120:
        r = float(rng.uniform(0.5, 5.0))
        offset = float(rng.uniform(-2.0, 2.0))
        L = float(rng.uniform(r + abs(offset) + 0.1, 12.0))
        theta = float(rng.uniform(0, 2 * math.pi))
        branch = 1 if rng.random() < 0.5 else -1
        if py_slider_crank(r, L, offset, theta, branch) is not None:
            cases_sc.append({"r": r, "L": L, "offset": offset, "theta": theta, "branch": branch})

    js_script = """
    import { solveFourBarPose } from './src/engine/fourBar.mjs';
    import { solveSliderCrankPose } from './src/engine/sliderCrank.mjs';
    let data = '';
    process.stdin.on('data', c => data += c);
    process.stdin.on('end', () => {
      const inp = JSON.parse(data);
      const out4b = inp.cases_4b.map(c => solveFourBarPose(c, c.theta, c.branch));
      const outsc = inp.cases_sc.map(c => solveSliderCrankPose(c, c.theta, c.branch));
      process.stdout.write(JSON.stringify({ out4b, outsc }));
    });
    """
    proc = subprocess.run(
        ["node", "--input-type=module", "-e", js_script],
        input=json.dumps({"cases_4b": cases_4b, "cases_sc": cases_sc}),
        text=True,
        capture_output=True,
        cwd="/working_dir/c_ec29a6a29b6a004b/artifacts/file_generation/ttl=63d/intermediate/mechaseance",
        check=True,
    )
    js_res = json.loads(proc.stdout)

    max_err_4b = 0.0
    for c, jr in zip(cases_4b, js_res["out4b"]):
        pr = py_four_bar(c["a"], c["b"], c["c"], c["d"], c["theta"], c["branch"])
        assert jr["valid"] and pr is not None, f"Validity mismatch on {c}"
        err = max(
            abs(jr["B"]["x"] - pr["B"][0]),
            abs(jr["B"]["y"] - pr["B"][1]),
            abs(jr["A"]["x"] - pr["A"][0]),
            abs(jr["A"]["y"] - pr["A"][1]),
        )
        max_err_4b = max(max_err_4b, err)
        assert err < 1e-9, f"4-bar oracle mismatch {err} on {c}"

    max_err_sc = 0.0
    for c, jr in zip(cases_sc, js_res["outsc"]):
        pr = py_slider_crank(c["r"], c["L"], c["offset"], c["theta"], c["branch"])
        assert jr["valid"] and pr is not None, f"Validity mismatch on {c}"
        err = max(
            abs(jr["B"]["x"] - pr["B"][0]),
            abs(jr["B"]["y"] - pr["B"][1]),
        )
        max_err_sc = max(max_err_sc, err)
        assert err < 1e-9, f"Slider-crank oracle mismatch {err} on {c}"

    print(json.dumps({
        "oracle": "Python/NumPy independent law-of-cosines & quadratic solver",
        "fourBarCasesMatched": len(cases_4b),
        "maxFourBarDiff": max_err_4b,
        "sliderCrankCasesMatched": len(cases_sc),
        "maxSliderCrankDiff": max_err_sc,
        "status": "PASS",
    }, indent=2))

if __name__ == "__main__":
    main()
