"""Private staging API. The local app and its rendering endpoint stay separate."""
import secrets
from pathlib import Path

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.middleware.trustedhost import TrustedHostMiddleware

from matching_service import recommendations, score
from semantic import load_encoder


def create_app():
    token = Path("/run/secrets/matcher_token").read_bytes().strip()
    if len(token) < 32 or not token.isalnum():
        raise RuntimeError("Provide a random alphanumeric worker secret of at least 32 bytes.")
    if load_encoder() is None:
        raise RuntimeError("Install the verified semantic model before starting the worker.")
    service = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)
    service.add_middleware(TrustedHostMiddleware, allowed_hosts=["matcher", "127.0.0.1", "localhost"])

    @service.middleware("http")
    async def restrict(request: Request, call_next):
        if "origin" in request.headers:
            return JSONResponse({"detail": "Server requests only"}, status_code=403)
        credentials = request.headers.getlist("authorization")
        if len(credentials) != 1 or not secrets.compare_digest(
            credentials[0].encode("latin1"), b"Bearer " + token
        ):
            return JSONResponse({"detail": "Authentication required"}, status_code=401)
        if request.method == "POST":
            length = request.headers.get("content-length", "")
            if not length.isascii() or not length.isdecimal() or len(length) > 7 or int(length) > 2_000_000:
                return JSONResponse({"detail": "Request size invalid"}, status_code=413)
        response = await call_next(request)
        response.headers["Cache-Control"] = "no-store"
        return response

    @service.exception_handler(RequestValidationError)
    async def invalid_input(_request, _error):
        return JSONResponse({"detail": "Invalid matching input"}, status_code=422)

    @service.get("/ready")
    def ready():
        return {"ready": True}

    service.post("/score")(score)
    service.post("/retrieve")(recommendations)
    return service
