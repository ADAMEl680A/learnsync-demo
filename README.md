# LearnSync Demo

**Client preview:** https://adamel680a.github.io/learnsync-demo/

This public repository contains the LearnSync client demo, source, and GitHub Pages workflow. The Pages build uses browser-only demo accounts and local storage; demo changes are saved in the current browser. Authentication, records, and messages are sample data. Live messages do not sync between different browsers.

Demo password: `Demo@1234`

| Role | Email |
| --- | --- |
| Learner | `learner@test.com` |
| Mentor | `mentor@test.com` |
| Admin | `admin@test.com` |

## GitHub Pages

The workflow in `.github/workflows/pages.yml` builds `frontend/dist` and deploys it through GitHub Pages when changes are pushed to `main`.

## Local development

## Local development

1. Copy `backend/.env.example` to `backend/.env` and set a unique `JWT_SECRET`.
2. Run `npm install` from the repository root.
3. Run `npm run backend:setup` to create the local database and Prisma client.
4. Run `npm run backend:seed` to add demo accounts and sample courses.
5. Run `npm run dev:https` and open the local Vite URL shown in the terminal.

Seeded test accounts use `Demo@1234`: `learner@test.com`, `mentor@test.com`, `admin@test.com`, and `sarah@test.com`.

The backend, Prisma, and Socket.IO server are available for local development. GitHub Pages serves the static browser demo only.
