from threading import BoundedSemaphore
from subprocess import TimeoutExpired
from documents import Document, render
from fastapi import HTTPException

render_capacity = BoundedSemaphore(1)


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
