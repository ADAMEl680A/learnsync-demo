# LearnSync

LearnSync is a self-directed learning and synchronous communication platform built with React, TypeScript, Express, Socket.IO, Prisma, and SQLite.

## Local development

1. Copy `backend/.env.example` to `backend/.env` and set a unique `JWT_SECRET`.
2. Run `npm install` from the repository root.
3. Run `npm run backend:setup` to create the local database and Prisma client.
4. Run `npm run seed` to add demo accounts and sample courses.
5. Run `npm run dev:https` and open the local Vite URL shown in the terminal.

Seeded test accounts use `Demo@1234`: `learner@test.com`, `mentor@test.com`, `admin@test.com`, and `sarah@test.com`.

## Demo deployment

The intended demo is a single Node web service that serves the production-built frontend and the API from the same origin. That preserves the app's same-origin `/api`, `/uploads`, and Socket.IO behavior and keeps the SQLite database and uploaded files on the service's persistent disk. Configure the deployment from `render.yaml`, including its disk and demo seed command.

This is a review/demo deployment configuration. Seeded demo identities and sample data are for client testing, not production use.
