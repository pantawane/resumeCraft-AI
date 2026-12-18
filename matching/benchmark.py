"""CPU smoke benchmark using synthetic records and the same scoring code as /score."""
from time import perf_counter
from statistics import median
from engine import analyze
from semantic import load_encoder

JOB = """Required skills: React, TypeScript and PostgreSQL.
Responsibilities:
Build accessible web applications and integrate backend APIs.
Test and deploy web services.
Preferred: Docker and AWS."""
ROWS = [
    dict(id=str(i), title=f"Sample {i:02}", hasName=True, hasContact=True, summary="Developer",
         skills=["React", "Postgres", "TypeScript"], education=["B.Tech"], experience=[],
         evidence=[f"Built React applications for {i + 1} teams using TypeScript",
                   f"Created and deployed {i + 2} APIs using PostgreSQL."])
    for i in range(23)
]


def measure():
    start = perf_counter()
    model = load_encoder()
    if not model:
        raise RuntimeError("Install the model before benchmarking.")
    print(f"Model initialization: {perf_counter() - start:.3f} seconds")
    for size in [1, 23]:
        timings = []
        previous = None
        for _ in range(3):
            start = perf_counter()
            result = analyze("match" if size == 1 else "rank", ROWS[:size], JOB, "2026-12", model)
            timings.append(perf_counter() - start)
            if previous is not None and previous != result:
                raise RuntimeError("Non-repeatable output")
            previous = result
        print(f"{size} resume(s), three runs: median {median(timings):.3f} seconds, identical outputs")


if __name__ == "__main__":
    measure()
