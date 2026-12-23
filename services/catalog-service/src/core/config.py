from pydantic_settings import BaseSettings, NoDecode, SettingsConfigDict
from pydantic import Field, field_validator
from functools import lru_cache
from typing import Annotated, List

class Settings(BaseSettings):
    ENVIRONMENT: str = Field(default="development")
    PORT: int = Field(default=8000)
    DEBUG: bool = Field(default=False)
    # NoDecode: read as a comma-separated string (see .env.example), not as JSON
    ALLOWED_ORIGINS: Annotated[List[str], NoDecode] = Field(default=["http://localhost:3000", "http://localhost:5173"])

    # MongoDB Settings
    MONGODB_URI: str = Field(default="mongodb://nexus_user:nexus_secret@localhost:27017/nexus_catalog?authSource=admin")
    MONGODB_DB_NAME: str = Field(default="nexus_catalog")
    MONGODB_MAX_POOL_SIZE: int = Field(default=50)
    MONGODB_MIN_POOL_SIZE: int = Field(default=10)

    # Elasticsearch Settings
    ELASTICSEARCH_URL: str = Field(default="http://localhost:9200")
    ELASTICSEARCH_INDEX: str = Field(default="nexus_products_v1")
    ELASTICSEARCH_USERNAME: str = Field(default="elastic")
    ELASTICSEARCH_PASSWORD: str = Field(default="changeme")
    ELASTICSEARCH_VERIFY_CERTS: bool = Field(default=True)

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        case_sensitive=True,
        extra="ignore"
    )

    @field_validator("ALLOWED_ORIGINS", mode="before")
    @classmethod
    def split_origins(cls, value):
        if isinstance(value, str):
            return [origin.strip() for origin in value.split(",") if origin.strip()]
        return value

@lru_cache
def get_settings() -> Settings:
    return Settings()
