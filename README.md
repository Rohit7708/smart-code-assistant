This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## AlumniHub integration

The chatbot signs members in with AlumniHub Firebase Authentication. For live
searches it sends the member's short-lived Firebase ID token to the Next.js
server, which forwards it to AlumniHub's read-only `POST /api/chat/search/`
endpoint. AlumniHub verifies the token and returns the same limited directory,
job, and event search fields used by its signed-in search page. The Firebase
service-account key stays only in AlumniHub; it is never copied to this app.
Count questions request an authenticated aggregate (total users, students,
alumni, and faculty) from AlumniHub rather than estimating from search results.

Copy `.env.example` to `.env.local`. Set the Firebase Web client values from
AlumniHub's `myapp/firebase.py` and set `ALUMNIHUB_API_URL` to the Django server
(locally, `http://127.0.0.1:8000`). These Firebase Web values are public client
configuration, not service-account credentials. Do not use the service-account
JSON or a Firebase database URL as chatbot credentials.

AlumniHub data questions require sign-in. Other repository/code questions can
still be asked without signing in. The chatbot does not send user passwords to
its own backend; Firebase Auth signs the user in in the browser, and only the
ID token is sent to the server for verification.

For production, configure the same variables in the Next.js hosting environment
and set `ALUMNIHUB_API_URL` to the deployed Django server. Configure Firebase
Authorized domains for the chatbot's browser origin.

For local development, start the services in separate terminals:

```bash
cd ../Alumni-Hub && venv/bin/python manage.py runserver 8000
npm run dev
```

The AlumniHub server must have its own Firebase Admin service-account configuration.

The RAG indexing route accepts only `visibility: "public"` documents and needs
`ALUMNIHUB_INDEX_TOKEN` on the server:

```bash
curl -X POST http://localhost:3000/api/alumni/rag \
  -H "Authorization: Bearer $ALUMNIHUB_INDEX_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "documents": [{
      "id": "profile-123",
      "title": "Alumni profile",
      "content": "Public profile summary",
      "sourceType": "profile",
      "sourceId": "123",
      "visibility": "public",
      "metadata": {}
    }]
  }'
```

The RAG index is a local TF-IDF prototype stored under `.cache`; it is not a
production vector database. Keep indexed content public and avoid sending
private profile fields to the language model.

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
