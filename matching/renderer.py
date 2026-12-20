from documents import Document, render
from private_service import private_service
from render_service import render_resume


def create_app():
    service = private_service("renderer")
    # A missing font or package must fail startup, before accepting documents.
    render(Document(personal_info={"full_name": "Sample Developer", "website": "example.org"}, skills=["Python"]))
    service.post("/render")(render_resume)
    return service
