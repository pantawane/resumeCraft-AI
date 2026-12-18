# Matching calibration, version 1.1

On 18 December 2026, we checked public job text against the intended treatment of alternatives, independent skills and recruiting boilerplate. We used available qualification excerpts, including duties where available. This measures the behavior of the rules on five examples. There is no employer score, labeled hiring outcome or independent validation set.

For each row, start with the synthetic STRONG record in test_engine.py. Replace skills and evidence with one entry each containing the same terms shown below. Use December 2026 and disable embeddings to isolate parsing. The before column used the initial Day 4 rules. The after column uses the same base weights. The percentages describe coverage of recognized signals only. Even 100 can omit important qualifications such as infrastructure automation and communication.

| Posting | Synthetic terms | Before | After | Review finding |
|---|---|---:|---:|---|
| [Amazon systems](https://www.amazon.jobs/en/jobs/10628226/system-development-engineer-i-transportation-financial-system) | Python Linux algorithms data structures CI/CD | 56.0 | 100 | One language suffices. Linux and Unix form a choice. |
| [Amazon university SDE](https://www.amazon.jobs/en/jobs/10453457/software-dev-engineer-i-amazon-university-talent-acquisition) | Python algorithms data structures | 63.3 | 100 | Treat the programming examples as alternatives and recognize algorithm design. |
| [Apple ML](https://jobs.apple.com/en-in/details/200697664-1052/machine-learning-engineer-sales-engineering?team=SFTWR) | Python PyTorch Machine learning AI Docker Kubernetes deep learning GenAI | 72.0 | 72.0 | Independent framework and retrieval gaps remain visible. |
| [JobTwine frontend](https://jobs.lever.co/jobtwine/e3f4de6b-e370-4358-be2e-e2528bd2fa58) | React JavaScript HTML CSS TypeScript Zustand REST Git | 75.9 | 85.7 | Accept alternative state libraries and omit the hiring disclosure. |
| [Amazon data](https://www.amazon.jobs/en/jobs/10616803/data-engineer-i?ss=paid) | SQL Python Spark ETL | 73.8 | 90.5 | Query and scripting choices are separate. ETL and optional big data tools count. |

Run python -m unittest test_calibration from the matching directory for offline paraphrased checks. Source pages can change. These tests preserve the intended relationships without storing entire postings or applicant files. They do not reproduce the exact numerical table without the original posting excerpts.

Review alternatives manually when a paragraph combines choices and mandatory skills. A recognized keyword in a project does not establish proficiency. Check employment dates and work authorization separately. We retained the existing weights and guidance threshold pending broader evidence.
