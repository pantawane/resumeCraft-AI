"""Explicit aliases, with punctuation-sensitive boundaries for developer tools."""
import re

ALIASES = {
    "Zustand": [], "Cypress": [], "React Testing Library": [], "Unix": [],
    "DDL": [], "MDX": [], "HiveQL": [], "SparkSQL": [], "Scala": [], "Perl": [], "KornShell": ["ksh"], "ETL": [], "Hadoop": [], "Hive": [],
    "JavaScript": ["js", "ecmascript"], "TypeScript": ["ts"], "Java": [],
    "Python": ["python3"], "C++": ["cpp"], "C#": ["c sharp"], ".NET": ["dotnet", "asp.net"],
    "Go": ["golang"], "Rust": [], "Kotlin": [], "Swift": [], "PHP": [], "Ruby": [],
    "React": ["react.js", "reactjs"], "Next.js": ["nextjs"], "Angular": ["angularjs"],
    "Vue": ["vue.js", "vuejs"], "HTML": ["html5"], "CSS": ["css3"], "Tailwind": ["tailwind css"],
    "Redux": ["redux toolkit"], "Node.js": ["nodejs", "node js"], "Express": ["express.js", "expressjs"],
    "Spring Boot": ["springboot"], "FastAPI": ["fast api"], "Django": [], "Flask": [],
    "REST": ["restful", "rest apis", "rest api"], "GraphQL": [], "Microservices": ["micro-services"],
    "SQL": [], "PostgreSQL": ["postgres"], "MySQL": [], "Oracle": ["oracle database"],
    "MongoDB": ["mongo"], "Redis": [], "NoSQL": [], "PL/SQL": ["plsql"], "Kafka": [],
    "Docker": [], "Kubernetes": ["k8s"], "Linux": [], "Terraform": [],
    "AWS": ["amazon web services"], "Azure": ["microsoft azure"], "GCP": ["google cloud", "google cloud platform"],
    "Git": [], "GitHub Actions": [], "CI/CD": ["ci cd", "ci-cd", "continuous integration"],
    "Machine learning": ["ml"], "AI": ["artificial intelligence"], "Generative AI": ["genai", "gen ai"],
    "LLM": ["llms", "large language model", "large language models"], "RAG": ["retrieval augmented generation", "retrieval-augmented generation"],
    "NLP": ["natural language processing"], "Deep learning": [], "PyTorch": [], "TensorFlow": [],
    "scikit-learn": ["sklearn"], "Pandas": [], "NumPy": [], "LangChain": [], "Hugging Face": ["huggingface"],
    "Spark": ["pyspark", "apache spark"], "Power BI": ["powerbi"], "Tableau": [], "Excel": [],
    "Data structures": ["dsa"], "Algorithms": ["algorithm design"], "OOP": ["object oriented programming"],
    "Jest": [], "Selenium": [], "Playwright": [], "Unit testing": ["unit tests"],
}
LOOKUP = {alias.casefold(): label for label, aliases in ALIASES.items() for alias in [label, *aliases]}
PATTERN = re.compile(r"(?<![\w+#])(?:" + "|".join(map(re.escape, sorted(LOOKUP, key=len, reverse=True))) + r")(?![\w+#])", re.I)


def skills(text: str) -> set[str]:
    found = set()
    for hit in PATTERN.finditer(text):
        value = hit.group()
        if value.lower() == "go" and value != "Go" and value != "GO":
            continue
        # Avoid treating the suffix in Node.js or an unfamiliar .js library as JavaScript.
        if value.lower() in ("js", "ts") and hit.start() and text[hit.start()-1] == ".":
            continue
        if re.search(r"\b(?:no|without|not)\s+$", text[:hit.start()], re.I):
            continue
        found.add(LOOKUP[value.casefold()])
    return found


# A list of examples after a choice cue is one requirement, even without a final "or".
CHOICE = re.compile(r"\b(?:one of|at least one|one or more|any of|programming languages such as)\b", re.I)


def requirements(text: str) -> set[str]:
    """Preserve independent lists while grouping explicit alternatives."""
    tags = skills(text)
    groups = []
    previous = None
    for hit in PATTERN.finditer(text):
        label = LOOKUP[hit.group().casefold()]
        if label not in tags:
            continue
        gap = text[previous.end():hit.start()].strip().lower() if previous else ""
        if previous and gap in (",", "or", ", or", "/"):
            groups[-1][1].append(label)
            groups[-1][2].append(gap)
        else:
            prefix = text[previous.end() if previous else 0:hit.start()]
            groups.append((prefix, [label], []))
        previous = hit

    targets = set()
    for prefix, labels, separators in groups:
        choice = CHOICE.search(prefix) or (separators and separators[-1] in ("or", ", or"))
        platforms = labels == ["Linux", "Unix"] and separators == ["/"]
        if choice or platforms:
            targets.add(" or ".join(dict.fromkeys(labels)))
        else:
            targets.update(labels)
    return targets


def supported(targets: set[str], available: set[str]) -> set[str]:
    return {target for target in targets if available.intersection(target.split(" or "))}
