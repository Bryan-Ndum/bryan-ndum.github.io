# AccessPilot AI 0.5.0
An identity-engineering lab for investigating why access returned, tracing human and non-human dependencies, and verifying a proposed fix across different event orders. The hosted edition contains only fictional Northstar Bank records. Treat this as a training system.

## Optional IGA integration in 0.5
Open Change impact and find Identity governance. Use Role still assigned, Access returned and Aligned to compare three fictional cases. Explain comparison shows the independent results. Standalone plans work as before. A mapped plan requires a current observation before overall verification.

### Offline walkthrough
Open examples/iga/plan.json via Open JSON. Select Append snapshot and load conflict.json, then aligned.json from the same folder. Export updated plan preserves both observations for another check. Export report is for review only. Equivalent commands in a fresh terminal with Node 24 and an existing private directory are

    node server/monitor.mjs join examples/iga/plan.json - - - examples/iga/conflict.json > private/conflict.json
    node server/monitor.mjs join private/conflict.json - - - examples/iga/aligned.json > private/aligned.json
    node server/monitor.mjs check private/aligned.json

The three hyphens skip Graph, Jira and AD. Keep the cumulative plan for future updates. Save observations in order to the private ledger or use the folder watcher. The latest mapped membership determines the governance check. Prior observations stay visible. Historical directory grants still fail their original window.

### Read-only midPoint capture
On a private lab machine with Python dependencies and Node installed, map the plan's iga.provider to midPoint, identityId to the user's OID and entitlementId to the role OID. Use an independently validated mapping to the subject and permission. Replace the example dates and all fictional records with your own sandbox evidence. Configure AP_MIDPOINT_BASE as the trusted HTTPS REST root such as https://lab.example/midpoint/ws/rest and AP_MIDPOINT_USER and AP_MIDPOINT_PASSWORD as environment secrets for a read-only account. Never put credentials in the plan or browser. Run during the five minutes following the observation window.

    python -m server.capture private/plan.json - midPoint > private/next.json
    node server/monitor.mjs check private/next.json

The reader makes one authenticated GET for the specified user. It compares roleMembershipRef with assignment target references, retaining only the mapped result. It does not request approval history or change entitlements. Missing membership lists, conflicting direct assignment data and ambiguous relations need review. A role reference with an explicit matching assignment is classified direct. Multi-segment provenance can establish indirect membership. Otherwise a matching reference is reported as present. Never treat filtered or out-of-date role lists as authoritative. Confirm role recomputation and read visibility with the lab administrator. The application and scheduler checks still run independently.

### Other IGA systems
Transform one source observation at a time into the exact snapshot shape in examples/iga/conflict.json. Use your own provider label in both the plan and the snapshot. There are no native commercial vendor API clients in this release. Match ticket, subject, permission, provider, identityId and entitlementId exactly. Use unique snapshot IDs and increasing UTC timestamps with whole seconds. Up to 1,000 observations fit per history subject to the 1 MB plan limit. Allowed values follow.

| Field | Values |
| --- | --- |
| membership | direct, indirect, present, absent, unknown |
| decision | approved-removal, denied-removal, pending, unknown |
| provisioning | removed, failed, pending, unknown |

The latest snapshot must be captured between the end of the window and five minutes later inclusive. Missing or late snapshots are incomplete. A known denial, failed provisioning or retained membership fails the check. Pending work keeps the review open unless a failure already exists. Unknown decision and provisioning values are informational. A membership pass does not establish approval. Never submit an absent value without complete membership visibility. Input claims are not independently authenticated. Use only fictional data on the hosted edition.

