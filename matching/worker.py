"""Private staging API. The local app and its rendering endpoint stay separate."""
from private_service import private_service
from matching_service import recommendations, score
from semantic import load_encoder


def create_app():
    service = private_service("matcher")
    if load_encoder() is None:
        raise RuntimeError("Install the verified semantic model before starting the worker.")
    service.post("/score")(score)
    service.post("/retrieve")(recommendations)
    return service
