# CreativeFlow AI

### Conversational AI Creative Workspace

CreativeFlow AI is a conversational creative agent that enables users to generate and refine images using natural language. Built with the fal Agent SDK, it transforms creative ideas into visual outputs through an interactive workflow involving clarification, user approval, generation, and iterative refinement.

The application was developed as part of the GoStudio.ai Product Engineering Internship assignment.

---

## 1. Problem Statement

Traditional AI image generation tools often require users to understand prompt engineering, model selection, and generation parameters.

Users may struggle to:

- Translate creative ideas into effective prompts.
- Provide sufficient context for image generation.
- Refine generated images without starting from scratch.
- Understand what the AI is doing during execution.
- Maintain control over generation requests and associated costs.

CreativeFlow AI addresses these challenges through a conversational, guided, and user-controlled creative experience.

## 2. Solution

CreativeFlow AI provides a unified workspace where users can describe their ideas, clarify creative requirements, approve generation requests, view generated images, and refine them through follow-up conversations.

Instead of exposing complex model parameters, the application focuses on creative intent and simplifies the interaction between the user and the underlying AI agent.

## 3. Key Features

### Conversational Image Generation

- Generate images using natural language prompts.
- Integrate with the fal Agent SDK for actual AI execution.
- Display generated images directly within the conversation.
- Open and download generated images.

### Conversational Image Refinement

- Modify previously generated images through follow-up instructions.
- Maintain agent conversation continuity.
- Refine visual attributes such as colour, style, lighting, and composition.

### Interactive Clarification

- Collect additional information when creative requirements are ambiguous.
- Support single-choice, multiple-choice, and free-text responses.
- Present structured clarification cards within the conversation.

### Human-in-the-Loop Approval

- Present generation approval requests before execution.
- Allow users to approve or reject requests.
- Provide greater control over creative decisions and resource consumption.

### Execution Status and Progress

- Display queued, running, waiting-for-input, completed, and failed states.
- Retrieve execution updates through polling.
- Handle execution errors and interrupted workflows.

### Creative Brief Builder

An additional user-focused feature designed to help users who are unfamiliar with prompt engineering.

Users can construct structured creative prompts by selecting or describing:

- Creative purpose
- Subject
- Visual style
- Lighting
- Background
- Aspect ratio

The generated prompt is inserted into the chat composer, allowing users to review and modify it before submission.

The builder operates locally and does not require an additional AI API request.

### Images Gallery

- Dedicated Images workspace accessible from the sidebar.
- Automatically collects generated and refined images from current-session conversations.
- Displays the newest images first, with conversation details and Mock Preview labels where applicable.
- Open, Download and View Chat actions provide access to existing outputs and their source conversations.
- Browsing the gallery does not initiate additional AI generation requests.
- Gallery history is session-based and clears on browser reload.

### Responsive Creative Workspace

- Olive & Ivory visual identity with Light and Dark Mode.
- Light Mode by default, with theme preference stored locally across reloads.
- Compact desktop workspace with accessible theme controls.
- Conversation sidebar.
- Responsive desktop and mobile layouts.
- Integrated image previews.
- Copyable assistant responses.
- Clear Mock and Live Mode indicators.

## 4. Technology Stack

| Technology | Purpose |
|---|---|
| Next.js | Application framework and server-side API routes |
| React | Interactive user interface |
| TypeScript | Type-safe application development |
| Tailwind CSS | Responsive styling |
| fal Agent SDK | Conversational AI agent integration |
| Upstash Redis | Shared execution state, ownership validation, and rate limiting |
| Node.js Crypto | Password verification and signed session management |
| Git and GitHub | Version control and source code management |
| Vercel | Application hosting and deployment |

## 5. System Architecture

