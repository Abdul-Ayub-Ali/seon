# SEON

SEON is a real-time MERN chat app with direct messages, group rooms, live presence, typing indicators, and AI-assisted replies. In group chat, the AI only responds when a message includes `@ai`, so normal messages stay human-only.

## Features

- User registration and login with JWT authentication
- Direct one-to-one chats
- Group chat rooms
- AI replies in group chat with `@ai`
- Two AI modes:
  - conversational replies in the normal group chat
  - coding assistant output in the open group room page
- Live presence and typing indicators
- Owner controls for group rooms:
  - delete the group
  - kick a collaborator
  - regenerate the shareable group code
- Collaborator control to exit a group
- Account deletion from the app and database

## Tech Stack

- Backend: Node.js, Express, Socket.IO, MongoDB, Redis
- Frontend: React, Vite, Tailwind CSS, Axios, Socket.IO client
- AI: Google Generative AI

## Requirements

- Node.js 18 or newer
- MongoDB
- Redis
- Google AI API key

## Setup

Create a `backend/.env` file with values like these:

```env
PORT=3000
MONGODB_URI=mongodb://localhost:27017/seon
JWT_SECRET=your-secret
GOOGLE_AI_KEY=your-google-ai-key
REDIS_HOST=127.0.0.1
REDIS_PORT=6379
REDIS_PASSWORD=
GEMINI_CHAT_MODEL=gemini-3.1-flash-lite
GEMINI_CODE_MODEL=gemini-3.5-flash
```

Create a `frontend/.env` file with:

```env
VITE_API_URL=http://localhost:3000
```

Install dependencies and start both apps:

```bash
cd backend
npm install
npm run dev
```

In a second terminal:

```bash
cd frontend
npm install
npm run dev
```

## How To Use

- Open a group room and share its room code with collaborators.
- Type `@ai` in a group message to trigger the AI reply.
- If you are the owner, you can regenerate the room code, kick collaborators, or delete the group.
- If you are a collaborator, you can leave the group from the room screen.
- From the profile screen, you can delete your account and remove your data from the app and database.

## Project Structure

```text
backend/   Express API, socket server, models, controllers, and services
frontend/  React UI, screens, components, hooks, and styling
```
