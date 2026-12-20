"""Loopback-only service. The authenticated Express API selects the user's documents."""
from threading import BoundedSemaphore
from subprocess import TimeoutExpired
from documents import Document, render
from fastapi import FastAPI, HTTPException, Request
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


render_capacity = BoundedSemaphore(1)


@app.post("/render")
def render_resume(request: Document):
    if not render_capacity.acquire(blocking=False):
        raise HTTPException(429, "Local service is busy")
    try:
        return render(request)
    except ValueError as error:
        raise HTTPException(422, str(error)) from error
    except TimeoutExpired as error:
        raise HTTPException(504, "Document compilation timed out.") from error
    except (RuntimeError, OSError) as error:
        raise HTTPException(503, "Check Tectonic and run the offline cache setup.") from error
    finally:
        render_capacity.release()
