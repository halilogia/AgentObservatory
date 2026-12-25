# Security Policy

## Supported Versions

| Version | Supported |
| :--- | :--- |
| Latest release | Yes |
| Older releases | No |

## Reporting a Vulnerability

Please **do not open a public issue** for security vulnerabilities.

Report privately through GitHub Security Advisories:

<https://github.com/halilogia/AgentObservatory/security/advisories/new>

Include the affected version or commit, steps to reproduce, impact, and any suggested fix. You can expect an initial acknowledgment within a few days; please allow time for a fix and coordinated disclosure before publishing details.

## Scope

AgentObservatory is a local agent management, telemetry, and orchestration platform with a TUI, Web HUD, and MCP server. Relevant reports include:

- exposing the local Web HUD, API, or MCP server beyond loopback or bypassing its authentication/origin checks,
- cross-site scripting or event-log injection in the Web HUD,
- path traversal or arbitrary file access through telemetry ingestion, session storage, or MCP tools,
- command injection in agent launch/orchestration paths,
- accidental secret exposure in repository files, logs, or release artifacts.

General bugs and feature requests belong in the public issue tracker.
