import unittest

from retrieval import retrieve

JOB = "Required: React and TypeScript. Build accessible interfaces for customers. Preferred: Docker."


class RetrievalTests(unittest.TestCase):
    def test_priorities_and_aliases(self):
        result = retrieve(JOB, ["SQL", "Docker", "React.js with TS"], None)
        self.assertEqual([row["index"] for row in result["rows"]], [2, 1])
        self.assertFalse(result["semantic"])

    def test_no_data(self):
        self.assertEqual(retrieve(JOB, [], None)["rows"], [])
        self.assertIn("error", retrieve("https://example.org", ["React"], None))

    def test_local_cache_is_scoped_and_bounded(self):
        import numpy as np
        calls = []

        def encode(text):
            calls.append(text)
            return np.array([1.0])

        result = retrieve(JOB, ["React"] * 129, encode)
        self.assertTrue(result["limited"])
        self.assertEqual(len(calls), 2)
        retrieve(JOB, ["React"], encode)
        self.assertEqual(len(calls), 4)

    def test_semantic_only_evidence_is_not_a_skill_hit(self):
        import numpy as np
        result = retrieve(JOB, ["Inclusive visual design"], lambda text: np.array([1.0]))
        self.assertEqual(result["rows"][0]["matches"], [])
