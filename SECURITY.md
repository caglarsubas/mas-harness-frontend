# Security Policy

Report vulnerabilities privately through GitHub's security-advisory interface for this repository.

Do not put vulnerability details, credentials, tokens or tenant data in a public issue or pull request. A report
helps most when it names the affected commit, the steps to reproduce and the impact.

This repository holds source files only: no server and no third-party package. Its one network call is in
`ci/network_canary.py`, which tries to connect in order to prove that the network is denied. A green check of this
repository is no evidence about a running product.
