# QuizDrill

Type a subject, get an AI-generated MCQ quiz, play it interactively. Built for placement prep.

## Setup (one-time)

1. **Install Node.js** if you don't have it: https://nodejs.org (LTS version).

2. **Get a free Gemini API key**
   - Go to https://aistudio.google.com
   - Sign in → "Get API key" → "Create API key"
   - Copy the key it gives you.

3. **Install dependencies**
   Open a terminal in this folder and run:
   ```
   npm install
   ```

4. **Add your key**
   - Copy `.env.example` to a new file named `.env`
   - Open `.env` and paste your key:
     ```
     GEMINI_API_KEY=AIzaSy_your_real_key_here
     ```

5. **Run it**
   ```
   npm start
   ```
   Then open http://localhost:3000 in your browser.

## How it works

- `server.js` — Express server. Serves the frontend and exposes one route, `POST /api/generate-quiz`, which calls Gemini with your subject/difficulty/question count and returns clean question JSON.
- `public/index.html`, `style.css`, `app.js` — the frontend. Plain HTML/CSS/JS, no build step.
- Your API key lives only in `.env` on the server — it's never sent to the browser.

## Things you might want to add next

- Save quiz history (score per subject over time) — easiest with `localStorage` in `app.js` to start.
- A timer per question.
- A "weak topics" tracker that re-quizzes subjects you scored low on.
- Deploy it (Render or Vercel free tier both work) so you can study from your phone too.

## Troubleshooting

- **"Server has no GEMINI_API_KEY set"** → you skipped step 4, or the `.env` file isn't named exactly `.env`.
- **"AI response was not valid JSON"** → rare hiccup from the model, just click generate again. If it happens a lot, lower `numQuestions` or check the terminal logs for what Gemini actually returned.
- **429 / rate limit errors** → you've hit Gemini's free-tier request limit for the moment. Wait a bit and retry, or check your live quota at https://aistudio.google.com.
