# JobFlow

A browser-based job-search workflow assistant, designed to reduce repetitive candidate review and outreach operations while preserving user control.

[中文 README](README.md) · [Installation](docs/INSTALL.md) · [Product design](docs/PRODUCT.md) · [Architecture](docs/ARCHITECTURE.md)

## What it does

- Boolean keyword filters (AND, OR and parentheses), exclusions and company exclusions.
- Candidate preview with explicit user selection and batch confirmation.
- Local deduplication using available job identifiers, fallback signatures and visible conversation status.
- A user-confirmed batch workflow with progress, interruption handling and diagnostic logs.
- Additional candidates are discovered after the user loads more jobs normally; a fresh confirmation is required.

JobFlow runs as a Tampermonkey userscript on the desktop BOSS Zhipin website. It uses the visible webpage, not a private API, server or language model. It does not bypass verification or platform restrictions.

## Getting started

Install Tampermonkey from its [official website](https://www.tampermonkey.net/). Open the raw contents of [jobflow.user.js](jobflow.user.js), install it in Tampermonkey and enable userscript permissions if required. Sign in to the recruitment website normally and open the JobFlow button. Start with one carefully reviewed candidate. Stop if an unexpected dialog or verification occurs.

## Validation

This is a v0.4.2 early preview. Earlier iterations were tested by the author, including confirmed batches of 5, 6 and 10 conversations. The current version has offline syntax and pure-logic tests (`npm test`), but has not had a full live-site regression. A successful conversation is not evidence of a submitted resume attachment or recruiter review.

See [the disclaimer](DISCLAIMER.md) and [privacy notice](SECURITY.md) before use. Issues and feedback are welcome. Please respect the recruitment platform and recruiters.

Product design and iterative development: @zasybird, with AI-assisted implementation.
