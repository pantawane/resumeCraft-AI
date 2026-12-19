"""Loopback-only service. The authenticated Express API selects the user's documents."""
from threading import BoundedSemaphore
from subprocess import TimeoutExpired
from documents import Document, render
from typing import Annotated, Literal

from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import JSONResponse
from pydantic import BaseModel, ConfigDict, Field, StringConstraints, model_validator
from starlette.middleware.trustedhost import TrustedHostMiddleware

from retrieval import retrieve
from engine import analyze
from semantic import load_encoder

Text = Annotated[str, StringConstraints(strip_whitespace=True, max_length=6000)]
app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)
app.add_middleware(TrustedHostMiddleware, allowed_hosts=["127.0.0.1", "localhost"])
capacity = BoundedSemaphore(1)


@app.middleware("http")
async def local_only(request: Request, call_next):
    if "origin" in request.headers or request.headers.get("x-resumecraft") != "local-v1":
        return JSONResponse({"detail": "Use the local application API."}, status_code=403)
    if request.method == "POST":
        length = request.headers.get("content-length", "")
        if not length.isdigit() or len(length) > 7 or int(length) > 2_000_000:
            return JSONResponse({"detail": "Request too large."}, status_code=413)
    return await call_next(request)


class Position(BaseModel):
    position: Text = ""
    description: Text = ""
    start_date: Text = ""
    end_date: Text = ""
    is_current: bool = False


class Resume(BaseModel):
    model_config = ConfigDict(extra="forbid")
    id: str = Field(max_length=64)
    title: Text
    hasName: bool
    hasContact: bool
    skills: list[Text] = Field(max_length=200)
    education: list[Text] = Field(max_length=30)
    summary: Text
    experience: list[Position] = Field(max_length=30)
    evidence: list[Text] = Field(max_length=50)


class Analysis(BaseModel):
    model_config = ConfigDict(extra="forbid")
    mode: Literal["health", "match", "rank", "compare"]
    resumes: list[Resume] = Field(min_length=1, max_length=25)
    description: str = Field(max_length=20000)
    asOf: str = Field(pattern=r"^20\d\d-(0[1-9]|1[0-2])$")

    @model_validator(mode="after")
    def validate_mode(self):
        count = len(self.resumes)
        if len({r.id for r in self.resumes}) != count:
            raise ValueError("Duplicate resumes")
        if self.mode in ("health", "match") and count != 1:
            raise ValueError("Choose one resume")
        if self.mode == "compare" and count != 2 or self.mode == "rank" and count < 2:
            raise ValueError("Select distinct resumes")
        return self


@app.post("/score")
def score(request: Analysis):
    if not capacity.acquire(blocking=False):
        raise HTTPException(429, "Local matcher is busy")
    try:
        encoder = None if request.mode == "health" else load_encoder()
        return analyze(request.mode, [r.model_dump() for r in request.resumes],
                       request.description, request.asOf, encoder)
    finally:
        capacity.release()


class Retrieval(BaseModel):
    description: str = Field(min_length=1, max_length=20000)
    claims: list[Text] = Field(max_length=2000)


@app.post("/retrieve")
def recommendations(request: Retrieval):
    if not capacity.acquire(blocking=False):
        raise HTTPException(429, "Local matcher is busy")
    try:
        return retrieve(request.description, request.claims, load_encoder())
    finally:
        capacity.release()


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
