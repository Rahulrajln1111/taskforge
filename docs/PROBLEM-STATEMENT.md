# Problem Statement: Task Management API

## Background

You're building the backend API for a **team-based task management application** — similar to Trello, Asana, or Jira, but simpler. The app lets teams organize work into projects, collaborate on tasks, and track progress.

**This is a REST API only** — no frontend. The API will be consumed by a web or mobile client later.

---

## Who Uses This?

| User Type | What They Do |
|-----------|-------------|
| **Individual** | Register, create projects, manage their own tasks |
| **Project Owner** | Create projects, invite/remove members, full control |
| **Project Member** | View project, create/edit tasks, view activity |

---

## Core Features

### 1. Authentication

Users must register and log in to use the API. Every protected request must include a JWT token.

**Requirements:**
- User registers with name, email, password
- Passwords are hashed (never stored in plain text)
- Login returns a JWT token
- Token is sent in `Authorization: Bearer <token>` header
- `/auth/me` returns the current user's profile

---

### 2. Projects

A project is a container for tasks and members. One user owns a project, others are invited as members.

**Requirements:**
- Any logged-in user can create a project (they become the owner)
- Only the owner can update or delete the project
- Members can view the project
- Deleting a project deletes all its tasks, members, and activity logs (cascading)
- Projects are listed only for users who are members

---

### 3. Members (Collaboration)

Project owners invite other users by email. Members can be removed.

**Requirements:**
- Only the owner can add or remove members
- Owner cannot remove themselves
- Adding a member sends them a notification email
- Adding a member who is already a member returns an error
- The invited user must already be registered

---

### 4. Tasks

Tasks are the core unit of work. They belong to a project and can be assigned to a member.

**Requirements:**
- Any project member can create and view tasks
- Tasks have: title, description, status, priority, assignee, due date
- Status values: `pending`, `in_progress`, `in_review`, `completed`
- Priority values: `low`, `medium`, `high`
- Filtering: by status, priority, assignee (with pagination)
- Only the creator, assignee, or owner can update a task
- Only the creator or owner can delete a task
- Each user has a "My Tasks" endpoint showing tasks assigned to them

---

### 5. Activity Log (Audit Trail)

Every action on a project is recorded in an append-only log.

