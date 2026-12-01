# Security policy

## Supported versions

The latest release on the `main` branch is supported. Pre-release versions are provided for
testing only.

## Reporting a vulnerability

Please **do not open a public issue** for security problems. Use GitHub's private
vulnerability reporting:

<https://github.com/T-splines/dsh-lite/security/advisories/new>

Include the affected version, a minimal reproduction and the impact you observed. You will
get an acknowledgement as soon as possible; please allow time for a fix and a coordinated
disclosure.

## Scope

This plugin runs inside the DSH web host. It serves a static PWA at `/lite/` and compact
reads/writes under `/api/lite/*`; every route goes through the host's `connection.fetch`
and therefore inherits DSH's Host/Origin fence and browser cookie auth. It adds **no**
network listener, tunnel, relay, or second authentication scheme, and it stores no
credentials or conversation content of its own.

Two design points are security-relevant and intentional:

- **Permission approvals** are held by a Lite page only while that page is actively polling
  the session; there is no "always allow", the default focus is *Reject*, and an idle page
  hands the request back (45 s) or fails closed (5 min cap).
- **Answer cards** mirror the same host event a full-page tab would settle; Lite never
  fabricates or stores answers, and a card it cannot key is forwarded untouched.

The Lite page is a **high-privilege surface** — anyone who can open it can steer the agent
exactly as the full page allows. Treat its URL with the same care as the full DSH page;
the supported network boundary (LAN or a user-managed private network) is described in
`docs/networking.md`.

Vulnerabilities in DSH itself or in a third-party model provider should be reported to that
project, not here.