```mermaid
flowchart TD
    A[User] --> B[CreativeFlow AI Workspace]
    B --> C[Chat Interface]
    B --> D[Creative Brief Builder]
    D --> C
    B --> O[Images Gallery]
    B --> P[Theme Preference]
    N --> O

    C --> E[Next.js API Routes]
    E --> F[Authentication and Authorization]
    F --> G[Rate Limiting and Input Validation]
    G --> H{Execution Mode}

    H -->|Mock| I[Mock Agent]
    H -->|Live| J[fal Agent SDK]

    J --> K[AI Image Generation and Editing]
    I --> L[Execution Response]
    K --> L

    F <--> M[(Upstash Redis)]
    G <--> M
    I <--> M
    L <--> M

    L --> N[Status and Pending Inputs]
    N --> B
```

### Architecture Overview

The frontend manages conversations, creative prompts, interactive input cards, media presentation, theme preferences, and a session-based Images gallery. The gallery derives its entries from existing conversation media rather than initiating new generation requests.

Next.js server-side API routes handle authentication, request validation, execution orchestration, and communication with the fal Agent SDK.

Upstash Redis supports shared execution state, conversation ownership, pending-input validation, and rate limiting across server instances.

Sensitive credentials remain on the server and are not intentionally exposed to the client.
### Architecture Diagram

