"""CPU-only, single-input inference prevents batch composition from changing scores."""
from functools import lru_cache
from threading import Lock

import numpy as np
import onnxruntime as ort
from tokenizers import Tokenizer

from model_files import FILES, ROOT, verified


class Encoder:
    def __init__(self):
        if not all(verified(ROOT / path, digest) for path, digest in FILES.items()):
            raise FileNotFoundError("Run python model_files.py")
        self.tokenizer = Tokenizer.from_file(str(ROOT / "tokenizer.json"))
        # Each inference has one sentence. Never average padding into the embedding.
        self.tokenizer.no_padding()
        self.tokenizer.enable_truncation(max_length=256)
        options = ort.SessionOptions()
        options.intra_op_num_threads = 2
        options.inter_op_num_threads = 1
        self.session = ort.InferenceSession(str(ROOT / "onnx/model_quint8_avx2.onnx"),
                                            options, providers=["CPUExecutionProvider"])
        self.lock = Lock()

    def __call__(self, text: str) -> np.ndarray:
        tokens = self.tokenizer.encode(text)
        inputs = {"input_ids": tokens.ids, "attention_mask": tokens.attention_mask,
                  "token_type_ids": tokens.type_ids}
        feed = {item.name: np.array([inputs[item.name]], dtype=np.int64)
                for item in self.session.get_inputs()}
        with self.lock:
            vector = self.session.run(None, feed)[0][0].mean(axis=0)
        return vector / max(float(np.linalg.norm(vector)), 1e-9)


@lru_cache(maxsize=1)
def load_encoder():
    try:
        return Encoder()
    except FileNotFoundError:
        return None
