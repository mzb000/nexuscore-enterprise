# Security Policy

## Supported Versions

| Version | Supported |
| --- | --- |
| `main` | Yes |

## Security Architecture Highlights

NexusCore Enterprise applies defense-in-depth across services and CI pipelines:
- **Zero-Trust Container & Pod Hardening**: Non-root UID/GID (`1001:1001`) execution, `allowPrivilegeEscalation: false`, and dropped Linux capabilities in Kubernetes manifests.
- **Cryptography & Authentication**: OAuth 2.0 PKCE (`S256`) with constant-time verification, RS256 JWT rotation with reuse detection, and column-level AES-256-GCM encryption.
- **AI Guardrails**: Deterministic prompt-injection blocking and secret redaction in `ml-ai/rag-concierge/src/guardrails.py`.
- **Automated Security Gates**: Every pull request is scanned with Semgrep SAST (`p/security-audit`, `p/owasp-top-ten`) and Trivy filesystem/dependency vulnerability scanning (`CRITICAL`, `HIGH`), with SHA-pinned GitHub Actions.

## Reporting a Vulnerability

If you discover a security vulnerability in this repository, please **do not** disclose it in a public issue. Report it privately through GitHub Security Advisories (`Security` -> `Advisories` -> `Report a vulnerability`) on `mzb000/nexuscore-enterprise`, including steps to reproduce and potential impact.
