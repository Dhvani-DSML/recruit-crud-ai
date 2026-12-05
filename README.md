# Recruit: a candidate tracker with an AI assistant

Recruiters often run hiring from messy spreadsheets. Recruit is a small, working product that
replaces one: a jobs and candidates app, a cleaned-up import of a messy CSV, and an assistant that
answers questions from live data and a policy document, but never changes anything without the
user's approval.

| Login | Candidates board |
|---|---|
| ![Login](docs/login.png) | ![Candidates board](docs/candidates.png) |
| **Assistant (sources + proposed change)** | **Jobs** |
| ![Assistant](docs/assistant.png) | ![Jobs](docs/jobs.png) |

## The task, and where each part lives

| Requirement | What I built | Where |
|---|---|---|
| CRUD app | Jobs and candidates: create, view, edit, delete, move through stages (board drag-and-drop or table). Every stage move is logged. | `backend/recruiting/`, `frontend/src/components/` |
| Messy data | A deliberately messy 74-row CSV cleaned by 14 written rules, each a small tested function. Import shows a report. | `sample_data/candidates_messy.csv`, `backend/recruiting/cleaning.py`, [rules below](#cleaning-the-messy-csv) |
| AI chatbot | Answers from the live database through tool calls and from an uploaded policy document. Cites sources, says "I don't know" when it can't find an answer. | `backend/assistant/` |
| Safe actions | The assistant only *proposes* a stage change or note. The user clicks Approve, and the server re-checks the role before applying it. | `backend/assistant/views.py`, `backend/recruiting/roles.py` |
| Roles | recruiter, hiring manager, viewer. One permission table used by the API, the assistant and the approve step. | `backend/recruiting/roles.py` |
| Tests | 50 backend tests (cleaning, import, API permissions, assistant tools, chat loop, approve/reject). Run in GitHub Actions on every push. | `backend/*/tests/`, `.github/workflows/` |

**Stack:** Django + Django REST Framework + SQLite, React (Vite), and any OpenAI-compatible LLM API
(Groq by default, OpenAI also works).

---

## Run it locally

You need **Python 3.12+** and **Node 20+**.

### 1. Backend (Django API on port 8000)

```bash
cd backend
python -m venv .venv
source .venv/bin/activate          # Windows: .venv\Scripts\activate
pip install -r requirements.txt

cp .env.example .env               # Windows: copy .env.example .env
# open .env and paste your LLM key (free Groq key: https://console.groq.com/keys)

python manage.py migrate
python manage.py seed_demo         # demo users + messy CSV import + hiring policy
python manage.py runserver
```

`seed_demo` prints the cleaning report for the sample CSV, so you can see what was fixed.

### 2. Frontend (React on port 5173)

In a second terminal:

```bash
cd frontend
npm install
npm run dev
```

Open http://localhost:5173. The app always opens on the login screen. Vite forwards `/api` calls to
Django, so there is no CORS setup.

### 3. Log in with a demo user

| Username    | Password       | Role           | Can do |
|-------------|----------------|----------------|--------|
| `recruiter` | `recruiter123` | recruiter      | everything: jobs, candidates, CSV import, policy upload |
| `manager`   | `manager123`   | hiring manager | read, move stages, add notes |
| `viewer`    | `viewer123`    | viewer         | read only |

### A two-minute tour

1. Log in as **recruiter**. The board shows 65 candidates across 8 jobs; the banner lists who can join within two weeks.
2. Drag a card to another column, then open the candidate to see the logged move.
3. Open **Assistant** and ask *"Who can join soon?"*. The answer lists candidates with their sources.
4. Ask *"What does the policy say about notice periods over 60 days?"*. The answer cites the policy section.
5. Ask *"What is the office dress code?"*. It says it doesn't know.
6. Ask *"Move Rahul Verma to interview"*. There are two Rahul Vermas, so it asks which one. Pick one, then **Approve** the proposal.
7. Log in as **viewer** and ask it to move someone: it refuses, and the server would refuse too.

### Run the tests

```bash
cd backend
python manage.py test
```

The LLM is replaced by a scripted fake in tests, so they need no API key and always give the same result.

### LLM settings (`backend/.env`)

| Variable       | Meaning                                    | Default                      |
|----------------|--------------------------------------------|------------------------------|
| `LLM_PROVIDER` | `groq` or `openai`                         | `groq`                       |
| `LLM_API_KEY`  | your key (never committed: `.env` is git-ignored) | (empty)               |
| `LLM_MODEL`    | optional model override                    | `openai/gpt-oss-120b` on Groq, `gpt-4.1-mini` on OpenAI |

Without a key, everything except the chat works, and the chat shows a clear "No LLM_API_KEY set" message.
If the provider rate-limits a request (common on Groq's free tier), the server waits as asked and retries once,
then shows a short "please wait a minute" message instead of the raw provider error.

---

## How it works

```
React (Vite)  --/api-->  Django REST API  -->  SQLite
                              |
                              +--> assistant/agent.py --> LLM API (Groq/OpenAI)
                                        |  asks for tools
                                        v
                                   assistant/tools.py  (reads DB, searches docs, creates proposals)
```

### Project layout

```
backend/
  config/            settings (reads .env), root URLs
  recruiting/        jobs + candidates
    models.py        Job, Candidate, StageChange (audit log)
    roles.py         the one table of "which role may do what"
    permissions.py   DRF permission built from roles.py
    services.py      move_candidate / add_note, shared by the API and the assistant
    cleaning.py      one small function per cleaning rule
    importer.py      reads the CSV, applies the rules, merges duplicates, writes a report
    views.py, urls.py
  assistant/
    llm.py           calls the provider's /chat/completions endpoint
    tools.py         the tools the model can call (+ their JSON schemas)
    agent.py         the tool-calling loop and system prompt
    search.py        keyword search over uploaded documents
    views.py         chat, document upload, approve / reject
frontend/src/
  api.js             fetch wrapper with the login token
  components/        Login, Candidates, CandidateForm, CandidateDetail, ImportCsv, Jobs, Assistant
sample_data/
  candidates_messy.csv   the deliberately messy input
  hiring_policy.md       the policy document the assistant searches
```

---

## Cleaning the messy CSV

[`sample_data/candidates_messy.csv`](sample_data/candidates_messy.csv) looks like a real
recruiter spreadsheet: odd headers, extra spaces, mixed case, duplicate people, five date formats,
"2 months" next to "60" next to "Immediate joiner", blank rows and test rows.

Each rule is a small function in [`backend/recruiting/cleaning.py`](backend/recruiting/cleaning.py)
with its own test. Rules never guess silently: if a value can't be understood it is left empty
and listed as a warning in the import report.

| # | Field | Rule | Example |
|---|-------|------|---------|
| 1 | Headers | Trim, lowercase, map known aliases to our fields; unknown columns are ignored | `Full Name ` → `name`, `Phone No.` → `phone` |
| 2 | Rows | Completely empty rows are skipped | `,,,,,,` |
| 3 | Name | Collapse spaces, Title Case. A row with no name is skipped | `  priya sharma ` → `Priya Sharma` |
| 4 | Email | Trim, lowercase; must look like `x@y.tld` or it is dropped with a warning | `Priya.Sharma@Gmail.com` → `priya.sharma@gmail.com`; `sneha.k@gmail` → empty |
| 5 | Phone | Digits only, drop `+91` / leading `0`, must be 10 digits, placeholders like `0000000000` rejected | `+91 98765 43210` → `9876543210` |
| 6 | Job title | Expand abbreviations (sr, dev, eng), Title Case, keep acronyms. Same title = same job | `backend dev` → `Backend Developer`, `devops eng` → `DevOps Engineer` |
| 7 | Stage | Map spellings to pipeline stages. Unknown values go to `applied` and the original is saved in notes | `phone screen` → `screening`, `withdrawn` → `rejected`, `on hold` → `applied` + note |
| 8 | Experience | First number, or a number word; "fresher" = 0 | `3 yrs` → 3, `3+` → 3, `two` → 2, `Fresher` → 0 |
| 9 | Notice period | Converted to days: immediate = 0, weeks × 7, months × 30, bare number = days | `2 months` → 60, `serving notice - 20 days` → 20, `N/A` → unknown |
| 10 | Skills | Split on `,` or `;`, trim, remove case-insensitive duplicates | `python;django; Python` → `python, django` |
| 11 | Location | Title Case and one name per city | `bengaluru` → `Bangalore` |
| 12 | Date | Accepts the formats seen in the file; slashed dates are read **day first** (Indian convention) | `03/11/2026` → 3 Nov 2026 |
| 13 | Test rows | Rows with `test.com` / `example.com` emails are skipped | `test@test.com` |
| 14 | Duplicates | Same email (or same name + phone when there's no email) = same person. The later row only fills gaps, and skills are combined | two Priya rows → one, with AWS added |

Re-importing is safe: existing candidates are updated with new non-empty values, but their
**stage is never changed by an import**, because stage moves happen in the app where they are logged.

Result for the sample file: 74 rows read, 65 candidates created across 8 jobs, 5 duplicates merged,
4 rows skipped (2 blank, 2 test data), and a handful of warnings (broken emails, a 9-digit phone,
"on hold" stages) that are listed in the import report rather than guessed.
The file also has two pairs of **different people with the same name** (two Priya Sharmas, two Rahul
Vermas). They stay separate because their emails differ, and if you ask the assistant to move
"Rahul Verma" it lists both and asks which one you mean.

---

## The AI assistant

**Tool calling for live data.** The model never sees the database directly. It gets six tools
([`assistant/tools.py`](backend/assistant/tools.py)): `search_candidates` (filters like
`max_notice_days`, which answers "who can join soon?"), `get_candidate`, `list_jobs`,
`search_policy`, `propose_stage_change` and `propose_note`. The loop in
[`assistant/agent.py`](backend/assistant/agent.py) sends the question, runs whatever tools the
model asks for, sends back the results, and repeats (max 6 rounds) until it answers.

**Document search (simple RAG).** Uploaded `.txt`/`.md` documents are split into sections at
headings. A question is matched to sections by shared keywords (ignoring words like "the", "what"),
and the best sections (up to six) go to the model. The document title counts as part of every section, so a broad question like "what is the hiring policy?" finds the whole policy. I chose keyword search over embeddings because a
one-page policy doesn't need more, and every result can be explained. Embeddings would be the
next step for many or long documents.

**Sources.** Every item a tool returns carries a label like `Candidate #8 Kavya Reddy (database)`
or `Hiring Policy > Offers`. The model is told to cite them, and the server also collects them
from the tool results and returns them separately, so the UI shows sources even if the model forgets.

**"I don't know".** The system prompt says to answer only from tool results and gives an exact
"I don't know" sentence to use otherwise. Policy search returns nothing when fewer than two
question words match, so an unrelated question ("dress code?") gets no fake context to lean on.

**The client can't steer it.** The chat endpoint only accepts plain `user`/`assistant` text from
the browser. Any `system` or `tool` messages sent by the client are dropped.

## Safe actions

1. The user asks "Move Kavya to offer".
2. The model calls `propose_stage_change`. This **only** creates a `ProposedAction` row with
   status `pending`. The candidate is not touched. If the user's role can't change stages, the tool
   refuses and the model explains why.
3. The UI shows the proposal with **Approve** / **Reject**.
4. On approve, the server:
   - only finds proposals that belong to the logged-in user (someone else's → 404),
   - refuses anything not `pending` (no double-apply → 409),
   - **checks the role again** right now (if the user was demoted in between → 403),
   - applies the change through the same `services.move_candidate` the UI uses, logged with `via="assistant"`.

Permissions live in one dictionary, [`recruiting/roles.py`](backend/recruiting/roles.py). The REST
API, the assistant's tools and the approve step all call the same `can(user, permission)`.
The React app hides buttons a role can't use, but that is only for convenience; the server is what enforces it.

---

## Decisions and trade-offs

- **Django + DRF**: models, migrations, admin, auth and tests come built in, so the code I wrote
  is mostly the actual product logic.
- **SQLite**: zero setup for a reviewer. Swapping to Postgres is a settings change.
- **Token auth + Django groups as roles**: the simplest real auth that a React app can use.
  A role is just the name of the group a user is in.
- **"Post a job" button** (recruiters only, enforced by the server too) opens a form with title,
  department, location and description; jobs are shown as cards with their candidate counts.
- **Board and table views**: the board shows the pipeline at a glance and lets hiring managers drag
  candidates between stages (same `/move/` endpoint, same permission check).
- **Stage changes have their own endpoint** (`POST /candidates/{id}/move/`) instead of a normal
  edit, so hiring managers can move stages without being able to edit everything, and every move is logged.
- **Plain `requests` instead of an SDK for the LLM**: Groq and OpenAI share the same chat
  completions format, so one 30-line function covers both and shows exactly what is sent.
- **Stateless chat**: the browser sends the conversation each time; the server stores nothing but proposals.
- **Fake LLM in tests**: tests check *our* logic (tool routing, sources, permissions) without
  cost or flakiness. Model quality is checked by hand.

- **Calm, light UI**: a cream and coffee palette with Bricolage Grotesque and Figtree, a top bar instead of
  a sidebar, and small motion (toasts, a celebration when someone is hired) so the app is pleasant to use every day.
- **Login on every visit**: the session token is kept in memory only, so a refresh or a new tab starts at the login screen.

## What I'd add next

- PDF upload for policies, and embeddings once there are many documents.
- Pagination and sorting for large candidate lists.
- Streaming chat replies.
- A Postgres + Docker setup and a deployed demo.

## API overview

| Method | Path | Who |
|---|---|---|
| POST | `/api/login/` | anyone (returns token + role) |
| GET | `/api/me/`, `/api/pipeline/` | logged in |
| GET/POST/PUT/DELETE | `/api/jobs/` | read: all, write: recruiter |
| GET/POST/PUT/DELETE | `/api/candidates/` (filters: `?stage=&job=&search=`) | read: all, write: recruiter |
| POST | `/api/candidates/{id}/move/` | recruiter, hiring_manager |
| POST | `/api/candidates/{id}/note/` | recruiter, hiring_manager |
| GET | `/api/candidates/{id}/history/` | logged in |
| POST | `/api/import-csv/` | recruiter |
| POST | `/api/assistant/chat/` | logged in |
| GET/POST | `/api/assistant/documents/` | read: all, upload: recruiter |
| GET | `/api/assistant/actions/` | own pending proposals |
| POST | `/api/assistant/actions/{id}/approve/` / `reject/` | the proposal's owner, role re-checked |

## Licence

Copyright (c) 2026 Dhvani-DSML. All rights reserved. The code is public only so it can be
reviewed for this application; it may not be copied, modified or reused without written
permission. See [LICENSE](LICENSE).