**Requirements:**
- Records: task created, updated, assigned, status changed, deleted, member added/removed
- Shows WHO did WHAT and WHEN
- Activity is per-project (view all activity for a project's task)
- Never deleted, never modified — append only
- Each entry stores the actor's name (even if user is later deleted)

---

### 6. Background Jobs (Email Notifications)

Some actions trigger emails that should NOT slow down the API response.

**Requirements:**
- Send emails asynchronously via a job queue
- Notification types:
  - Task assigned → email the assignee
  - Task status changed → email the creator + assignee (if different people)
  - Member added → email the new member
  - Due date reminder → email the assignee 24 hours before due
- If email sending fails, retry with exponential backoff
- If all retries fail, move the job to a Dead Letter Queue (DLQ) for inspection
- Scheduled reminders: when a task has a due date, schedule a reminder 24 hours before

---

### 7. Caching

Frequently accessed data should be cached in Redis to reduce database load.

**Requirements:**
- Cache project lists, task lists, user profiles
- TTL (time-to-live) of 60 seconds
- Invalidate cache when data changes (create/update/delete)
- If Redis is unavailable, fall back to database queries (don't crash)

---

### 8. Rate Limiting

Protect the API from abuse.

**Requirements:**
- Sliding window rate limiter
- 10 requests per minute per user/IP
- Return `429 Too Many Requests` with `Retry-After` header when exceeded
- Per-route limits for sensitive endpoints (register, login: 10 per 15 minutes)

---

### 9. Health Check

A simple endpoint to verify the system is working.

**Requirements:**
- `GET /health` returns status of PostgreSQL and Redis
- Returns `200` if both are healthy
- Returns `503` if either is down
- Shows which component is degraded

---

## Database Schema

### Users
```
id            UUID (PK, auto-generated)
email         VARCHAR(255) UNIQUE NOT NULL
password_hash VARCHAR(255) NOT NULL
name          VARCHAR(255) NOT NULL
created_at    TIMESTAMPTZ DEFAULT NOW()
```

### Projects
```
id          UUID (PK, auto-generated)
owner_id    UUID (FK → users.id, CASCADE)
name        VARCHAR(255) NOT NULL
description TEXT
created_at  TIMESTAMPTZ DEFAULT NOW()
```

### Project Members
```
id         UUID (PK, auto-generated)
project_id UUID (FK → projects.id, CASCADE)
user_id    UUID (FK → users.id, CASCADE)
role       VARCHAR(20) DEFAULT 'member'  (enum: 'owner' | 'member')
joined_at  TIMESTAMPTZ DEFAULT NOW()
UNIQUE (project_id, user_id)
```

### Tasks
```
id          UUID (PK, auto-generated)
project_id  UUID (FK → projects.id, CASCADE)
assignee_id UUID (FK → users.id, SET NULL)  -- nullable
creator_id  UUID (FK → users.id, RESTRICT)
title       VARCHAR(255) NOT NULL
description TEXT
status      VARCHAR(20) DEFAULT 'pending'
priority    VARCHAR(20) DEFAULT 'medium'
due_date    TIMESTAMPTZ
created_at  TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
updated_at  TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
```

### Task Activity
```
id            UUID (PK, auto-generated)
job_id        VARCHAR UNIQUE  -- for idempotency (no duplicate entries)
task_id       UUID (FK → tasks.id, CASCADE)
project_id    UUID (FK → projects.id, CASCADE)
actor_id      UUID (FK → users.id, SET NULL)
actor_name    VARCHAR NOT NULL  -- preserved even if user deleted
action        VARCHAR NOT NULL
resource_type VARCHAR NOT NULL  -- 'task' | 'project' | 'member'
resource_id   UUID NOT NULL
meta          JSONB  -- flexible per-action data
occurred_at   TIMESTAMPTZ NOT NULL
created_at    TIMESTAMPTZ DEFAULT NOW()
```

---

## API Endpoints

### Auth
| Method | Path | Auth | Description |
|--------|------|------|-------------|
| POST | `/api/auth/register` | No | Create account |
| POST | `/api/auth/login` | No | Login |
| GET | `/api/auth/me` | Yes | Get profile |

### Projects
| Method | Path | Auth | Description |
|--------|------|------|-------------|
| GET | `/api/v1/projects` | Yes | List my projects |
| POST | `/api/v1/projects` | Yes | Create project |
| GET | `/api/v1/projects/:id` | Yes (member) | Get project |
| PATCH | `/api/v1/projects/:id` | Yes (owner) | Update project |
| DELETE | `/api/v1/projects/:id` | Yes (owner) | Delete project |

### Members
| Method | Path | Auth | Description |
|--------|------|------|-------------|
| GET | `/api/v1/projects/:id/members` | Yes (member) | List members |
| POST | `/api/v1/projects/:id/members` | Yes (owner) | Add member |
| DELETE | `/api/v1/projects/:id/members/:userId` | Yes (owner) | Remove member |

### Tasks
| Method | Path | Auth | Description |
|--------|------|------|-------------|
| GET | `/api/v1/projects/:id/tasks` | Yes (member) | List tasks (with filters) |
| POST | `/api/v1/projects/:id/tasks` | Yes (member) | Create task |
| GET | `/api/v1/projects/:id/tasks/:taskId` | Yes (member) | Get task |
| PATCH | `/api/v1/projects/:id/tasks/:taskId` | Yes (creator/assignee/owner) | Update task |
| DELETE | `/api/v1/projects/:id/tasks/:taskId` | Yes (creator/owner) | Delete task |
| GET | `/api/v1/tasks/my` | Yes | My assigned tasks |
| GET | `/api/v1/projects/:id/tasks/:taskId/activity` | Yes (member) | Task activity |

---

## Architecture Requirements

### Layered Architecture
Each feature module must follow this pattern:
```
Routes → Controller → Service → Repository → Database
```
- **Routes**: Define URL, HTTP method, middleware
- **Controller**: Validate input, call service, format response
- **Service**: Business logic, permission checks, cache, enqueue jobs
- **Repository**: Raw SQL queries only

### Separate Processes
- **API Server**: Handles HTTP requests
- **Worker Process**: Handles background jobs (emails, activity logs, reports)
- Both run from the same codebase, different entry points

### No ORM
All database queries must be raw SQL using the `pg` driver. No Prisma, no TypeORM, no Drizzle.

---

## Security Requirements

- Passwords hashed with bcrypt (12 rounds)
- JWT tokens for authentication
- Rate limiting on all endpoints
- Non-members get `404` (not `403`) when accessing a project (don't reveal existence)
- Environment variables validated at startup (fail fast)

---

## Infrastructure Requirements

- Docker Compose for development and production
- GitHub Actions CI pipeline (typecheck → lint → test → build)
- PostgreSQL 15+ database
- Redis 7+ for caching and job queues
- BullMQ for background job processing
- Resend for transactional emails

---

## Success Criteria

1. ✅ Users can register, login, and access protected routes
2. ✅ Project owners can create projects and invite members
3. ✅ Members can create, view, update, and delete tasks
4. ✅ Filtering and pagination work for task lists
5. ✅ Activity logs record all actions
6. ✅ Emails are sent asynchronously (don't block API responses)
7. ✅ Failed jobs are retried and moved to DLQ after exhaustion
8. ✅ Caching reduces database load on frequent reads
9. ✅ Rate limiting prevents abuse
10. ✅ Health check shows system status
11. ✅ All tests pass (unit, integration, E2E)
12. ✅ Docker setup works for development and production

---

## Build Order (How to Approach It)

| Phase | What | Why First? |
|-------|------|-----------|
| 1 | Server + DB connection | Foundation — nothing works without this |
| 2 | Auth (register/login) | Every feature needs to know WHO the user is |
| 3 | Projects (CRUD) | Projects are containers for everything else |
| 4 | Members (invite/remove) | Need members before tasks make sense |
| 5 | Tasks (CRUD + filters) | Core feature — depends on projects + members |
| 6 | Layered architecture refactor | Separate concerns before adding complexity |
| 7 | Docker | Containerize after features work locally |
| 8 | CI/CD | Automate after tests exist |
| 9 | Redis + caching | Optimize after core features are stable |
| 10 | Background jobs (BullMQ) | Async processing comes last — most complex |
| 11 | Email templates | Polish — notification content |
| 12 | Tests | Verify everything works |

---

## Tech Stack

| Layer | Technology | Why |
|-------|-----------|-----|
| Language | TypeScript (strict) | Catches bugs at compile time |
| Framework | Fastify | Faster than Express, schema-based |
| Database | PostgreSQL 15 | Relational model fits permissions/joins |
| DB Client | `pg` (node-postgres) | Raw SQL, no ORM abstraction |
| Cache | Redis + `ioredis` | In-memory read cache |
| Queue | BullMQ + Redis | Async job processing, retries, DLQ |
| Email | Resend | Transactional email via REST API |
| Auth | `@fastify/jwt` | Stateless JWT tokens |
| Passwords | `bcryptjs` | One-way hashing |
| Validation | `zod` | Runtime validation + TypeScript inference |
| Migrations | Custom SQL runner | Plain `.sql` files tracked in `_migrations` |
| Tests | Vitest | Unit + integration tests |
| CI | GitHub Actions | Typecheck → lint → test → build |
| Container | Docker + Compose | Dev and prod environments |

---

# Part 2: High-Level Design (HLD)

## 1. System Architecture Overview

```
┌─────────────────────────────────────────────────────────────────┐
│                         CLIENT                                  │
│              (Web App / Mobile App / Postman)                   │
└──────────────────────────┬──────────────────────────────────────┘
                           │ HTTP Request
                           │ (JWT in Authorization header)
                           ▼
┌─────────────────────────────────────────────────────────────────┐
│                      API SERVER                                 │
│                   (Fastify + TypeScript)                        │
│                                                                 │
│  ┌──────────┐  ┌──────────┐  ┌──────────┐  ┌──────────┐       │
│  │  Routes   │→│Controller│→│ Service  │→│Repository│       │
│  └──────────┘  └──────────┘  └──────────┘  └────┬─────┘       │
│                                                  │              │
│  ┌──────────┐  ┌──────────┐                      │              │
│  │  Cache   │←│  Redis   │                      │              │
│  │ (ioredis)│  │          │                      │              │
│  └──────────┘  └──────────┘                      │              │
│                                                  │              │
│  ┌──────────────────────────────┐                │              │
│  │     BullMQ (Job Enqueue)    │                │              │
│  │  notification / activity /   │                │              │
│  │  scheduler / report          │                │              │
│  └──────────────┬───────────────┘                │              │
└─────────────────┼────────────────────────────────┼──────────────┘
                  │                                │
                  │ Jobs (async)                   │ SQL queries
                  ▼                                ▼
┌──────────────────────────────┐    ┌─────────────────────────────┐
│       REDIS (Queues)         │    │       PostgreSQL            │
│   BullMQ job storage         │    │   Users, Projects, Tasks,   │
│   Cache storage              │    │   Members, Activity         │
└──────────────┬───────────────┘    └─────────────────────────────┘
               │
               │ Jobs picked up
               ▼
┌──────────────────────────────┐
│      WORKER PROCESS          │
│    (Separate Node.js proc)   │
│                              │
│  ┌────────────────────────┐  │
│  │  Notification Worker   │──│──→ Resend API (Email)
│  │  Activity Worker       │──│──→ PostgreSQL (Audit log)
│  │  Scheduler Worker      │──│──→ Notification Queue
│  │  Report Worker         │──│──→ Resend API (CSV email)
│  └────────────────────────┘  │
│                              │
│  ┌────────────────────────┐  │
│  │  Dead Letter Queue     │  │
│  │  (Failed jobs go here) │  │
│  └────────────────────────┘  │
└──────────────────────────────┘
```

---

## 2. Component Breakdown

| Component | Technology | Responsibility | Runs Where |
|-----------|-----------|---------------|------------|
| **API Server** | Fastify + TypeScript | Handle HTTP requests, validate input, return responses | Port 3000 |
| **PostgreSQL** | PostgreSQL 15 | Store all data (users, projects, tasks, activity) | Port 5432 |
| **Redis (General)** | ioredis | Caching, rate limiting | Port 6379 |
| **Redis (BullMQ)** | ioredis | Job queue storage, delayed jobs | Port 6379 (separate connection) |
| **Worker Process** | BullMQ Workers | Process background jobs (emails, logs, reports) | Same machine, different process |
| **Resend** | REST API | Send transactional emails | External service |
| **Bull Board** | @bull-board/fastify | Visual queue dashboard (dev only) | Port 3000/admin/queues |

---

## 3. Request Lifecycle

### Typical Request Flow:

```
1. Client sends: POST /api/v1/projects/:id/tasks
   Headers: Authorization: Bearer <jwt_token>
   Body: { title: "Fix bug", priority: "high", assigneeId: "..." }

2. Fastify receives request
   ↓
3. Rate Limit Middleware checks → 429 if exceeded
   ↓
4. JWT Middleware verifies token → 401 if invalid
   ↓
5. Route Handler matches URL → calls Controller
   ↓
6. Controller validates input with Zod → 400 if invalid
   ↓
7. Service layer:
   a. Check user is member of project → 404 if not
   b. Check user has permission (owner/member) → 403 if not
   c. Check assignee is also a member → 400 if not
   d. INSERT into tasks table (Repository)
   e. Enqueue activity log job → Redis
   f. Enqueue notification job → Redis (if assignee exists)
   g. Enqueue scheduler job → Redis (if due date set)
   h. Invalidate cache keys → Redis DEL
   ↓
8. Controller sends response: 201 { task: {...} }
   (Response sent IMMEDIATELY — jobs process in background)

Meanwhile, in worker process:
   ↓
9. Activity Worker picks up job → INSERT into task_activity
   ↓
10. Notification Worker picks up job → Resend API → Email sent
    ↓
11. Scheduler Worker picks up delayed job → Enqueues notification
```

---

## 4. Data Flow Diagrams

### Flow: User Creates a Task

```
POST /api/v1/projects/abc/tasks

Client ──→ API Server ──→ PostgreSQL
                  │              │
                  │         INSERT INTO tasks
                  │              │
                  ├──→ Redis (Cache Invalidation)
                  │         DEL cache:tasks:project:abc
                  │
                  ├──→ Redis (Activity Queue)
                  │         LPUSH activity:task_created
                  │
                  ├──→ Redis (Notification Queue)
                  │         LPUSH notifications:task_assigned
                  │
                  └──→ Redis (Scheduler Queue)
                            ZADD scheduler:due-remainder (delayed)

Response: 201 { task: {...} }  ← Sent BEFORE jobs finish

Worker Process:
  Activity Worker ──→ INSERT INTO task_activity
  Notification Worker ──→ Resend API ──→ Email delivered
  Scheduler Worker ──→ Waits 24hrs ──→ Enqueues notification
```

### Flow: User Updates Task Status

```
PATCH /api/v1/projects/abc/tasks/xyz
Body: { status: "completed" }

API Server:
  1. Verify JWT
  2. Check membership
  3. Check permission (creator/assignee/owner)
  4. UPDATE tasks SET status = 'completed'
  5. If status == 'completed' → Cancel due reminder
  6. Enqueue activity job (task_status_changed)
  7. Enqueue notification job (email creator + assignee)
  8. Invalidate cache
  9. Return 200

Worker:
  Activity Worker → INSERT audit log
  Notification Worker → Email creator + assignee
```

---

## 5. Deployment Architecture

### Development (Docker Compose)

```
┌─────────────────────────────────────────┐
│           docker-compose.yml            │
│                                         │
│  ┌──────────┐  ┌──────────┐  ┌───────┐│
│  │   API    │  │  Worker  │  │ Post- ││
│  │  Server  │  │ Process  │  │ greSQL││
│  │ :3000    │  │          │  │ :5432 ││
│  └──────────┘  └──────────┘  └───────┘│
│                                         │
│  ┌──────────┐  ┌──────────┐            │
│  │  Redis   │  │ Bull     │            │
│  │  :6379   │  │ Board    │            │
│  └──────────┘  └──────────┘            │
└─────────────────────────────────────────┘

- Source code mounted as volume (hot reload)
- All ports exposed for debugging
- No SSL (localhost only)
```

### Production (Docker Compose)

```
┌─────────────────────────────────────────┐
│       docker-compose.prod.yml           │
│                                         │
│  ┌──────────┐  ┌──────────┐  ┌───────┐│
│  │   API    │  │  Worker  │  │ Post- ││
│  │  Server  │  │ Process  │  │ greSQL││
│  │ (built)  │  │ (built)  │  │       ││
│  └────┬─────┘  └──────────┘  └───────┘│
│       │                                │
│  ┌────▼─────┐  ┌──────────┐            │
│  │  Nginx   │  │  Redis   │            │
│  │  (SSL)   │  │ (ACL)    │            │
│  └──────────┘  └──────────┘            │
└─────────────────────────────────────────┘

- Multi-stage Docker build (smaller image)
- Compiled TypeScript (no tsx needed)
- Redis requires authentication (ACL)
- Environment variables from .env.production
- No Bull Board (production)
```

---

## 6. Security Architecture

```
┌─────────────────────────────────────────────┐
│              SECURITY LAYERS                │
│                                             │
│  Layer 1: Rate Limiting                     │
│  ├── Global: 10 req/min per user/IP         │
│  ├── Register: 10 req/15min per IP          │
│  └── Login: 10 req/15min per IP             │
│                                             │
│  Layer 2: JWT Authentication                │
│  ├── Token in Authorization header          │
│  ├── Verified on every protected route      │
│  ├── Contains: { sub: userId, email }       │
│  └── Expires: configurable (default 24h)    │
│                                             │
│  Layer 3: Authorization (RBAC)              │
│  ├── Owner: full control                    │
│  ├── Member: view + create/edit tasks       │
│  └── Non-member: 404 (隐藏 existence)       │
│                                             │
│  Layer 4: Input Validation                  │
│  ├── Zod schemas at controller boundary     │
│  ├── Parameterized SQL (no injection)       │
│  └── Env vars validated at startup          │
│                                             │
│  Layer 5: Password Security                 │
│  ├── bcrypt with 12 rounds                  │
│  ├── Salt auto-generated                    │
│  └── Never stored in plain text             │
└─────────────────────────────────────────────┘
```

---

---

# Part 3: Low-Level Design (LLD)

## 1. Database Schema (Detailed)

### Entity Relationship Diagram

```
┌──────────────┐         ┌──────────────────┐         ┌──────────────┐
│    users     │         │    projects      │         │    tasks     │
├──────────────┤         ├──────────────────┤         ├──────────────┤
│ id (UUID PK)│◄─┐      │ id (UUID PK)    │◄─┐      │ id (UUID PK)│
│ email (UQ)   │  │      │ owner_id (FK)   │──┘      │ project_id  │──┐
│ password_hash│  │      │ name            │         │ assignee_id │──┼──┐
│ name         │  │      │ description     │         │ creator_id  │──┼──┼──┐
│ created_at   │  │      │ created_at      │         │ title       │  │  │  │
└──────┬───────┘  │      └────────┬────────┘         │ description │  │  │  │
       │          │               │                  │ status      │  │  │  │
       │          │               │                  │ priority    │  │  │  │
       │          │               │                  │ due_date    │  │  │  │
       │          │               │                  │ created_at  │  │  │  │
       │          │               │                  │ updated_at  │  │  │  │
       │          │               │                  └──────┬──────┘  │  │  │
       │          │               │                         │         │  │  │
       │          │         ┌─────▼──────────┐              │         │  │  │
       │          │         │ project_members│              │         │  │  │
       │          │         ├────────────────┤              │         │  │  │
       │          └─────────│ project_id(FK) │              │         │  │  │
       │                    │ user_id (FK)   │──────────────┘         │  │  │
       │                    │ role           │                        │  │  │
       │                    │ joined_at      │                        │  │  │
       │                    └────────────────┘                        │  │  │
       │                                                             │  │  │
       │                    ┌──────────────────┐                     │  │  │
       │                    │  task_activity   │                     │  │  │
       │                    ├──────────────────┤                     │  │  │
       └────────────────────│ actor_id (FK)   │                     │  │  │
                            │ task_id (FK)    │─────────────────────┘  │  │
                            │ project_id (FK) │────────────────────────┘  │
                            │ job_id (UNIQUE) │  ← Idempotency           │
                            │ actor_name      │  ← Preserved if deleted  │
                            │ action          │                           │
                            │ resource_type   │                           │
                            │ resource_id     │                           │
                            │ meta (JSONB)    │  ← Flexible per-action   │
                            │ occurred_at     │                           │
                            │ created_at      │                           │
                            └─────────────────┘                           │
```

### Cardinality (Relationship Types)

```
┌─────────────────────────────────────────────────────────────────────────┐
│                        RELATIONSHIP MAP                                │
├─────────────────────────────────────────────────────────────────────────┤
│                                                                         │
│  users 1 ──────< N  projects                                           │
│  │                (one user owns many projects)                         │
│  │                                                                      │
│  │  WHY? A user can create multiple projects.                          │
│  │  Each project has exactly ONE owner.                                │
│  │  owner_id FK stored in projects table.                              │
│  │                                                                      │
│  users 1 ──────< N  project_members                                    │
│  │                (one user belongs to many projects)                   │
│  │                                                                      │
│  │  WHY? A user can be a member of multiple projects.                  │
│  │  Each membership record links ONE user to ONE project.              │
│  │  This is a MANY-TO-MANY bridge table.                               │
│  │                                                                      │
│  projects 1 ──────< N  project_members                                 │
│  │                 (one project has many members)                       │
│  │                                                                      │
│  │  WHY? A project can have multiple members.                          │
│  │  Each membership record links ONE project to ONE user.              │
│  │  UNIQUE(project_id, user_id) prevents duplicate memberships.        │
│  │                                                                      │
│  projects 1 ──────< N  tasks                                           │
│  │                (one project has many tasks)                          │
│  │                                                                      │
│  │  WHY? A project contains multiple tasks.                            │
│  │  Each task belongs to exactly ONE project.                           │
│  │  project_id FK stored in tasks table.                               │
│  │                                                                      │
│  users 1 ──────< N  tasks (as creator)                                 │
│  │                (one user creates many tasks)                         │
│  │                                                                      │
│  │  WHY? A user can create multiple tasks.                             │
│  │  Each task has exactly ONE creator.                                  │
│  │  creator_id FK stored in tasks table.                               │
│  │                                                                      │
│  users 1 ──────< N  tasks (as assignee)                                │
│  │                (one user is assigned many tasks)                     │
│  │                                                                      │
│  │  WHY? A user can be assigned to multiple tasks.                     │
│  │  A task can be unassigned (assignee_id is NULL).                    │
│  │  assignee_id FK stored in tasks table.                              │
│  │                                                                      │
│  tasks 1 ──────< N  task_activity                                      │
│  │                (one task has many activity entries)                  │
│  │                                                                      │
│  │  WHY? Every action on a task creates a log entry.                   │
│  │  A task can have 0 or many activity entries.                        │
│  │  Append-only: entries are never updated or deleted.                 │
│  │                                                                      │
│  projects 1 ──────< N  task_activity                                   │
│                   (one project has many activity entries)               │
│                                                                         │
│  WHY? Activity is scoped to a project.                                 │
│  We can query all activity for a project in one query.                 │
│  project_id FK enables efficient project-level activity feeds.         │
│                                                                         │
│  users 1 ──────< N  task_activity (as actor)                           │
│                   (one user performs many actions)                      │
│                                                                         │
│  WHY? Track who did what.                                              │
│  actor_id is nullable (SET NULL) — if user is deleted,                │
│  activity survives with actor_name preserved.                          │
│                                                                         │
└─────────────────────────────────────────────────────────────────────────┘
```

### Why These Specific Relationships?

| Relationship | Type | Why This Design? |
|-------------|------|------------------|
| **users → projects** | 1:N | One owner per project. Owner_id in projects table. Simple, no join table needed. |
| **users ↔ projects** (members) | M:N | Users can join many projects, projects have many members. Requires bridge table `project_members`. |
| **projects → tasks** | 1:N | Tasks belong to one project. Project_id in tasks table. |
| **users → tasks** (creator) | 1:N | One creator per task. Creator_id in tasks table. |
| **users → tasks** (assignee) | 1:N | One assignee per task (nullable). Assignee_id in tasks table. |
| **tasks → task_activity** | 1:N | One task has many log entries. Append-only audit trail. |
| **projects → task_activity** | 1:N | Activity scoped to project for efficient project-level queries. |
| **users → task_activity** | 1:N | Track who performed each action. Nullable for deleted users. |

### Why Not Other Designs?

| Alternative | Why Not? |\|------------|----------|\| **Owner as role in project_members** | Owner is special — they can delete the project. Storing owner_id directly on projects makes this query simple without a JOIN. |
| **No project_id in task_activity** | Would require JOIN through tasks to get project activity. Storing project_id directly enables fast project-level queries. |
| **No actor_name (only actor_id)** | If user is deleted, activity log becomes unreadable. Storing name alongside ID preserves the audit trail. |
| **Soft deletes** | Not needed here. Cascading deletes handle cleanup. Activity log is append-only anyway. |

### Cascade Rules (What Happens When a Record is Deleted)

| FK Relationship | On Delete | Why This Rule? |
|----------------|-----------|----------------|
| projects.owner_id → users.id | **CASCADE** | If owner is deleted, their projects have no owner. Delete the projects. |
| project_members.project_id → projects.id | **CASCADE** | If project is deleted, its memberships are meaningless. Delete them. |
| project_members.user_id → users.id | **CASCADE** | If user is deleted, remove them from all projects. |
| tasks.project_id → projects.id | **CASCADE** | If project is deleted, its tasks have no home. Delete them. |
| tasks.assignee_id → users.id | **SET NULL** | If assignee is deleted, task survives — just unassigned. Reassignment possible. |
| tasks.creator_id → users.id | **RESTRICT** | Cannot delete a user who created tasks. Tasks need an author. Force cleanup first. |
| task_activity.task_id → tasks.id | **CASCADE** | If task is deleted, its activity log has no context. Delete it. |
| task_activity.project_id → projects.id | **CASCADE** | If project is deleted, all activity is orphaned. Delete it. |
| task_activity.actor_id → users.id | **SET NULL** | If actor is deleted, activity survives. actor_name preserves who did it. |

### Cascade Rules Visual

```
DELETE users WHERE id = 'user-123':
  ├── projects WHERE owner_id = 'user-123' → CASCADE (delete projects)
  ├── project_members WHERE user_id = 'user-123' → CASCADE (remove memberships)
  ├── tasks WHERE assignee_id = 'user-123' → SET NULL (task survives, unassigned)
  ├── tasks WHERE creator_id = 'user-123' → RESTRICT (BLOCKED! Can't delete)
  └── task_activity WHERE actor_id = 'user-123' → SET NULL (activity survives)

DELETE projects WHERE id = 'project-456':
  ├── project_members WHERE project_id = 'project-456' → CASCADE (delete memberships)
  ├── tasks WHERE project_id = 'project-456' → CASCADE (delete tasks)
  └── task_activity WHERE project_id = 'project-456' → CASCADE (delete activity)

DELETE tasks WHERE id = 'task-789':
  └── task_activity WHERE task_id = 'task-789' → CASCADE (delete activity)
```

### Cascade Rules

| FK Relationship | On Delete | Why |
|----------------|-----------|-----|
| projects.owner_id → users.id | CASCADE | Delete project if owner is deleted |
| project_members.project_id → projects.id | CASCADE | Delete members when project is deleted |
| project_members.user_id → users.id | CASCADE | Remove user from all projects if deleted |
| tasks.project_id → projects.id | CASCADE | Delete tasks when project is deleted |
| tasks.assignee_id → users.id | SET NULL | Task survives, just unassigned |
| tasks.creator_id → users.id | RESTRICT | Cannot delete user who created tasks |
| task_activity.task_id → tasks.id | CASCADE | Delete activity when task is deleted |
| task_activity.project_id → projects.id | CASCADE | Delete activity when project is deleted |
| task_activity.actor_id → users.id | SET NULL | Activity survives, actor becomes anonymous |

### Indexes

| Table | Index | Column(s) | Purpose |
|-------|-------|-----------|---------|
| users | idx_users_email | email | Fast login lookup |
| projects | idx_projects_owner_id | owner_id | Fast "my projects" query |
| project_members | idx_pm_project_id | project_id | Fast member list per project |
| project_members | idx_pm_user_id | user_id | Fast "my projects" query |
| tasks | idx_tasks_project_id | project_id | Fast task list per project |
| tasks | idx_tasks_assignee_id | assignee_id | Fast "my tasks" query |
| tasks | idx_tasks_status | status | Fast filter by status |
| tasks | idx_tasks_priority | priority | Fast filter by priority |
| task_activity | idx_activity_project_id | project_id | Fast activity per project |
| task_activity | idx_activity_task_id | task_id | Fast activity per task |
| task_activity | idx_activity_occurred_at | occurred_at DESC | Chronological sort |
| task_activity | idx_activity_project_time | (project_id, occurred_at DESC) | Combined fast query |

---

## 2. Module Structure

```
src/
├── config/                    # App configuration (loaded once at startup)
│   ├── env.ts                 # Zod validation of .env → typed export
│   ├── databases.ts           # PostgreSQL Pool + connection check
│   └── redis.ts               # Redis clients (general + BullMQ)
│
├── plugins/                   # Fastify plugins (extend the app instance)
│   ├── jwt.ts                 # Registers @fastify/jwt with secret
│   ├── cache.ts               # withCache<T>(key, ttl, fetchFn) helper
│   └── rateLimitHelper.ts     # Sliding window rate limit algorithm
│
├── middleware/                 # Request-level logic (runs before handlers)
│   ├── authenticate.ts        # Verifies JWT token, sets request.user
│   ├── rateLimit.ts           # Global rate limit (10 req/min)
│   └── perRouteRateLimit.ts   # Per-route rate limit factory
│
├── modules/                   # Feature-based modules
│   ├── auth/                  # Authentication module
│   │   ├── auth.routes.ts     # URL definitions (GET/POST paths)
│   │   ├── auth.controller.ts # Input validation → call service → respond
│   │   ├── auth.service.ts    # Business logic (hash, sign JWT)
│   │   ├── auth.repository.ts # SQL queries (findUser, createUser)
│   │   ├── auth.schema.ts     # Zod schemas (registerSchema, loginSchema)
│   │   └── auth.type.ts       # TypeScript types inferred from Zod
│   │
│   ├── projects/              # Projects module (same structure)
│   │   ├── project.routes.ts
│   │   ├── project.controller.ts
│   │   ├── project.service.ts
│   │   ├── project.repository.ts
│   │   ├── project.schema.ts
│   │   └── project.types.ts
│   │
│   ├── members/               # Members module (same structure)
│   │   ├── member.routes.ts
│   │   ├── member.controller.ts
│   │   ├── member.service.ts
│   │   ├── member.repository.ts
│   │   ├── member.schema.ts
│   │   └── member.types.ts
│   │
│   └── tasks/                 # Tasks module (same structure)
│       ├── task.routes.ts
│       ├── task.controller.ts
│       ├── task.service.ts
│       ├── task.repository.ts
│       ├── task.schema.ts
│       └── task.type.ts
│
├── db/                        # Database layer
│   ├── migrate.ts             # Migration runner (reads .sql files)
│   ├── migrations/            # SQL migration files (numbered)
│   │   ├── 001_create_users.sql
│   │   ├── 002_create_projects.sql
│   │   ├── 003_create_project_members.sql
│   │   ├── 004_create_tasks.sql
│   │   └── 005_task_activity_logs.sql
│   └── queries/               # Shared query helpers
│       └── members.ts         # getUserProjectRole() — used by multiple modules
│
├── queues/                    # BullMQ queue definitions
│   ├── notification.queue.ts  # Email queue (5 retries, 2s backoff)
│   ├── activity.queue.ts      # Audit log queue (8 retries, 500ms backoff)
│   ├── scheduler.queue.ts     # Due reminder queue (3 retries, 5s backoff)
│   ├── report.queue.ts        # CSV report queue (3 retries, 10s backoff)
│   ├── dlq.queue.ts           # Dead Letter Queue (failed jobs)
│   ├── config/                # Shared queue defaults
│   │   └── defaults.ts
│   ├── types/                 # Typed job payloads
│   │   └── jobs.ts
│   └── index.ts               # Central export
│
├── workers/                   # Background job processors (separate process)
│   ├── notification.worker.ts # Picks up email jobs
│   ├── activity.worker.ts     # Picks up audit log jobs
│   ├── schedular.worker.ts    # Picks up delayed reminder jobs
│   ├── report.worker.ts       # Picks up report generation jobs
│   ├── processors/            # Actual job logic
│   │   ├── notification.processor.ts
│   │   ├── activity.processor.ts
│   │   ├── schedular.processor.ts
│   │   └── report.processor.ts
│   ├── shared/                # Shared worker utilities
│   │   └── dlq-handler.ts     # Forwards exhausted jobs to DLQ
│   └── index.ts               # Worker bootstrap + graceful shutdown
│
├── services/                  # External service wrappers
│   └── email/
│       ├── resend.ts          # Resend API wrapper
│       └── templates/         # Email HTML templates
│           ├── base.ts        # Shared layout components
│           └── notifications.ts # Per-notification templates
│
├── admin/                     # Dev tools
│   └── bullboard.ts          # Queue monitoring dashboard
│
├── app.ts                     # Fastify app builder (plugins + routes)
└── index.ts                   # Server entrypoint (DB check → listen)
```

### File Responsibility Rules

| File | Can Do | Cannot Do |
|------|--------|-----------|
| **Routes** | Define URL, HTTP method, middleware, call controller | Access database, contain business logic |
| **Controller** | Validate input (Zod), call service, format HTTP response | Direct SQL queries, permission checks |
| **Service** | Business logic, permission checks, cache read/write, enqueue jobs | Direct HTTP responses, raw SQL |
| **Repository** | SQL queries, return data | Permission checks, HTTP concepts |
| **Schema** | Zod validation rules | Any runtime logic |
| **Types** | TypeScript type definitions | Any runtime logic |

---

## 3. API Contract

### Request/Response Format

**Success Response:**
```json
// 200 OK or 201 Created
{
  "id": "uuid",
  "name": "Project Name",
  "created_at": "2026-04-19T10:00:00Z"
}
```

**Error Response:**
```json
// 400, 401, 403, 404, 409, 429, 500
{
  "error": "Human-readable error message"
}
```

**Rate Limit Response:**
```json
// 429 Too Many Requests
{
  "error": "Too many requests",
  "message": "Rate limit exceeded. Try again in 30 seconds.",
  "retryAfter": 30
}
```

**Health Check Response:**
```json
// 200 OK or 503 Service Unavailable
{
  "status": "ok",
  "database": "ok",
  "redis": "ok"
}
```

### Endpoint Details

#### POST /api/auth/register
```json
// Request
{
  "name": "John Doe",
  "email": "john@example.com",
  "password": "secure123"
}

// Response 201
{
  "token": "eyJhbGciOiJIUzI1NiIs..."
}

// Response 409 (email exists)
{
  "error": "Email already in use"
}
```

#### POST /api/v1/projects
```json
// Request
{
  "name": "My Project",
  "description": "A project description"
}

// Response 201
{
  "id": "uuid",
  "name": "My Project",
  "description": "A project description",
  "owner_id": "uuid",
  "created_at": "2026-04-19T10:00:00Z"
}
```

#### GET /api/v1/projects/:id/tasks?status=pending&priority=high&limit=20&offset=0
```json
// Response 200
[
  {
    "id": "uuid",
    "title": "Fix login bug",
    "status": "pending",
    "priority": "high",
    "assignee_id": "uuid",
    "assignee_name": "John Doe",
    "creator_id": "uuid",
    "creator_name": "Jane Smith",
    "due_date": "2026-04-25T00:00:00Z",
    "created_at": "2026-04-19T10:00:00Z"
  }
]
```

---

## 4. Authentication Flow

```
┌──────────┐     POST /api/auth/register      ┌──────────┐
│  Client  │ ──────────────────────────────→   │  Server  │
└──────────┘                                   └────┬─────┘
                                                    │
                                               1. Validate input (Zod)
                                                    │
                                               2. Check email unique
                                                    │
                                               3. Hash password (bcrypt, 12 rounds)
                                                    │
                                               4. INSERT INTO users
                                                    │
                                               5. Sign JWT { sub: id, email }
                                                    │
┌──────────┐     201 { token }                ┌────▼─────┐
│  Client  │ ←──────────────────────────────  │  Server  │
└────┬─────┘                                  └──────────┘
     │
     │ Store token (localStorage / memory)
     │
     │ Every subsequent request:
     │ Authorization: Bearer <token>
     │
┌────▼─────┐     GET /api/auth/me             ┌──────────┐
│  Client  │ ──────────────────────────────→   │  Server  │
└──────────┘                                   └────┬─────┘
                                                    │
                                               1. Rate limit check
                                                    │
                                               2. JWT middleware:
                                                  a. Extract token from header
                                                  b. Verify signature with JWT_SECRET
                                                  c. Decode payload { sub, email }
                                                  d. Set request.user = payload
                                                    │
                                               3. Controller calls service
                                                    │
                                               4. Service queries user by ID
                                                    │
┌──────────┐     200 { id, name, email }      ┌────▼─────┐
│  Client  │ ←──────────────────────────────  │  Server  │
└──────────┘                                  └──────────┘
```

---

## 5. Authorization Model

### Permission Matrix

| Action | Who Can Do It | How It's Checked |
|--------|--------------|------------------|
| Register / Login | Anyone | No auth required |
| Create project | Any logged-in user | JWT required |
| View project | Project members only | `getUserProjectRole()` returns non-null |
| Update project | Owner only | `membership.owner_id === userId` |
| Delete project | Owner only | `membership.owner_id === userId` |
| List members | Any project member | `getUserProjectRole()` returns non-null |
| Add member | Owner only | `membership.owner_id === userId` |
| Remove member | Owner only | `membership.owner_id === userId` |
| View tasks | Any project member | `getUserProjectRole()` returns non-null |
| Create tasks | Any project member | `getUserProjectRole()` returns non-null |
| Update task | Creator, assignee, or owner | `task.creator_id === userId OR task.assignee_id === userId OR membership.owner_id === userId` |
| Delete task | Creator or owner | `task.creator_id === userId OR membership.owner_id === userId` |
| View my tasks | Any logged-in user | JWT required (no project check) |
| View task activity | Any project member | `getUserProjectRole()` returns non-null |

### The 404 vs 403 Rule

```
Non-member tries to access /api/v1/projects/abc/tasks

❌ WRONG: Return 403 Forbidden
   → Reveals that project "abc" exists
   → Attacker can enumerate project IDs

✅ CORRECT: Return 404 Not Found
   → Same response whether project exists or not
   → Attacker learns nothing
```

---

## 6. Caching Strategy

### Cache Key Design

```
cache:user:{userId}                    → User profile
cache:projects:{userId}                → User's project list
cache:project:{projectId}:{userId}     → Single project
cache:tasks:project:{projectId}:...    → Task list (with filter suffix)
cache:task:{taskId}                    → Single task
cache:tasks:my:{userId}               → User's assigned tasks
cache:task:{taskId}:activity           → Task activity log
cache:members:{projectId}              → Project member list
```

### Cache Lifecycle

```
READ (Cache Hit):
  Client → Service → Redis GET(key) → Found → Return cached data
                                        ↓
                                  (Cache Miss)
                                  Redis GET(key) → Not found
                                        ↓
                                  Service → Repository → PostgreSQL
                                        ↓
                                  Redis SET(key, data, EX, 60)
                                  Return fresh data

WRITE (Cache Invalidation):
  Client → Service → Repository → PostgreSQL (UPDATE/INSERT/DELETE)
                                        ↓
                                  Redis DEL(related keys)
                                  Return updated data

FAIL (Redis Down):
  Client → Service → Redis GET(key) → Error
                                        ↓
                                  console.error (log, don't crash)
                                  Service → Repository → PostgreSQL
                                  Return fresh data (no cache)
```

### TTL Rules

| Cache Type | TTL | Why |
|-----------|-----|-----|
| User profile | 60s | Changes rarely, safe to cache |
| Project list | 60s | Changes on create/update/delete |
| Task list | 60s | Changes on create/update/delete |
| Single task | 60s | Changes on update |
| Activity log | 60s | Append-only, changes on new actions |

### Invalidation Triggers

| Event | Keys Invalidated |
|-------|------------------|
| Create project | `cache:projects:{userId}` |
| Update project | `cache:projects:{userId}`, `cache:project:{id}:{userId}` |
| Delete project | `cache:projects:{userId}`, `cache:project:{id}:{userId}` |
| Create task | `cache:tasks:project:{projectId}`, `cache:tasks:my:{assigneeId}` |
| Update task | `cache:task:{taskId}`, `cache:tasks:project:{projectId}`, `cache:task:{taskId}:activity`, `cache:tasks:my:{oldAssignee}`, `cache:tasks:my:{newAssignee}` |
| Delete task | `cache:task:{taskId}`, `cache:tasks:project:{projectId}`, `cache:task:{taskId}:activity`, `cache:tasks:my:{assigneeId}` |
| Add member | `cache:members:{projectId}` |
| Remove member | `cache:members:{projectId}` |

---

## 7. Queue Architecture (BullMQ)

### Queue Configuration

```
┌─────────────────────────────────────────────────────────────┐
│                      BULLMQ QUEUES                          │
│                                                             │
│  ┌─────────────────┐  Concurrency: 10                      │
│  │  notifications   │  Attempts: 5                          │
│  │                  │  Backoff: exponential, 2s base        │
│  │  (Email delivery)│  Rate limit: 20/sec                   │
│  └────────┬────────┘                                       │
│           │                                                │
│  ┌────────▼────────┐  Concurrency: 50                      │
│  │    activity      │  Attempts: 8                          │
│  │                  │  Backoff: exponential, 500ms base     │
│  │  (Audit logging) │                                       │
│  └────────┬────────┘                                       │
│           │                                                │
│  ┌────────▼────────┐  Concurrency: 5                       │
│  │   scheduler      │  Attempts: 3                          │
│  │                  │  Backoff: exponential, 5s base        │
│  │ (Due reminders)  │  Delayed jobs (24h before due)       │
│  └────────┬────────┘                                       │
│           │                                                │
│  ┌────────▼────────┐  Concurrency: 2                       │
│  │    reports       │  Attempts: 3                          │
│  │                  │  Backoff: exponential, 10s base       │
│  │ (CSV generation) │  Heavy CPU work                      │
│  └────────┬────────┘                                       │
│           │                                                │
│  ┌────────▼────────┐  Max: 50 completed, 30 day failed     │
│  │  failed-jobs     │  Attempts: 1 (no auto-retry)         │
│  │  (Dead Letter)   │  For manual inspection                │
│  └─────────────────┘                                       │
└─────────────────────────────────────────────────────────────┘
```

### Job Lifecycle

```
Service Layer (API Process):
  queue.add('job-name', data, { jobId: 'unique-id' })
       │
       ▼
Redis (Queue Storage):
  LPUSH queue:waiting → Job stored as JSON
       │
       ▼
Worker Process:
  Worker.fetchNext() → Reads from Redis
       │
       ├──→ Success: Job marked complete, removed from Redis
       │
       └──→ Failure: Retry with exponential backoff
                    │
                    ├── Attempts remaining → Re-queue with delay
                    │
                    └── Attempts exhausted → Forward to DLQ
```

### Idempotency

Every job has a unique `jobId`:
```typescript
await notificationQueue.add('task-assigned', data, {
  jobId: `task-assigned:${taskId}:${assigneeId}`  // Unique!
});
```

If the same job is added twice (e.g., due to network retry), BullMQ ignores the duplicate because the `jobId` already exists.

### Scheduler Pattern

The scheduler doesn't send emails directly. It enqueues notification jobs:

```
1. User creates task with due date "2026-04-25"
2. Service calculates delay: April 25 - 24 hours - now
3. Scheduler queue adds job with delay:
   { jobId: 'due-reminder:taskId', delay: 86400000 }
4. 24 hours later, scheduler worker fires
5. Scheduler worker enqueues notification job (immediate)
6. Notification worker sends email

Why? If Resend is down when scheduler fires:
- Scheduler job succeeds (it just enqueued)
- Notification job handles its own retries independently
```

---

## 8. Error Handling Strategy

### Error Types

| Error | HTTP Status | When |
|-------|------------|------|
| `INVALID_INPUT` | 400 | Zod validation fails |
| `UNAUTHORIZED` | 401 | Invalid or missing JWT |
| `FORBIDDEN` | 403 | User is project member but not owner |
| `NOT_FOUND` | 404 | Resource doesn't exist OR user isn't member |
| `EMAIL_EXISTS` | 409 | Registration with existing email |
| `ALREADY_MEMBER` | 409 | Adding user who is already a member |
| `RATE_LIMITED` | 429 | Too many requests |
| `INTERNAL_ERROR` | 500 | Unexpected server error |

### Error Flow in Controller

```typescript
try {
  const result = await authService.register(request.server, data);
  return reply.status(201).send({ token: result.token });
} catch (error: any) {
  switch (error.message) {
    case "EMAIL_EXISTS":
      return reply.status(409).send({ error: "Email already in use" });
    case "CREATE_FAILED":
      return reply.status(500).send({ error: "Failed to create user" });
    default:
      return reply.status(500).send({ error: "Internal Server Error" });
  }
}
```

### Error Flow in Service

```typescript
// Service throws typed errors, doesn't handle HTTP
export async function register(fastify: any, data: any) {
  const existing = await authRepository.findUserByEmail(data.email);
  if (existing) throw new Error("EMAIL_EXISTS");  // Controller maps to 409

  const passwordHash = await bcrypt.hash(data.password, 12);
  const user = await authRepository.createUser(data.name, data.email, passwordHash);
  if (!user) throw new Error("CREATE_FAILED");  // Controller maps to 500

  const token = fastify.jwt.sign({ sub: user.id, email: user.email });
  return { user, token };
}
```

---

## 9. Rate Limiting Strategy

### Sliding Window Algorithm

```
Request arrives at 10:00:05
  │
  ├── Store timestamp in sorted set: ZADD ratelimit:user123 10:00:05
  │
  ├── Remove entries older than window: ZREMRANGEBYSCORE ratelimit:user123 0 (now - 60s)
  │
  ├── Count entries: ZCARD ratelimit:user123
  │
  ├── If count > limit:
  │     Return 429 + Retry-After header
  │
  └── If count <= limit:
        Allow request
        Set headers: X-RateLimit-Limit, X-RateLimit-Remaining
```

### Per-Route Limits

| Route | Limit | Window | Why |
|-------|-------|--------|-----|
| Global (all routes) | 10 req | 60 sec | General abuse protection |
| POST /api/auth/register | 10 req | 900 sec (15 min) | Prevent mass registration |
| POST /api/auth/login | 10 req | 900 sec (15 min) | Prevent brute force |

---

## 10. Migration Strategy

### How It Works

```
1. npm run migrate
2. Connect to PostgreSQL
3. BEGIN transaction
4. CREATE TABLE _migrations (if not exists)
5. Read all .sql files from src/db/migrations/ (sorted alphabetically)
6. For each file:
   a. Check if name exists in _migrations table
   b. If not → execute SQL → insert name into _migrations
   c. If yes → skip (already applied)
7. COMMIT transaction
8. Release connection
```

### File Naming Convention

```
001_create_users.sql          ← First migration
002_create_projects.sql       ← Second migration
003_create_project_members.sql
004_create_tasks.sql
005_task_activity_logs.sql
```

Numbered prefix ensures order. The runner sorts alphabetically.

### Rollback Strategy

```
If any migration fails:
  1. ROLLBACK entire transaction
  2. No partial state — all or nothing
  3. Fix the SQL file
  4. Run migrate again
```

### Production Safety

- Migrations run automatically in Docker entrypoint
- `wait-for-pg.sh` ensures PostgreSQL is ready before migrating
- Idempotent SQL (`IF NOT EXISTS`) — safe to run multiple times
