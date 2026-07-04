import { config } from 'dotenv';
config({ path: './backend/.env' });
import { GoogleGenerativeAI } from '@google/generative-ai';

const key = process.env.GOOGLE_AI_KEY;
console.log('Key prefix:', key ? key.substring(0, 12) : 'MISSING');
console.log('Key length:', key ? key.length : 0);

const genAI = new GoogleGenerativeAI(key);
const model = genAI.getGenerativeModel({
  model: 'gemini-2.0-flash',
  generationConfig: {
    responseMimeType: 'application/json',
    temperature: 0.3,
    maxOutputTokens: 4096,
  }
});

try {
  const result = await model.generateContent('Say hello');
  console.log('SUCCESS:', result.response.text());
} catch (err) {
  console.error('ERROR STATUS:', err.status);
  console.error('ERROR MESSAGE:', err.message);
  console.error('FULL ERROR:', JSON.stringify(err, null, 2));
}