Reference [Evolveum user membership example](https://docs.evolveum.com/midpoint/reference/master/interfaces/rest/operations/examples/raw/get-direct-indirect-assignments/).

## Local review service
The browser demo runs a fictional training replay. Open Review history and inspect observations 1, 2 and 3. Ask why access returned. The local question classifier chooses among five evidence views. Its small training vocabulary limits what it understands. Confirm every answer against the timeline. All change checks run locally and require no API key.

### Persistent review service
Use Node 24, Python 3.12 and the private server setup below. The private server stores review evidence in SQLite. Use an isolated lab disk with restricted permissions. Back up any existing database first. Create three individual accounts if you want to submit and independently review a change. The analyst and admin roles can see all recorded evidence. Viewers see only the training replay in Review history.

For a complete offline rehearsal, run this from the extracted project root after installing the Python dependencies. Use a fresh folder and ticket each time.

    python -m server.transfer_lab private/exercise LAB-101

The exercise creates three CSV outputs and verifies the final total of 25. The identities, event times, ticket and directory responses are simulated. A delayed settlement receipt changes the first result from Incomplete to Verified. A late regrant and subsequent removal cause a failure even though the final state is inactive. The original observations stay in the database. Open Review history on the private server to inspect them.

### Monitor multiple tickets
Create an empty private/inbox directory. Use one complete JSON file per ticket. Run this in a separate terminal with the same AP_DB setting and virtual environment.

    python -m server.ledger watch private/inbox

Replace files atomically after a complete write. The watcher checks changed files every five seconds. The history view refreshes every ten seconds and warns after 30 seconds without a scan. This is a process heartbeat. It cannot establish that upstream feeds are current. Review rejected files on stderr. Use once in place of watch for a single run. The optional Node single-file example further below is stateless and separate.

For a demo, copy 1-awaiting.json, then 2-delivered.json, then 3-reopened.json from a separate rehearsal into the same inbox filename, waiting for each scan. Use a fresh AP_DB for replaying a previously completed case. The persistent service will reject rollback. For direct submissions open Change impact, load a matching file and choose Save observation. The folder watcher and automated lab use system identities. They do not establish which human authored an input. Restrict writes to trusted operators. Two separate reviewer usernames are required for full sign-off on a verified observation. The interactive submitter cannot sign their own observation. These controls enforce unique accounts. Human identity and group separation still need external validation.

Keep the same ticket, cutoff, subject, permission and job plan for cumulative evidence. Keep all prior records unchanged. Additional checks can move the end time forward. A signed version remains historical after new evidence arrives. To validate remediation, start a new ticket with followUpOf set to the failed ticket key. Use a later cutoff, the same subject, permission and jobs, and fresh observations. The failed history is retained. Server records must belong to the subject and have timestamps no later than the supplied end. Inputs are capped at 1 MB. The persistent history is single-tenant. It stores full snapshots, so monitor disk usage and define retention before long-running use.

### Backup and recovery
Use a new restricted destination. Stop writers before restoring.

    python -m server.ledger backup private/recovery.db

This creates a SQLite backup without active sessions and runs an integrity check. Point AP_DB at the restored copy, restart both processes and sign in again. Keep encrypted backups and manage access to their contents. No deployment with real identities, internet-facing backend, live provider permissions or enterprise capacity is certified by the offline tests.

## Try the demo
From the extracted folder, run the following with Python 3.12 and open http://127.0.0.1:8000 in your browser. Use a local server because the UI uses JavaScript modules.

    python -m http.server 8000 --bind 127.0.0.1 --directory dist

1. Open IAM-1042 in Priority investigations. Select Event history and select the 09:01 removal. Compare the grant graph with 09:08, then inspect the restored Ledger Approver path.
2. Ask “Who else is affected?” or “Compare peers”. The local classifier directs the question to one of six evidence checks. Look at the case references and related identities.
3. Select Simulate fixes and save the baseline. Enable only rejection of older updates. Reconciliation now fails in every ordering because it was depending on Maya’s access.
4. Select Find smallest fix. Save the plan, open Regression tests, run the suite and inspect the review log. Expect one failed baseline and one passing plan. Export results from the simulator for the event traces.
5. Try a transfer without a pending task or personal dependency. The smallest fix is calculated for the selected person. The simulator also checks the other 11 transfers.

The snapshot clock is Dec 18, 2026 at 12:00 UTC. Review actions use the current clock. Static edition notes, decisions and regression plans stay in this browser origin. Clearing local site data removes them. Exports are evidence reports, not restorable backups. Never enter sensitive information in this edition.

## Private server
Use a separate isolated machine or a personal test VM. Start in the extracted directory. Create a Python 3.12 virtual environment with python -m venv .venv. Activate it using .venv/Scripts/Activate.ps1 on Windows or source .venv/bin/activate on Linux/macOS. Then run

    python -m pip install -r requirements.txt
    python -m server.manage user bryan admin
    python -m uvicorn server.main:app --host 127.0.0.1 --port 8100 --no-proxy-headers

Enter a unique password at the prompt. Open http://127.0.0.1:8100 and sign in. Repeat the user command with a different username and analyst or viewer. Viewers inspect the fictional lab. Analysts can also record decisions, notes and test plans. Only admins see imported snapshots or request OpenAI drafts. The server stores shared review history and accounts in private/lab.db. Stop the service and copy that database to encrypted storage for backup. Keep the server on loopback, outside public networks. The API uses one-hour opaque sessions and rejects mutations without its client header. The global login limit is for a single lab. Local database administrators remain trusted.

## Optional integrations
Use process environment variables or your secret manager. Do not put keys in browser code, notes, command history or version control. Run imports from the same working directory as the service, then reload Data sources. Each import replaces that source’s lab snapshot. Inspect shows up to 200 rows. There is no automatic writeback.

- Entra. Configure AP_GRAPH_TOKEN with an authorized, short-lived Microsoft Graph token for your test tenant with AuditLog.Read.All and the appropriate consent and directory role. Run python -m server.manage pull Entra. This reads one page of up to 100 directory audit events. Alternatively import the JSON Graph response with python -m server.manage import Entra private/events.json. Only the first target identifier, time, activity and result are retained.
- Jira Cloud. Configure AP_JIRA_SITE as the subdomain slug, AP_JIRA_PROJECT as the project key and AP_JIRA_EMAIL and AP_JIRA_TOKEN for a lab reader. Run python -m server.manage pull Jira to request up to 100 recent issues. For offline use, import an enhanced search response containing fields.updated and fields.status.name with python -m server.manage import Jira private/issues.json. The viewer shows key, update time and status.
- Active Directory. From an authorized Windows shell with the AD module, export one lab group using ./server/group.ps1 -Group LabReaders -OutputFile private/group.csv and then run python -m server.manage import AD private/group.csv. This is a snapshot of direct members. An equivalent UTF-8 CSV uses Account,Group,Status headers.
- OpenAI. Set OPENAI_API_KEY on the server only. AP_MODEL optionally overrides gpt-4.1-mini. Restart the service. An admin can request a draft from a flagged profile. Only the server's fixed synthetic case evidence is sent, with store set to false. No imported data, user notes or keys enter a prompt. API charges may apply. Without this configuration, local classification remains available.

## Validation
Use Node 24 and the activated Python environment.

    node --check dist/app.mjs
    node --test tests/*.mjs
    python -m unittest discover -s tests -v

After editing synthetic fixtures regenerate server/cases.json with node server/fixtures.mjs. Third-party icons are attributed in dist/lucide-license.txt.

## Verify a handover
Open Handovers. Compare the original change, Missing receipt and Corrected change. Use Sample JSON to obtain the input format. Edit a fictional copy and select Open JSON to check it in browser memory. Export verdict saves the results. Keep the input separately.

Each example illustrates one permission, one workflow and one observation window. Changing the person in this view applies the example to that ID. The example is separate from the investigation history. Imported directory and ticket snapshots remain inspection-only. Verification assumes accurate coverage declarations, timestamps and source records. It cannot authenticate those records or establish what happened outside the window. The classifier helps navigate investigations. Explicit rules decide the verdict.

## Change impact and temporary single-file monitoring
Open Change impact. Try Missing delivery, Clean handover, then Late regrant. Search for G9. Expand each workflow to distinguish the shared access failure from successful execution. The dependency view traces one shortest path from a previous execution through declared input and output names. This flags potential impact. It cannot prove causal reliance or forecast outages.

Use Node 24 from the extracted folder. Create a private directory first. In one terminal run

    node server/monitor.mjs sample clean > private/current.json
    node server/monitor.mjs watch private/current.json

In a second terminal run

    node server/monitor.mjs sample reopened > private/next.json
    mv private/next.json private/current.json

Expect Reopened on the next five-second poll. Stop with Ctrl+C. The process only observes one file and keeps its baseline in memory. Supply complete refreshed snapshots for the same subject, permission, ticket and cutoff, with a nondecreasing end time. Keep all prior events. A replacement snapshot can omit previous evidence. The tool cannot authenticate coverage, enforce append-only history or detect stale feeds. No changes are made to tickets or identities.

### Lab evidence
Use Sample JSON for the version 3 format. Replace all fictional data before a separate sandbox test. Each job has a unique workflow name, approved actor, expected output and list of input names. Supply UTC times to whole seconds, distinct event IDs, pre-change run history and post-change records. The subject identifies the transfer. The actor identifies the actual runner. A receipt references a run ID. Supply effective and delegation states exactly at the end time. Set historyComplete and runsComplete only with independently confirmed coverage. Unknown jobs require review. Each job supports up to 1,000 scoped records. The browser accepts up to 1 MB. Use Open JSON to inspect a fictional bundle, keeping sensitive data outside the hosted lab.

Use the private machine with Node and the Python dependencies above. Set userId and groupId in the plan for Entra IDs, ticket for the exact Jira key and account, group and adAt for a direct membership export taken at the window end. The plan must supply scheduler, application, delegation and delivery evidence. Remove any demo records. With the earlier read-only settings and a CSV from server/group.ps1 run

    python -m server.capture private/plan.json private/group.csv Entra Jira > private/next.json
    node server/monitor.mjs check private/next.json

Omit either source name or use - for the CSV to skip it. For offline Graph and Jira responses and a JSON array of AD rows run

    node server/monitor.mjs join private/plan.json private/graph.json private/jira.json private/ad.json > private/next.json

Each position accepts - to skip. Capture requests the exact Jira issue and reads up to 20 Graph pages for the specified interval. Only supported successful group add and remove records with exact mappings are joined. Graph pagination marks history incomplete. Absence in an AD export cannot establish revocation. Validate IDs, timestamps, source completeness and status with the source owners. Publish updated files to the watcher by atomic replacement after validation.

### Optional AI draft
With OPENAI_API_KEY configured, node server/monitor.mjs draft private/current.json sends control labels, statuses, indexes, path depths and gap count to OpenAI. It omits raw records and identity names. Review the draft manually. Verdicts always use local rules. The browser search ranks evidence locally by keyword rarity. The model call was tested with a mock. No live tenant validation was performed.
