# AccessPilot

[Try the demo](https://bryan-ndum.github.io/AccessPilot/dist/#impact) · [Walk through a transfer](https://bryan-ndum.github.io/AccessPilot/dist/#monitor) · [Setup and integrations](docs/setup.md)

I built AccessPilot to investigate what happens after an employee changes roles. I wanted to see whether the old permissions stayed gone and whether the jobs that depended on that account still ran.

## [Try the Zegs Bank case](https://bryan-ndum.github.io/AccessPilot/bank/)

I built a fictional bank with 100 disabled test identities and 90 groups. In the lab, authentik provides the account status and direct group assignments. AccessPilot compares those assignments with a fictional HR roster and rules for which duties must stay separate. The baseline flags 12 people for review, including six who hold conflicting permissions.

The [browser demo](bank/) uses a seven-person example and the same [comparison function](bank/compare.js) as the lab. Try removing approval, creation or both. Each choice recalculates how many pairs of different people can cover the work and whether Louis keeps the duties his job requires. These are staffing estimates. Actual transaction controls would need to be verified in the banking system.

The demo runs locally in your browser. It has no connection to the private directory or server. The source below covers the original employee transfer lab.

## The case I started with

Maya transfers from Finance to Operations. The ticket is closed. Her old access looks inactive at 10 a.m. But the event history tells a different story.

| Time (UTC) | What the lab recorded |
| --- | --- |
| 09:01 | The directory removed Ledger Approver. |
| 09:20 | Reconciliation ran under the approved service account. |
| 09:22 | The destination confirmed delivery of the batch. |
| 09:52 | A roster sync granted Ledger Approver again. |
| 10:00 | The application reported that the permission was inactive. |

A snapshot at 10 a.m. misses the earlier grant. In the demo, choose **Clean handover** and then **Late regrant**. Ask **Why was access restored?** to see the source and event ID behind the finding.

## How I built it

I use the same JavaScript checks in the browser and on the server. The local classifier routes questions to the relevant records. Explicit rules decide whether a review passes, fails or needs more evidence.

```mermaid
flowchart TD
    A[Directory and ticket records] --> D[Transfer evidence]
    B[Workflow runs and receipts] --> D
    C[Optional IGA snapshots] --> D
    D --> E[Access and delivery checks]
    D --> F[Dependency analysis]
    E --> G[Review history]
    F --> G
    G --> H[Analyst investigation]
```

- [Dependency analysis](dist/impact.mjs) traces historical execution accounts and downstream jobs using declared inputs and outputs.
- [Handover verification](dist/verify.mjs) checks grants, effective access, delegation, runtime identity and delivery receipts.
- [Governance comparison](dist/iga.mjs) compares role membership with application evidence. The lab includes a read-only midPoint connector and a JSON format for other providers.
- [Review history](server/ledger.py) preserves past observations in SQLite. A new grant can reopen a review, and two different reviewer accounts must sign off on a verified observation.

## Run it locally

From the repository root, start the browser demo with Python 3.12.

```sh
cd AccessPilot
python -m http.server 8000 --bind 127.0.0.1 --directory dist
```

Open [localhost](http://127.0.0.1:8000/#impact). The demo uses fictional identities and runs in the browser. Use only synthetic data. The FastAPI service, folder watcher and optional provider connections run separately.

## Reproduce the tests

From the AccessPilot folder, use Node.js 24 and a Python virtual environment.

```sh
python -m pip install -r requirements.txt
node --test tests/*.mjs
python -m unittest discover -s tests -v
```

The 77 tests cover cases including missing receipts, temporary regrants, duplicate sign-offs and recovery from a backup. Connector tests use sample records and mocked responses.

I also wrote an [offline transfer exercise](server/transfer_lab.py) that processes three CSV files and checks the final result. Run it with a fresh folder and ticket ID.

```sh
python -m server.transfer_lab private/exercise LAB-101
```

The review starts incomplete, passes when the receipt arrives and reopens when the late grant appears.

The lab is read-only toward connected identity systems. Its conclusions depend on which records are supplied and the time window they cover.

[Lucide icon license](dist/lucide-license.txt)
