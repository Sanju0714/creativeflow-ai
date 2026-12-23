# CreativeFlow AI

A conversational AI creative workspace built for the **GoStudio.ai Product Engineering Internship assignment** using the fal Agent SDK.

CreativeFlow AI allows users to generate, edit and refine images through natural-language conversations.

## Project Links

- [Live Application – CreativeFlow AI](https://creativeflow-ai-one.vercel.app)
- [GitHub Repository](https://github.com/Sanju0714/creativeflow-ai)
- [Demo Video](https://drive.google.com/file/d/1hsvznNMBjHpHwUlo6mbgESyU2MKmW-bB/view?usp=sharing)
- [One-Page Project Write-up](https://drive.google.com/file/d/1Jq21cWqqXYZG6-LkoUXGeyf7lIZbxBpl/view?usp=sharing)

Reviewer credentials are shared privately with the evaluators.

## Problem and Solution

AI image generation tools often require users to understand prompts, model settings and generation parameters.

CreativeFlow AI simplifies this process by allowing users to express their ideas through natural conversations, clarify creative requirements, approve generation requests and refine existing images without starting over.

The goal is to bring image generation, editing, prompt building and creative asset management into a single workspace.

## Version 1 — Implemented Features

### Conversational AI

- Natural-language image generation using the fal Agent SDK.
- Conversational image editing and refinement.
- Multi-turn conversation context.
- Interactive clarification questions.
- Generation approval and rejection controls.
- Execution progress and status updates through polling.

### Creative Workspace

- Four quick-start creative options:
  - Generate an Image
  - Cinematic Artwork
  - Product Photography
  - Explore Creative Ideas
- Creative Brief Builder for constructing structured, editable prompts.
- Image uploads for editing existing photographs.
- Support for JPEG, PNG and WebP files up to 3 MB.
- Model selector with Auto and six supported models.
- Responsive interface with light and dark themes.

### Chat History and Image Gallery

- Automatic saving of account-specific chat history.
- Reopen previous conversations.
- Persistent storage of uploaded and generated images.
- Dedicated image gallery.
- Open and download generated images.
- Navigate from an image to its original conversation.
- Remove individual images from the gallery.
- Clear the entire gallery with confirmation.

Removing images from the gallery does not delete their original conversations or permanently stored image files.

### Authentication and Access

- Guest demo without registration.
- Email-based signup and login.
- Account-specific chat history and image gallery.
- Secure session-based authentication.
- Reviewer-only Live Mode access.
- Basic rate limiting for abuse protection.

## Supported AI Models

| Task | Model | Model ID |
|---|---|---|
| Generation | FLUX Schnell | `fal-ai/flux/schnell` |
| Generation | FLUX Dev | `fal-ai/flux/dev` |
| Generation | Nano Banana 2.1 | `google/nano-banana-2.1` |
| Generation | GPT Image 2 | `openai/gpt-image-2` |
| Editing | Nano Banana 2.1 Edit | `google/nano-banana-2.1/edit` |
| Editing | GPT Image 2 Edit | `openai/gpt-image-2/edit` |

**Auto Mode** allows the Agent to select a suitable model based on the user's request.

Users can also select a preferred model manually. Generation and editing preferences are communicated to the Agent through the SDK and Agent instructions, respectively.

Model availability depends on fal account permissions.

## Execution Modes

### Guest Demo

- Available without signing in.
- Uses predefined sample images.
- Does not consume fal API credits.
- Conversations are temporary.

### Mock Mode

- Available to registered users.
- Simulates image generation and editing workflows.
- Supports persistent chat history.
- Does not consume fal API credits.

### Live Mode

- Available to authorized reviewer accounts.
- Generates and edits real images using the fal Agent SDK.
- Supports clarification, approval and multi-turn refinement.
- Requires a valid fal API key with Agent permissions.

There are no application-imposed daily Live Mode generation or approval quotas. Basic request rate limiting remains enabled for abuse protection.

## How It Works

1. The user enters a creative prompt or uploads an existing image.
2. The request is processed by the Agent.
3. The Agent may request clarification or generation approval.
4. The user provides the required input or approves the request.
5. The Agent generates or edits the image.
6. Execution progress is updated through status polling.
7. The result is displayed in the conversation.
8. Available images and chat history are saved for signed-in users.

## Technology Stack

| Technology | Purpose |
|---|---|
| Next.js | Full-stack application and API routes |
| React | Interactive user interface |
| TypeScript | Type-safe application development |
| Tailwind CSS | Responsive styling and themes |
| fal Agent SDK | AI image generation, editing and Agent workflows |
| Upstash Redis | Accounts, chat history, execution state and rate limiting |
| Vercel Blob | Private persistent image storage |
| Vercel | Application deployment |
| GitHub | Version control and source code management |

## System Architecture

```mermaid
flowchart TD
    U[User] --> UI[CreativeFlow AI Workspace]
    UI --> API[Next.js API Routes]
    API --> AUTH[Authentication and Validation]
    AUTH --> MODE{Execution Mode}
    MODE -->|Mock| MOCK[Mock Agent]
    MODE -->|Live| FAL[fal Agent SDK]
    FAL --> RESULT[Generated or Edited Image]
    MOCK --> RESULT
    RESULT --> API
    API --> REDIS[(Upstash Redis)]
    API --> BLOB[(Private Vercel Blob)]
    API --> UI
```

The backend manages authentication, model selection, Agent requests, execution status, clarification and approval responses, conversation ownership and persistent storage.

Redis stores account information, chat history and execution state. Private Vercel Blob storage archives uploaded images and completed live image outputs.

## Run Locally

### Prerequisites

- Node.js and npm
- Upstash Redis database
- Private Vercel Blob store
- fal API key with Agent permissions for Live Mode

### Installation

```bash
git clone https://github.com/Sanju0714/creativeflow-ai.git
cd creativeflow-ai
npm ci
```

### Environment Configuration

Create a `.env.local` file using `.env.example` and configure:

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

Add the generated values to `.env.local`.

### Start the Application

```bash
npm run dev
```

Open:

http://localhost:3000

To enable Live Mode, set:

```env
AGENT_MODE=live
```

Provide a valid fal API key with Agent permissions.

Never commit actual credentials, API keys or `.env.local` to GitHub.

## Validation and Testing

Run the following commands:

```bash
npx tsc --noEmit
npm run lint
npm run build
```

The development testing covered:

- User authentication and account access.
- Guest and Mock Mode workflows.
- Live image generation.
- Conversational image editing.
- Uploaded image editing.
- Persistent chat history.
- Cross-account conversation isolation.
- Duplicate message validation.
- Concurrent history updates and revision protection.
- Gallery image removal and Clear Gallery controls.
- Image previews and downloads.

## Version 2 — Future Improvements

Version 1 focuses on delivering a complete image-based creative workflow.

Future improvements include:

- AI video generation.
- Support for additional creative media.
- Direct reuse of saved gallery images for further editing.
- Favorites, search and project-based organization.
- Permanent image deletion and advanced storage management.
- Background processing and generation notifications.
- Detailed usage and cost analytics.
- Team workspaces and collaboration.

## Current Limitations

- Version 1 supports image generation and editing only.
- Guest and Mock Mode responses use predefined sample media.
- Live generation depends on fal model permissions, service availability and API credits.
- Saved conversations are read-only; active conversations support follow-up editing.
- Only successfully archived images can be restored from private storage.
- Gallery removal does not permanently delete stored image files.

## Author

**Sanjana Gorli**

Final-year B.Tech — Computer Science and Engineering

Developed for the GoStudio.ai Product Engineering Internship assignment.

GitHub: [Sanju0714](https://github.com/Sanju0714)