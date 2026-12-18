"""Representative checks based on the role summaries, not live employer postings."""
import unittest

from test_engine import STRONG, WEAK, match


class RoleScenarios(unittest.TestCase):
    def test_systems_engineering(self):
        report = match("Engineering role. Require Linux and Python. Monitor Linux services and troubleshoot failures.")
        self.assertIn("Linux", report["missing"])

    def test_operations_associate(self):
        report = match("Order to Cash Operations New Associate. Qualification: Any Graduation. Experience: 0-2 years.")
        self.assertIsNone(report["score"])

    def test_genai_student(self):
        report = match("Python and PyTorch. Train machine learning models. Currently pursuing a Bachelor's degree in Computer Science.")
        self.assertTrue(any("student" in rule for rule in report["eligibility"]))

    def test_data_intern(self):
        report = match("Analyze data with Python and SQL for reporting. Deadline: 25 December 2027\nApply by: 20 December 2026")
        self.assertTrue(any("deadline" in rule for rule in report["eligibility"]))

    def test_software_intern(self):
        report = match("Build React and TypeScript web applications for users. Experience: 0-2 years.")
        self.assertEqual(report["missing"], [])
        self.assertFalse(report["eligibility"])

    def test_title_only(self):
        report = match("Software Development Engineering - Professional I. Chennai. Apply now.")
        self.assertIsNone(report["score"])

    def test_graduate_apprentice(self):
        report = match("Develop services in Python and Java. Graduation year: 2024 / 2025 / 2026.")
        self.assertTrue(any("Graduation" in rule for rule in report["eligibility"]))

    def test_full_stack_overlap(self):
        text = "Build web applications using React.js and TypeScript. Required: PostgreSQL."
        self.assertGreater(match(text, STRONG)["score"], match(text, WEAK)["score"])

    def test_application_intern(self):
        report = match("Develop user interfaces with React and build services in Java.")
        self.assertIn("React", report["matched"])
        self.assertIn("Java", report["missing"])

    def test_banking_engineering(self):
        report = match("Build reliable payment services in Java and SQL. Bachelor's degree in engineering.")
        self.assertEqual(next(row["score"] for row in report["factors"] if row["label"] == "Education"), 100)

    def test_database_developer(self):
        report = match("Database developer. Experience: 3 years of Oracle database development experience.")
        self.assertTrue(any("Oracle" in rule for rule in report["eligibility"]))
