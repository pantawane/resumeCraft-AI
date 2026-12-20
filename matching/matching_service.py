"""Shared matching handlers without document compiler dependencies."""
from threading import BoundedSemaphore
from typing import Annotated, Literal

from fastapi import HTTPException
from pydantic import BaseModel, ConfigDict, Field, StringConstraints, model_validator

from retrieval import retrieve
from engine import analyze
from semantic import load_encoder

Text = Annotated[str, StringConstraints(strip_whitespace=True, max_length=6000)]
capacity = BoundedSemaphore(1)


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


def recommendations(request: Retrieval):
    if not capacity.acquire(blocking=False):
        raise HTTPException(429, "Local matcher is busy")
    try:
        return retrieve(request.description, request.claims, load_encoder())
    finally:
        capacity.release()
