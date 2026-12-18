"""Install the pinned model explicitly. Scoring never downloads anything."""
from hashlib import sha256
from pathlib import Path
from urllib.request import urlopen

REVISION = "1110a243fdf4706b3f48f1d95db1a4f5529b4d41"
REPO = "sentence-transformers/all-MiniLM-L6-v2"
ROOT = Path(__file__).resolve().parent / "models"
FILES = {
    "tokenizer.json": "be50c3628f2bf5bb5e3a7f17b1f74611b2561a3a27eeab05e5aa30f411572037",
    "onnx/model_quint8_avx2.onnx": "b941bf19f1f1283680f449fa6a7336bb5600bdcd5f84d10ddc5cd72218a0fd21",
}


def verified(path: Path, digest: str) -> bool:
    return path.is_file() and sha256(path.read_bytes()).hexdigest() == digest


def install():
    for name, digest in FILES.items():
        target = ROOT / name
        if verified(target, digest):
            continue
        target.parent.mkdir(parents=True, exist_ok=True)
        cached = Path.home() / ".cache/huggingface/hub" / ("models--" + REPO.replace("/", "--")) / "snapshots" / REVISION / name
        if verified(cached, digest):
            data = cached.read_bytes()
        else:
            with urlopen(f"https://huggingface.co/{REPO}/resolve/{REVISION}/{name}", timeout=90) as response:
                data = response.read(25_000_000)
        if sha256(data).hexdigest() != digest:
            raise ValueError(f"Checksum mismatch for {name}")
        target.write_bytes(data)
        print("Verified", name)


if __name__ == "__main__":
    install()
