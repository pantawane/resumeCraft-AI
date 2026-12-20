"""Exercise a running private worker using synthetic data only."""
import os
import json
import sys
from pathlib import Path
from urllib.error import HTTPError
from urllib.request import Request, urlopen


def check(path, body=None, status=200, auth=True, origin=False, port=8014):
    headers = {"Content-Type": "application/json"}
    if auth:
        headers["Authorization"] = "Bearer " + Path("/run/secrets/" + os.getenv("WORKER_NAME", "matcher") + "_token").read_text().strip()
    if origin:
        headers["Origin"] = "http://localhost"
    payload = None if body is None else json.dumps(body).encode()
    req = Request(f"http://127.0.0.1:{port}/" + path, data=payload, headers=headers)
    try:
        response = urlopen(req, timeout=50 if path == "render" else 8)
    except HTTPError as error:
        response = error
    with response:
        if response.status != status:
            raise RuntimeError(f"{path} returned {response.status}, expected {status}")
        return json.load(response)


def probe():
    check("ready")
    if "--ready" in sys.argv:
        return
    check("ready", auth=False, status=401)
    check("ready", origin=True, status=403)
    if os.getenv("WORKER_NAME") == "renderer":
        check("score", {}, status=404)
        result = check("render", {"personal_info": {"full_name": "Sample Developer"}, "skills": ["Python"]})
        if not result["pdf"].startswith("JVBER") or not result["preview"]:
            raise RuntimeError("Missing PDF or preview")
        print("PASS private offline PDF compilation and preview")
        return
    check("render", {}, status=404)
    check("score", {}, status=422)
    job = "Required: Python and SQL. Responsibilities: Build and test reliable data pipelines."
    resume = dict(id="demo", title="Demo", hasName=True, hasContact=True, summary="Developer",
                  skills=["Python", "SQL"], education=["B.Tech"], experience=[],
                  evidence=["Built and tested data pipelines with Python and SQL."])
    result = check("score", dict(mode="match", resumes=[resume], description=job, asOf="2026-12"))
    hits = check("retrieve", dict(description=job, claims=resume["evidence"]))
    if not hits["semantic"] or not hits["rows"] or result["reports"][0]["score"] is None:
        raise RuntimeError("Missing semantic evidence or match score")
    print("PASS readiness, access controls, isolation, validation, scoring and retrieval")


if __name__ == "__main__":
    probe()
