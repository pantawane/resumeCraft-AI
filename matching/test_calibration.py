"""Paraphrased qualification probes. See CALIBRATION.md for employer sources."""
import unittest

from skills import requirements
from test_engine import STRONG, match, parse_job


class Calibration(unittest.TestCase):
    def test_systems_language_examples(self):
        job = parse_job("Use at least one language such as Python, Ruby, Java, Rust. Experience with Linux/Unix.")
        self.assertEqual(job.required, {"Python or Ruby or Java or Rust", "Linux or Unix"})

    def test_university_developer(self):
        job = parse_job("Algorithm design and data structures. Programming languages such as Python, Java or Perl.")
        self.assertEqual(job.required, {"Algorithms", "Data structures", "Python or Java or Perl"})

    def test_ml_independent_tools(self):
        self.assertEqual(requirements("Python, PyTorch, Docker, Kubernetes"),
                         {"Python", "PyTorch", "Docker", "Kubernetes"})

    def test_frontend_disclosure(self):
        job = parse_job("React and Redux or Zustand. Good to have: Jest or Cypress. "
                        "We may use AI tools in our hiring process.")
        self.assertEqual(job.required, {"React", "Redux or Zustand"})
        self.assertEqual(job.preferred, {"Jest or Cypress"})

    def test_data_languages(self):
        job = parse_job("One or more query languages (e.g., SQL, PL/SQL, Scala). "
                        "One or more scripting languages (Python, KornShell).")
        self.assertEqual(job.required, {"SQL or PL/SQL or Scala", "Python or KornShell"})

    def test_documented_months_cannot_hurt(self):
        job = "Develop web apps with React and TypeScript. Minimum 2 years of experience."
        dated = dict(STRONG, experience=[dict(start_date="2026-01", end_date="2026-12")])
        blank = match(job)
        self.assertEqual(blank["factors"][4]["score"], 0)
        self.assertTrue(blank["eligibility"])
        self.assertLess(blank["score"], match(job, dated)["score"])

    def test_section_reset(self):
        job = parse_job("Preferred skills\nAWS\nRequired: React\nTypeScript")
        self.assertEqual(job.required, {"React", "TypeScript"})
        self.assertEqual(job.preferred, {"AWS"})
