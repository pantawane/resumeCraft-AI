"""Loopback-only service. The authenticated Express API selects the user's documents."""
from render_service import render_resume
from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse
from starlette.middleware.trustedhost import TrustedHostMiddleware

from matching_service import recommendations, score

app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)
app.add_middleware(TrustedHostMiddleware, allowed_hosts=["127.0.0.1", "localhost"])


@app.middleware("http")
async def local_only(request: Request, call_next):
    if "origin" in request.headers or request.headers.get("x-resumecraft") != "local-v1":
        return JSONResponse({"detail": "Use the local application API."}, status_code=403)
    if request.method == "POST":
        length = request.headers.get("content-length", "")
        if not length.isdigit() or len(length) > 7 or int(length) > 2_000_000:
            return JSONResponse({"detail": "Request too large."}, status_code=413)
    return await call_next(request)


app.post("/score")(score)
app.post("/retrieve")(recommendations)
app.post("/render")(render_resume)
