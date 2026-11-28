# Security Policy

Flagless is a privacy application, so issues that leak private data are treated as security issues.

## In scope

- Any way the **flag**, a player's **secret key**, a **solve record**, or (in ghost mode or credentials) a player's **pseudonym** can be learned from public data
- Claiming a challenge without knowing its flag, claiming twice, or crediting someone else
- Producing a credential without three genuine hard solves, or linking a credential to its prover
- Posting or closing challenges without the organizer key

## Known limitations (not vulnerabilities)

These are documented in the [README](README.md#-threat-model--limitations): flags shared out of band, the organizer knowing all flags, the credential's anonymity set, and loss of local state.

## Reporting

Please **do not open a public issue** for a vulnerability. Report it privately through GitHub's [private vulnerability reporting](https://github.com/CapThunder19/FlagLess/security/advisories/new) for this repository, including:

- a description of the issue and its impact
- steps or a test case to reproduce it
- the commit you tested

You should get an acknowledgement within a few days. Flagless runs on Midnight testnets only and holds no real funds.