![CreativeFlow AI System Architecture](https://github.com/user-attachments/assets/63db2594-3654-4875-9ace-0ae1eb1e4c4e)


## 6. Agent Execution Workflow

1. The user submits a creative prompt.
2. The server validates the session and incoming request.
3. The application checks applicable rate limits.
4. The request is forwarded to the configured agent.
5. The agent may request clarification or generation approval.
6. The user provides the requested input.
7. The agent continues execution.
8. The application retrieves execution status and available media.
9. The generated image is displayed within the conversation.
10. The user can continue refining the image through follow-up instructions.

## 7. fal Agent SDK Integration

CreativeFlow AI uses the fal Agent SDK to manage conversational creative workflows.

The integration includes:

- Creating agent responses.
- Retrieving execution status.
- Maintaining agent conversation identifiers.
- Processing clarification requests.
- Processing approval and rejection decisions.
- Extracting generated image artifacts.
- Handling execution failures and incomplete responses.

The default text-to-image configuration uses FLUX Schnell, with generation review enabled and a preference for producing one image per generation request.

Image generation and conversational image editing were successfully tested locally using the Live Mode integration on 16 December 2026. See the current limitations for the subsequent authentication issue.

## 8. Execution Modes

CreativeFlow AI supports two execution modes.

### Mock Mode

Mock Mode enables development, testing, and demonstration without consuming fal API credits.

It simulates:

- Image generation
- Image refinement
- Clarification requests
- Approval and rejection
- Execution progress
- Failure scenarios

Mock Mode displays predefined sample media rather than newly generated AI images.

### Live Mode

Live Mode connects the application to the fal Agent SDK for actual creative execution.

It supports:

- Real AI image generation
- Conversational image editing
- Agent-driven clarification and approval handling
- Execution status retrieval
- Generated image artifact extraction

Live Mode requires a valid fal API key with appropriate Agent permissions.

## 9. Project Structure

```text
creativeflow-ai/
│
├── app/
│   ├── api/
│   │   ├── auth/
│   │   │   ├── login/
│   │   │   ├── logout/
│   │   │   └── session/
│   │   ├── chat/
│   │   │   ├── answer/
│   │   │   ├── status/
│   │   │   └── route.ts
│   │   └── config/
│   ├── login/
│   ├── globals.css
│   ├── icon.svg
│   ├── layout.tsx
│   └── page.tsx
│
├── components/
│   ├── AgentInputCard.tsx
│   ├── ChatInput.tsx
│   ├── ChatMessage.tsx
│   ├── CreativeBriefBuilder.tsx
│   ├── ImageGallery.tsx
│   ├── MediaPreview.tsx
│   ├── Sidebar.tsx
│   ├── ThemeProvider.tsx
│   └── ThemeToggle.tsx
│
├── lib/
│   ├── api-auth.ts
│   ├── auth.ts
│   ├── conversation-security.ts
│   ├── fal-agent.ts
│   ├── input-security.ts
│   ├── mock-agent.ts
│   ├── rate-limit.ts
│   ├── redis.ts
│   └── types.ts
│
├── public/
│   └── mock/
│
├── tests/
│   ├── test-assistant-text.ts
│   ├── test-rate-limit.ts
│   └── test-redis.ts
│
├── .env.example
├── .gitignore
├── next.config.ts
├── package.json
├── package-lock.json
├── tsconfig.json
└── README.md
```

## 10. Getting Started

### Prerequisites

- Node.js compatible with the installed Next.js version
- npm
- Git
- Upstash Redis database
- fal API key with Agent permissions for Live Mode

The application was developed using Node.js v24.

### Step 1: Clone the Repository

```bash
git clone https://github.com/Sanju0714/creativeflow-ai.git
cd creativeflow-ai
```

### Step 2: Install Dependencies

```bash
npm ci
```

### Step 3: Configure Environment Variables

Create a `.env.local` file using `.env.example` as a reference.

For Windows PowerShell:

```powershell
Copy-Item .env.example .env.local
```

For macOS or Linux:

```bash
cp .env.example .env.local
```

Configure the following environment variables.

| Variable | Description |
|---|---|
| FAL_KEY | Server-side fal API key with Agent permissions |
| AGENT_MODE | Execution mode: mock or live |
| AUTH_USERNAME | Authorized workspace username |
| AUTH_PASSWORD_HASH | Salted scrypt password hash |
| AUTH_SESSION_SECRET | Secret used to sign session tokens |
| UPSTASH_REDIS_REST_URL | Upstash Redis REST endpoint |
| UPSTASH_REDIS_REST_TOKEN | Upstash Redis authentication token |

Recommended initial configuration:

```env
FAL_KEY=
AGENT_MODE=mock
AUTH_USERNAME=creativeflow-reviewer
AUTH_PASSWORD_HASH=
AUTH_SESSION_SECRET=
UPSTASH_REDIS_REST_URL=
UPSTASH_REDIS_REST_TOKEN=
```

Mock Mode does not require a fal API key, but authentication and Redis configuration are still required.

### Step 4: Generate Authentication Configuration

Generate a random session secret:

```bash
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

Use the generated value for `AUTH_SESSION_SECRET`.

To generate a compatible password hash, run:

```bash
node -e "const c=require('node:crypto');const r=require('node:readline').createInterface({input:process.stdin,output:process.stdout});r.question('Choose a password: ',p=>{const s=c.randomBytes(16).toString('hex');console.log(s+':'+c.scryptSync(p,s,64).toString('hex'));r.close()})"
```

Enter a strong password in a private terminal. The input may be visible while typing.

Copy the resulting `salt:hash` value into `AUTH_PASSWORD_HASH`.

Keep the original password securely for logging into the application.

Never commit `.env.local`, API keys, passwords, session secrets, or Redis credentials to GitHub.

### Step 5: Start the Development Server

```bash
npm run dev
```

Open:

http://localhost:3000

Log in using the configured username and password.

### Step 6: Enable Live Mode

After configuring a valid fal API key, update:

```env
AGENT_MODE=live
```

Restart the application.

Live requests may consume API credits. Use Mock Mode for routine development and testing.

### Production Build

```bash
npm run build
npm run start
```

## 11. API Endpoints

| Method | Endpoint | Purpose |
|---|---|---|
| POST | /api/auth/login | Authenticate the user |
| POST | /api/auth/logout | Clear the session cookie |
| GET | /api/auth/session | Retrieve authentication status |
| GET | /api/config | Retrieve application execution mode |
| POST | /api/chat | Submit a creative request |
| POST | /api/chat/answer | Submit clarification or approval responses |
| POST | /api/chat/status | Retrieve execution status |

Chat, answer, and status endpoints require authentication.

## 12. Security and Resource Protection

Security was treated as an important part of preparing the prototype for deployment.

Implemented protections include:

- Password-based authentication.
- Salted scrypt password hashing.
- Signed, time-limited session tokens.
- HTTP-only session cookies.
- Secure cookies in production.
- SameSite cookie protection.
- Server-side authentication for agent endpoints.
- Request origin validation.
- Conversation and response ownership validation.
- Input validation.
- Duplicate pending-input submission protection.
- Redis-backed rate limiting.
- Server-side environment variable management.
- Live Mode usage restrictions.

### Rate Limiting

| Operation | Configured Limit |
|---|---|
| Login attempts | 5 per 5 minutes |
| Chat requests | 10 per minute |
| Answer requests | 10 per minute |
| Status requests | 60 per minute |
| Live chat requests | 10 per 24-hour window |
| Live generation approvals | 5 per 24-hour window |

Live usage limits are designed to reduce unintended API consumption.

These are request-count limits rather than guaranteed monetary spending caps.

## 13. Example Use Cases

### Product Photography

Generate product visuals for e-commerce listings, advertisements, or marketing campaigns.

Example prompt:

> Generate one square image of a white ceramic coffee mug on a wooden table with natural lighting and a minimal background.

Follow-up refinement:

> Change the mug colour to matte teal blue while preserving the composition, background, and lighting.

### Social Media Content

Create promotional artwork, campaign visuals, and social media posters using conversational instructions.

### Creative Exploration

Explore different visual styles, lighting conditions, backgrounds, and compositions without requiring advanced prompt engineering knowledge.

### Guided Prompt Creation

Use the Creative Brief Builder to transform a basic creative idea into a structured prompt before sending it to the agent.

## 14. Testing and Validation

The application has been tested through manual workflows and automated checks.

### Live Integration Testing

- Successful AI image generation.
- Successful conversational image editing.
- Generation approval handling.
- Image artifact extraction and display.

### Mock Workflow Testing

- Image generation and refinement simulation.
- Prompt-specific clarification.
- Approval and rejection workflows.
- Execution progress.
- Failure handling.

### UI Regression Testing (22 December 2026)

- Light and Dark Mode and theme persistence across reloads.
- Empty and populated Images gallery.
- Multiple gallery entries after simulated image refinement.
- Gallery navigation, opening and downloading mock media.
- Creative Brief Builder prompt insertion without automatic submission.
- Clarification and approval workflow in the updated interface.
- Compact desktop layout.

TypeScript, ESLint and the production build passed on 22 December 2026; all 12 static pages were generated successfully. These UI tests used Mock Mode. Final mobile and hosted regression testing remain pending.

### Security Testing

- Unauthorized API request rejection.
- Invalid credential handling.
- Login and logout behaviour.
- Cross-session conversation access restrictions.
- Invalid pending-input rejection.
- Duplicate and concurrent approval protection.
- Rate-limit enforcement.

### Automated Tests

Assistant response extraction:

```bash
npx tsx tests/test-assistant-text.ts
```

Redis connectivity:

```bash
node --env-file=.env.local --import tsx tests/test-redis.ts
```

Rate-limit validation:

```bash
node --conditions=react-server --env-file=.env.local --import tsx tests/test-rate-limit.ts
```

TypeScript validation:

```bash
npx tsc --noEmit
```

Linting:

```bash
npx eslint .
```

Production build:

```bash
npm run build
```

Local testing has verified the core live generation and editing workflows, mock interactions, Redis connectivity, and security controls.

Live clarification behaviour and final hosted generation require additional verification. Hosted unauthenticated chat, answer and status requests were rejected with HTTP 401. On 22 December 2026, a direct local fal connectivity test returned HTTP 401 (API key authentication failed), and live requests failed locally and on the hosted application. Mock Mode remains available for regression testing.

## 15. Product Prioritization

The project follows an image-first development approach.

### Version 1 — Implemented

- Conversational image generation
- Conversational image refinement
- fal Agent SDK integration
- Agent clarification and approval interfaces
- Execution status and polling
- Image preview and download controls
- Conversation continuity
- Mock and Live execution modes
- Creative Brief Builder
- Authentication and authorization
- Redis-backed security controls
- Responsive user interface with compact desktop layout
- Olive & Ivory Light and Dark Mode with persistent theme preference
- Session-based Images gallery with Open, Download and View Chat actions

### Version 2 — Future Enhancements

- Video generation
- User image and media uploads
- Persistent conversation history and image library
- Manual model selection
- Saved creative workflows
- Advanced generation parameter controls
- Usage and cost analytics
- Audio and 3D generation
- Multi-user account management

## 16. Design Decisions and Trade-offs

### Image-First Approach

Image generation and refinement were prioritized to deliver a complete core creative workflow within the assignment scope and available model access.

Video and other media types were deferred rather than introducing partially implemented features.

### Conversational Interface

Natural language interaction was selected to reduce the complexity associated with traditional generation forms and model-specific parameters.

### Human-in-the-Loop Execution

Clarification and approval interfaces were included to improve user control and reduce unnecessary generation requests.

### Mock Mode

A separate Mock Mode was implemented to support development and regression testing while conserving limited API credits.

### Redis-Backed Security

Shared Redis state was selected instead of relying exclusively on server memory, supporting ownership validation and rate limiting in a serverless deployment environment.

### Creative Brief Builder

The builder uses deterministic prompt construction rather than an additional LLM call, reducing latency and unnecessary API consumption.

### Theme and Gallery Design

A locally stored theme preference supports consistent appearance without an additional backend request. The Images gallery reuses existing conversation artifacts, keeping V1 lightweight without introducing persistent media storage or additional generation costs.

## 17. Current Limitations

- Version 1 focuses on image generation and refinement.
- Conversation history and Images gallery entries are not permanently stored across browser reloads. Theme preference persists locally.
- User media uploads are deferred.
- Mock Mode uses predefined sample media.
- Live execution depends on fal API availability, permissions, and credits. As of 22 December 2026, the configured key failed authentication in a direct connectivity test (HTTP 401). Live execution requires a valid authorized key; the underlying reason for the rejection is not yet confirmed.
- Live clarification has not yet been independently verified.
- Request-count limits do not provide an exact monetary spending cap.
- Authentication is designed for a controlled reviewer workspace rather than a complete multi-user account system.
- Hosted live execution, cross-origin live media downloads, and final mobile regression testing require verification. Existing media URLs may expire.

## 18. Key Learnings

Developing CreativeFlow AI provided practical experience in:

- Integrating an agentic AI SDK into a full-stack application.
- Managing asynchronous AI execution.
- Handling structured agent clarification and approval requests.
- Maintaining conversation continuity.
- Designing human-in-the-loop creative workflows.
- Extracting and presenting generated media artifacts.
- Protecting API credentials and paid AI resources.
- Implementing session-based authentication and authorization.
- Designing responsive, user-focused AI interfaces.
- Prioritizing features based on usability, implementation effort, and resource constraints.

## 19. Live Application and Demo

| Resource | Link |
|---|---|
| GitHub Repository | https://github.com/Sanju0714/creativeflow-ai |
| Live Application | https://creativeflow-ai-one.vercel.app |
| Demo Video | To be added after recording |

Reviewer login credentials will be shared privately through the assignment submission email.

The application is deployed on Vercel. Production is configured for Live Mode and preview deployments for Mock Mode. The latest UI revision has passed local validation and is pending publication and hosted verification. Live generation is currently blocked by the authentication issue described above. The demo link will be added after recording.

## 20. Author

**Sanjana Gorli**

Final-year B.Tech — Computer Science and Engineering
Developed as part of the GoStudio.ai Product Engineering Internship Assignment.
