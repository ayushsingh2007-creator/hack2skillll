# Midpoint

An AI learning companion for the Hack2 Skill “Teach, Don’t Tell” Binary Search challenge. The app keeps the exact supplied exercise visible and uses a generative AI tutor grounded in the supplied Concept Card.

## Run and deploy

This is a static site plus a Vercel Node function. It has no app dependencies.

## Local preview

1. Copy `.env.example` to `.env.local` and add your private API key there.
2. Run `npm run dev` to preview through Vercel's local runtime.
3. Add `GEMINI_API_KEY` as a server-side environment variable in the Vercel project. Never put the key in `app.js` or other browser files.
4. Optional: set `GEMINI_MODEL` to a model available to your API key. The default is `gemini-3.8-flash`.
5. Deploy this folder to Vercel. The `/api/tutor` function is in `api/tutor.js`.

## Automated tests

Run `npm test` with Node.js 18 or newer. The built-in Node test runner checks the tutor API's method and API-key handling, successful response normalization, rate-limit fallback, malformed model output, and provider network errors. The tests mock Gemini requests, so they do not need a real API key or make network calls.

## Tutoring flow

- The practice problem, target, zero-based indices, and Concept Card stay visible.
- The AI evaluates the learner’s written reasoning against the five required trace elements.
- The app counts every submission and enforces the three-turn maximum, two progressive hints, and one neutral clarification.
- A correct response goes to a summary. An unsuccessful third turn reveals the worked solution. “Show solution” also ends the run immediately.
- The summary uses Demonstrated Understanding, Developing, or Getting Started and includes evidence plus one next step.
- Start a new run resets conversation and counters.

## Privacy and limitations

No account or learner profile is collected. Conversation text is sent to the configured Gemini API for feedback and is not saved by this app. Do not enter personal information. Every learner submission uses a turn. Preset guidance is shown only as a clearly labelled fallback for temporary provider failures; setup errors do not silently replace AI tutoring. The app does not execute learner code.
