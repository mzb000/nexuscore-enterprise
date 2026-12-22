# Security Policy

## Supported Versions

| Version | Supported |
| --- | --- |
| `main` | Yes |

## Security Architecture Highlights

This is a learning project and is **not production ready**: most service endpoints have no authentication yet. What is in place:
- **Container Hardening**: Service images run as a non-root user, and the example Kubernetes manifest drops Linux capabilities.
- **Cryptography & Authentication**: RS256 access tokens, refresh token rotation with reuse detection, and AES-256-GCM encryption of payment tokens.
- **AI Guardrails**: Deterministic prompt-injection blocking and secret redaction in `ml-ai/rag-concierge/src/guardrails.py`.
- **Automated Security Gates**: Every pull request is scanned with Semgrep SAST (`p/security-audit`, `p/owasp-top-ten`) and Trivy filesystem/dependency vulnerability scanning (`CRITICAL`, `HIGH`), with SHA-pinned GitHub Actions.

## Reporting a Vulnerability

If you discover a security vulnerability in this repository, please **do not** disclose it in a public issue. Report it privately through GitHub Security Advisories (`Security` -> `Advisories` -> `Report a vulnerability`) on `mzb000/nexuscore-enterprise`, including steps to reproduce and potential impact.
