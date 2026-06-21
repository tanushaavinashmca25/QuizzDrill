import express from 'express';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT || 3000;
const GEMINI_API_KEY = process.env.GEMINI_API_KEY;
const GEMINI_MODEL = 'gemini-2.5-flash'; // free-tier model, good enough for MCQs

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

app.post('/api/generate-quiz', async (req, res) => {
  const {
    subject,
    numQuestions = 10,
    difficulty = 'medium',
    useGrounding = true
  } = req.body;

  if (!subject || typeof subject !== 'string' || !subject.trim()) {
    return res.status(400).json({ error: 'Please type a subject first.' });
  }

  if (!GEMINI_API_KEY) {
    return res.status(500).json({
      error: 'Server has no GEMINI_API_KEY set. Add it to your .env file and restart the server.'
    });
  }

  const count = Math.min(Math.max(parseInt(numQuestions, 10) || 10, 1), 25);
  const cleanSubject = subject.trim();

  // Grounding (web search) biases the model toward concepts that actually
  // recur often in real placement/aptitude exams, rather than rare trivia.
  // It cannot guarantee verbatim past-paper questions, and is instructed
  // not to copy exact wording — only to write fresh questions on the same
  // recurring patterns it finds.
  const focusInstruction = useGrounding
    ? `Before writing questions, use search to check which concepts and question patterns most frequently and repeatedly appear in real campus placement exams, GATE-style aptitude tests, and recruitment assessments for "${cleanSubject}". Then write MCQs that test those same recurring concepts and patterns. `
    : `Focus on the concepts most commonly tested in campus placement exams and recruitment assessments for "${cleanSubject}" — favor frequently-tested fundamentals over rare edge cases.`;

  const prompt = `You are a quiz generator helping a student prepare for campus placement exams.

Generate exactly ${count} multiple choice questions on the topic: "${cleanSubject}".
Difficulty level: ${difficulty}.

${focusInstruction}

Rules:
- Each question must have exactly 4 options.
- Exactly one option is correct.
- Wrong options must be plausible and topic-relevant, not silly or obviously wrong.
- Do not repeat the same concept across questions; cover a spread of sub-topics within "${cleanSubject}".
- Keep each explanation to 1-2 short sentences, explaining why the correct answer is right.

Return ONLY a valid JSON array. No markdown formatting, no code fences, no text before or after it.
Use exactly this structure:
[
  {
    "question": "string",
    "options": ["string", "string", "string", "string"],
    "correctIndex": 0,
    "explanation": "string"
  }
]`;

  const requestBody = {
    contents: [{ parts: [{ text: prompt }] }],
    generationConfig: { temperature: 0.7 }
  };

  if (useGrounding) {
    requestBody.tools = [{ google_search: {} }];
  }

  try {
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${GEMINI_API_KEY}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(requestBody)
      }
    );

    const data = await response.json();

    if (!response.ok) {
      console.error('Gemini API error:', JSON.stringify(data));
      return res.status(502).json({
        error: data?.error?.message || 'Gemini API request failed. Check your API key and quota.'
      });
    }

    // Concatenate all text parts — grounded responses can split text across
    // multiple parts alongside citation/grounding metadata.
    const parts = data?.candidates?.[0]?.content?.parts || [];
    const rawText = parts.map((p) => p.text || '').join('\n').trim();

    if (!rawText) {
      console.error('No text in Gemini response:', JSON.stringify(data));
      return res.status(502).json({ error: 'Gemini returned no content. Try again.' });
    }

    // Gemini sometimes wraps JSON in ```json ... ``` fences despite instructions — strip them.
    const cleaned = rawText.replace(/```json/gi, '').replace(/```/g, '').trim();

    let questions;
    try {
      questions = JSON.parse(cleaned);
    } catch (parseErr) {
      console.error('Could not parse JSON from Gemini:', cleaned);
      return res.status(502).json({ error: 'AI response was not valid JSON. Try generating again.' });
    }

    if (!Array.isArray(questions) || questions.length === 0) {
      return res.status(502).json({ error: 'AI did not return any questions. Try again.' });
    }

    res.json({ questions });
  } catch (err) {
    console.error('Server error:', err);
    res.status(500).json({ error: 'Something went wrong while generating the quiz.' });
  }
});

app.listen(PORT, () => {
  console.log(`QuizDrill running at http://localhost:${PORT}`);
});
