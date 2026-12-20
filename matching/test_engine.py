import unittest

from engine import analyze, duration, month
from job import parse_job
from skills import skills

JOB = """Full stack engineer
Required: React.js, TypeScript and PostgreSQL.
Responsibilities: Build reliable APIs and deliver accessible web applications.
Preferred: Docker and AWS."""
STRONG = dict(id="a", title="Web", hasName=True, hasContact=True, summary="Developer",
              skills=["TypeScript", "React", "Postgres", "AWS"], education=["B.Tech Computer Science"],
              evidence=["Built React and TypeScript web applications with PostgreSQL and AWS"],
              experience=[])
WEAK = dict(STRONG, id="b", title="Data", skills=["Python"], evidence=["Analyzed datasets in Python"])


def match(description, resume=STRONG):
    return analyze("match", [resume], description, "2026-12", None)["reports"][0]


class Rules(unittest.TestCase):
    def test_aliases_and_boundaries(self):
        self.assertEqual(skills("Node.js ReactJS C++ C# PostgreSQL JavaScript FastAPI"),
                         {"Node.js", "React", "C++", "C#", "PostgreSQL", "JavaScript", "FastAPI"})
        self.assertFalse(skills("go to market; no Java; without SQL; Djangoish"))

    def test_preferred(self):
        job = parse_job(JOB)
        self.assertEqual(job.required, {"React", "TypeScript", "PostgreSQL"})
        self.assertEqual(job.preferred, {"AWS", "Docker"})
        self.assertEqual(len(job.tasks), 1)

    def test_missing_information(self):
        for description in ["", "https://example.org/posting", "Fiserv Software Development Engineering Professional I",
                            "Order to Cash Operations New Associate. Any graduation required."]:
            self.assertIsNone(match(description)["score"])

    def test_alternatives(self):
        desc = "Required: Python or Java and SQL, preferred: Kubernetes. Build backend services for customers."
        report = match(desc, WEAK)
        self.assertEqual(report["matched"], ["Python or Java"])
        self.assertEqual(report["missing"], ["SQL"])
        self.assertEqual(report["preferredMissing"], ["Kubernetes"])

    def test_education_and_experience_in_one_sentence(self):
        job = parse_job("Bachelor degree in Computer Science with 3+ years of experience in Java and SQL")
        self.assertEqual(job.years[0][:2], (3, {"Java", "SQL"}))
        self.assertTrue(job.education)

    def test_degree_alternatives_and_minimums(self):
        for requirement, expected in [
            ("Bachelor’s, Master’s, or PhD program in Computer Science", 100),
            ("Bachelor's, Master's or PhD in Computer Science", 100),
            ("B.Tech / M.Tech degree", 100),
            ("Master's or PhD degree in Computer Science", 0),
            ("Bachelor's and Master's degrees", 0),
            ("Master's degree required, bachelor's degree insufficient", 0),
        ]:
            with self.subTest(requirement=requirement):
                report = match(JOB + "\nRequired: " + requirement)
                education = next(f for f in report["factors"] if f["label"] == "Education")
                self.assertEqual(education["score"], expected)

    def test_degree_is_not_a_responsibility(self):
        duty = "Build and test customer-facing APIs."
        for heading in ["About you:", ""]:
            with self.subTest(heading=heading):
                job = parse_job(f"What you’ll do:\n{duty}\n{heading}\n"
                                "Bachelor’s, Master’s, or PhD program in Computer Science.\n"
                                "Required: Experience with React and Python.")
                self.assertTrue(job.education)
                self.assertNotIn(job.education[0], job.tasks)
                if heading:
                    self.assertEqual(job.tasks, [duty])
                self.assertTrue({"React", "Python"} <= job.required)

    def test_degree_subjects_do_not_create_skills(self):
        report = match("Currently pursuing a Bachelor degree in Computer Science, AI or Software Engineering.")
        self.assertIsNone(report["score"])
        self.assertTrue(report["eligibility"])

    def test_all_weights_and_eligibility(self):
        row = dict(STRONG, experience=[dict(position="Developer", start_date="2022-01", is_current=True)])
        desc = JOB + "\nRequired: Bachelor's degree in computer science.\nMinimum 3 years of experience."
        report = analyze("match", [row], desc, "2026-12", None)["reports"][0]
        self.assertEqual([f["weight"] for f in report["factors"]], [30, 25, 15, 10, 10, 5, 5])
        self.assertEqual(report["eligibility"], [])
        self.assertEqual(report["factors"][4]["score"], 100)

    def test_health(self):
        report = analyze("health", [STRONG], "", "2026-12", None)["reports"][0]
        self.assertEqual(report["score"], 100)
        self.assertEqual(len(report["factors"]), 6)

    def test_renormalized_weights(self):
        report = match(JOB)
        self.assertEqual(report["score"], 92.9)
        self.assertEqual(report["preferredMissing"], ["Docker"])
        self.assertEqual(sum(row["weight"] for row in report["factors"]), 100)
        self.assertIsNone(next(row["score"] for row in report["factors"] if row["label"] == "Education"))

    def test_months_not_double_counted(self):
        overlap = [{"start_date": "2024-01", "end_date": "2024-12", "position": "Oracle developer"},
                   {"start_date": "2024-06", "is_current": True, "description": "Oracle database development"}]
        self.assertEqual(duration(overlap, {"Oracle"}, month("2026-12")), 36)
        self.assertEqual(duration(overlap, {"Python"}, month("2026-12")), 0)
        self.assertEqual(duration([{"start_date": "2024", "is_current": True}], set(), month("2026-12")), 0)

    def test_eligibility_independent(self):
        description = JOB + "\nMinimum 3 years of Oracle database development experience."
        report = match(description)
        self.assertTrue(any("Oracle" in item for item in report["eligibility"]))
        student = match(JOB + "\nMust be currently pursuing a Bachelor's degree.")
        self.assertEqual(student["recommendation"], "Verify eligibility first")
        self.assertGreater(student["score"], 75)

    def test_conflicting_dates(self):
        self.assertTrue(match(JOB + "\nDeadline: Dec 25, 2027\nLast date: Dec 22, 2026")["eligibility"])

    def test_ranking_and_delta(self):
        ranked = analyze("rank", [WEAK, STRONG], JOB, "2026-12", None)
        self.assertEqual([r["id"] for r in ranked["reports"]], ["a", "b"])
        before = analyze("compare", [WEAK, STRONG], JOB, "2026-12", None)
        self.assertGreater(before["delta"], 0)
        self.assertEqual(before["reports"][0], match(JOB, WEAK))
        self.assertEqual(before, analyze("compare", [WEAK, STRONG], JOB, "2026-12", None))

    def test_blank_resume(self):
        empty = dict(STRONG, skills=[], summary="", evidence=[])
        self.assertIsNone(match(JOB, empty)["score"])

    def test_semantic_repeatability(self):
        from semantic import load_encoder
        encoder = load_encoder()
        if not encoder:
            self.skipTest("Install the optional model with python model_files.py")
        alone = analyze("match", [STRONG], JOB, "2026-12", encoder)["reports"][0]
        batch = analyze("rank", [WEAK, STRONG], JOB, "2026-12", encoder)
        self.assertEqual(alone, batch["reports"][0])
        self.assertTrue(alone["responsibilities"])
        self.assertGreater(alone["responsibilities"][0]["similarity"],
                           batch["reports"][1]["responsibilities"][0]["similarity"])


if __name__ == "__main__":
    unittest.main()
