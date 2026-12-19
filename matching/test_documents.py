import base64
import os
import unittest
from pathlib import Path
from subprocess import TimeoutExpired
from unittest.mock import patch

import pymupdf
from documents import Document, body, escape, inspect_pdf, link, render


def sample():
    return Document(personal_info={"full_name": "Riley Chen", "email": "riley@example.org"},
                    professional_summary="Developed C# & C++ tools with 45% lower latency.",
                    project=[{"name": "Maps", "demo": "https://example.org/maps", "description": "Built forms.\nBuilt forms."}],
                    education=[{"institution": "Example College", "degree": "B.Tech"}])


class DocumentTests(unittest.TestCase):
    def test_escape_and_deduplicate(self):
        result = body(sample())
        self.assertIn(r"C\# \& C++", result)
        self.assertIn(r"45\%", result)
        self.assertEqual(result.count("Built forms."), 1)
        self.assertNotIn(r"\input", escape(r"\input{example}"))
        self.assertNotIn("^^", escape("^^"))
        self.assertIn("Education", result)
        self.assertEqual(escape("\u223c45"), r"\textasciitilde{}45")

    def test_profile_and_test_links(self):
        data = sample()
        data.personal_info.update(profession="Engineer", coding_profile="example.org/profile")
        data.project[0]["tests_url"] = "https://example.org/tests"
        text = body(data)
        for term in ("Engineer", "https://example.org/profile", "https://example.org/tests"):
            self.assertIn(term, text)

    def test_destination_checked_even_when_annotation_count_matches(self):
        with pymupdf.open() as doc:
            page = doc.new_page()
            page.insert_text((50, 70), "Source")
            page.insert_link({"kind": pymupdf.LINK_URI, "from": pymupdf.Rect(50, 60, 95, 73),
                              "uri": "https://example.org/other"})
            with self.assertRaisesRegex(ValueError, "changed"):
                inspect_pdf(doc.tobytes(), ["https://example.org/demo"])

    def test_invalid_links(self):
        for url in ["javascript:alert(1)", "file:///local", "https://user@example.org", "bad url"]:
            with self.assertRaises(ValueError):
                link(url, "Site")

    def test_no_empty_or_oversized_export(self):
        with self.assertRaises(ValueError):
            render(Document(personal_info={"full_name": "Sample"}))
        with self.assertRaises(ValueError):
            render(Document(personal_info={"full_name": "Sample"}, professional_summary="x" * 25000))

    def test_page_count_and_collision(self):
        with pymupdf.open() as doc:
            page = doc.new_page()
            page.insert_text((50, 70), "First")
            page.insert_text((50, 70), "Second")
            self.assertIsNone(inspect_pdf(doc.tobytes(), []))
            doc.new_page()
            self.assertIsNone(inspect_pdf(doc.tobytes(), []))

    @patch("documents.shutil.which", return_value="tectonic")
    @patch("documents.subprocess.run", side_effect=TimeoutExpired("tectonic", 15))
    def test_offline_timeout_and_cleanup(self, run, _which):
        with self.assertRaises(TimeoutExpired):
            render(sample())
        args, options = run.call_args
        self.assertIn("--untrusted", args[0])
        self.assertIn("--only-cached", args[0])
        self.assertNotIn("JWT_SECRET", options["env"])
        self.assertFalse(Path(options["cwd"]).exists())

    @unittest.skipUnless(os.environ.get("RC_TEST_TEX") == "1", "Requires a prepared offline TeX cache")
    def test_real_compile_and_overflow(self):
        result = render(sample())
        self.assertTrue(result["preview"].startswith("iVBOR"))
        with pymupdf.open(stream=base64.b64decode(result["pdf"]), filetype="pdf") as doc:
            self.assertEqual(len(doc), 1)
            self.assertIn("Example College", doc[0].get_text())
            self.assertEqual(len(doc[0].get_links()), 2)
        huge = sample()
        huge.professional_summary = "Many words in a long description. " * 420
        with self.assertRaisesRegex(ValueError, "fit safely"):
            render(huge)
