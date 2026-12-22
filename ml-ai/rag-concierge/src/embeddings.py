import logging
import re
import zlib
from typing import List

import numpy as np

from src.config import get_settings

logger = logging.getLogger(__name__)


class EmbeddingService:
    def __init__(self):
        self.settings = get_settings()
        self.dim = self.settings.VECTOR_DIMENSION
        self._model = None
        self._model_unavailable = False

    def _get_model(self):
        if self._model is None and not self._model_unavailable:
            try:
                from sentence_transformers import SentenceTransformer
                self._model = SentenceTransformer(self.settings.MODEL_NAME)
            except Exception as exc:
                self._model_unavailable = True
                logger.warning("Embedding model unavailable, using keyword vectors instead: %s", exc)
        return self._model

    def encode(self, texts: List[str]) -> List[List[float]]:
        model = self._get_model()
        if model is not None:
            embeddings = model.encode(texts, normalize_embeddings=True)
            return embeddings.tolist()
        
        return [self._keyword_vector(text) for text in texts]

    def _keyword_vector(self, text: str) -> List[float]:
        """Offline fallback: hashed bag of words, so texts that share words are similar."""
        vec = np.zeros(self.dim, dtype=np.float32)
        for word in re.findall(r"[a-z0-9]+", text.lower()):
            if len(word) > 2:
                vec[zlib.crc32(word.encode()) % self.dim] += 1
        norm = np.linalg.norm(vec)
        return (vec / norm if norm > 0 else vec).tolist()

    def encode_one(self, text: str) -> List[float]:
        return self.encode([text])[0]
