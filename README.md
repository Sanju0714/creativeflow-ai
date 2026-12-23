# CreativeFlow AI

An image-first conversational creative workspace built for the **GoStudio.ai Product Engineering Internship assignment** using the fal Agent SDK.

## Live application

## Project Links

- [Live Application – CreativeFlow AI](https://creativeflow-ai-one.vercel.app)
- [GitHub Repository](https://github.com/Sanju0714/creativeflow-ai)
- [Demo Video](https://drive.google.com/file/d/1hsvznNMBjHpHwUlo6mbgESyU2MKmW-bB/view?usp=sharing)
- [One-Page Project Write-up](https://drive.google.com/file/d/1Jq21cWqqXYZG6-LkoUXGeyf7lIZbxBpl/view?usp=sharing)

Reviewer credentials are shared privately with the evaluators.

## Problem and solution

AI image tools often require users to understand prompts, model settings and generation parameters. CreativeFlow lets users express their ideas in conversation, clarify creative requirements, review generation requests and refine outputs without starting over.

## Version 1 — Implemented

- Natural-language image generation and conversational refinement using the fal Agent SDK.
- Image uploads for editing (JPEG, PNG and WebP, up to 3 MB).
- Compact model selector with Auto and six supported models.
- Interactive clarification and approve/reject cards.
- Execution status updates through polling.
- Creative Brief Builder that constructs editable prompts locally.
- Image previews, downloads and an Images gallery.
- Guest demo, email-based signup/login and account-specific saved chat history.
- Persistent image archival using private Vercel Blob storage.
- Responsive interface with light and dark themes.

### Models

| Task | Model ID |
|---|---|
| Generation | `fal-ai/flux/schnell` |
| Generation | `fal-ai/flux/dev` |
| Generation | `google/nano-banana-2.1` |
| Generation | `openai/gpt-image-2` |
| Editing | `google/nano-banana-2.1/edit` |
| Editing | `openai/gpt-image-2/edit` |

Auto lets the Agent select a model. Explicit generation selection is sent through SDK generation preferences; editing selection is communicated as a model preference in the Agent instruction.

### Execution modes

- **Guest demo:** Predefined mock media, no fal API requests.
- **Mock Mode:** Signed-in users can try simulated workflows and save their chats without using fal credits.
- **Live Mode:** Authorized reviewers can generate and edit real images when the server enables Live Mode and the fal key has Agent access.

## Version 2 — Future improvements

- Video and additional media generation when supported model access is available.
- Search, favorites, projects and improved gallery organization.
- Background jobs, retries, storage lifecycle management and notifications.
- Detailed usage and cost analytics.
- Team workspaces and collaboration.

Version 1 deliberately prioritizes a usable image workflow over partially implemented media features.

## Technology stack and architecture

| Technology | Purpose |
|---|---|
| Next.js, React, TypeScript | Full-stack application and interface |
| Tailwind CSS | Responsive styling and themes |
| fal Agent SDK | AI generation, editing, clarification and approval |
| Upstash Redis | Accounts, chat history, execution state and rate limits |
| Vercel Blob | Private storage for uploaded and generated images |
| Vercel | Deployment |

```mermaid
flowchart LR
    U[User] --> UI[CreativeFlow workspace]
    UI --> API[Next.js API routes]
    API --> R[(Upstash Redis)]
    API --> M{Execution mode}
    M -->|Mock| S[Mock agent]
    M -->|Live| F[fal Agent SDK]
    F --> API
    S --> API
    API --> B[(Private Vercel Blob)]
    B --> API
    API --> UI
```

The server creates Agent responses, retrieves execution updates, submits clarification or approval answers, preserves active conversation context and extracts image artifacts. Authentication, account ownership checks and request limits help protect paid generation and saved data.

## Run locally

Requires Node.js, npm, Upstash Redis and a private Vercel Blob store. Live Mode additionally requires a fal API key with Agent permissions.

```bash
git clone https://github.com/Sanju0714/creativeflow-ai.git
cd creativeflow-ai
npm ci
```

Copy `.env.example` to `.env.local` and configure:

```env
AGENT_MODE=mock
FAL_KEY=
AUTH_EMAIL=demo@gostudio.ai
AUTH_PASSWORD_HASH=
AUTH_SESSION_SECRET=
UPSTASH_REDIS_REST_URL=
UPSTASH_REDIS_REST_TOKEN=
BLOB_READ_WRITE_TOKEN=
```

Generate a random session secret:

```bash
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

Generate a compatible password hash in a private terminal:

```bash
node -e "const c=require('node:crypto');const r=require('node:readline').createInterface({input:process.stdin,output:process.stdout});r.question('Choose a password: ',p=>{const s=c.randomBytes(16).toString('hex');console.log(s+':'+c.scryptSync(p,s,64).toString('hex'));r.close()})"
```

Set the resulting values, then run:

```bash
npm run dev
```

Open http://localhost:3000. Set `AGENT_MODE=live` and provide a valid fal key only when live access is needed. Never commit real credentials or `.env.local`.

## Validation

```bash
npx tsc --noEmit
npm run lint
npm run build
```

The latest local TypeScript, lint and production build checks passed. Mock image/history restoration, account isolation and real image generation/refinement have been tested. Hosted archival of newly generated live images should be verified before claiming it has been tested.

## Current limitations

- Image-only scope; mock responses use predefined media.
- Live requests depend on fal permissions, service availability and credits.
- Saved transcripts are read-only; active conversations support follow-up editing.
- Only successfully archived images can be restored from private storage.
- Request-count limits help conserve credits but are not monetary spending caps.

## Author

**Sanjana Gorli** — Final-year B.Tech, Computer Science and Engineering.
