"""Single-host staging only. Each worker gets a separate UID and private token."""
import hashlib
import os
import secrets
import signal
import subprocess
import sys
import time
from pathlib import Path

children = []
base = {key: os.environ[key] for key in ("PATH", "PYTHONDONTWRITEBYTECODE", "OPENBLAS_NUM_THREADS",
                                         "TOKENIZERS_PARALLELISM", "PYTHONUNBUFFERED")}
base["HOME"] = "/tmp"


def session_key(value, password, invitation):
    if len(value) < 32 or not value.isprintable() or value.strip() != value or value in (password, invitation):
        raise RuntimeError("Set an independent random RC_STAGE_SESSION_KEY")
    # Normalize the generated secret to the file format expected by the API.
    return hashlib.sha256(value.encode("utf-8")).hexdigest()


def credential(name, group, value=None):
    path = Path("/run/secrets", name)
    path.write_text(secrets.token_hex(32) if value is None else value, encoding="ascii")
    os.chown(path, 10003, group)
    path.chmod(0o440)


def start(uid, args, **env):
    child = subprocess.Popen(args, user=uid, group=uid, extra_groups=[],
                             env={**base, **env}, umask=0o077)
    children.append((uid, child))


def signal_child(uid, child, sig):
    if child.poll() is not None:
        return
    try:
        child.send_signal(sig)
    except PermissionError:
        # Render drops CAP_KILL. Signal only this unreaped child as its own user.
        subprocess.run(
            [sys.executable, "-I", "-S", "-c",
             "import os, sys\ntry: os.kill(int(sys.argv[1]), int(sys.argv[2]))\n"
             "except ProcessLookupError: pass", str(child.pid), str(int(sig))],
            user=uid, group=uid, extra_groups=[], env={}, timeout=2, check=True,
        )


def shutdown():
    for uid, child in children:
        signal_child(uid, child, signal.SIGTERM)
    deadline = time.monotonic() + 8
    for uid, child in children:
        try:
            child.wait(timeout=max(0, deadline - time.monotonic()))
        except subprocess.TimeoutExpired:
            print(f"Staging shutdown: forcing exit for uid {uid}", flush=True)
            signal_child(uid, child, signal.SIGKILL)
            child.wait(timeout=2)
    print(f"Staging shutdown complete: {len(children)} processes reaped", flush=True)


def stop(*_):
    raise SystemExit(0)


def main():
    if any(os.getenv(key) for key in ("MONGODB_URI", "JWT_SECRET", "VERCEL", "VERCEL_ENV")):
        raise RuntimeError("Refusing inherited production configuration")
    origin = os.environ["RENDER_EXTERNAL_URL"]
    atlas = os.environ["RC_STAGE_ATLAS_HOST"]
    password = os.environ.pop("RC_STAGE_PASSWORD")
    invitation = os.environ.pop("RC_STAGE_INVITE")
    key = session_key(os.environ.pop("RC_STAGE_SESSION_KEY", ""), password, invitation)
    os.umask(0o077)
    credential("jwt_key", 10003, key)
    for name, uid, port in [("matcher", 10001, "8014"), ("renderer", 10002, "8015")]:
        credential(name + "_token", uid)
        start(uid, ["python", "-m", "uvicorn", ("worker" if name == "matcher" else name) + ":create_app",
                    "--factory", "--host", "127.0.0.1", "--port", port, "--no-access-log",
                    "--no-proxy-headers"], WORKER_NAME=name, TECTONIC_CACHE_DIR="/opt/tex")
    start(10003, ["node", "--max-old-space-size=128", "/app/dist/server.js"],
          NODE_ENV="staging", PORT=os.getenv("PORT", "10000"), CLIENT_ORIGIN=origin,
          RC_STAGE_RENDER="1", RC_STAGE_ATLAS_HOST=atlas, RC_STAGE_PASSWORD=password,
          RC_STAGE_INVITE=invitation)
    while all(child.poll() is None for _, child in children):
        time.sleep(1)
    raise SystemExit("Staging process stopped")


if __name__ == "__main__":
    signal.signal(signal.SIGTERM, stop)
    try:
        main()
    finally:
        signal.signal(signal.SIGTERM, signal.SIG_IGN)
        shutdown()
