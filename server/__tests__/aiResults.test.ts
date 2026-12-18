import { jest } from '@jest/globals';
import express from 'express';
import request from 'supertest';
import ai from '../configs/ai.js';
import { analyzeATS, generateInterviewQuestions, suggestBullets } from '../controllers/aiController.js';
import { validAnalysis, validQuestions, validSuggestions } from '../controllers/aiResults.js';

const app = express();
app.use(express.json());
app.post('/ats', analyzeATS);
app.post('/questions', generateInterviewQuestions);
app.post('/bullets', suggestBullets);
afterEach(() => { jest.restoreAllMocks(); });

const analysis = {
  overall_score: 75, verdict: 'Example', sections: { skills: 90 },
  strengths: ['TypeScript'], improvements: ['Add context'],
};

test('basic analysis does not require a job match and a genuine zero match is valid', () => {
  expect(validAnalysis(analysis, false)).toBe(true);
  expect(validAnalysis(analysis, true)).toBe(false);
  expect(validAnalysis({ ...analysis, match_score: 0, matched_keywords: [], missing_keywords: ['SQL'] }, true)).toBe(true);
  expect(validAnalysis({ ...analysis, sections: { skills: 101 } }, false)).toBe(false);
  expect(validAnalysis({ ...analysis, improvements: [{}] }, false)).toBe(false);
});

test('valid interview and bullet responses pass', () => {
  const rows = [{ question: 'Example?', difficulty: 'Easy', tip: 'Give details' }];
  expect(validQuestions({
    candidate_name: 'Test', job_title: 'Developer', technical: rows,
    behavioral: rows, situational: rows, resume_based: rows,
  })).toBe(true);
  expect(validSuggestions({ original: 'Built', suggestions: [{ text: 'Created', improvement: 'Clearer' }] })).toBe(true);
});

test.each([
  ['/ats', { resumeData: { skills: [] } }],
  ['/questions', { resumeData: { skills: [] }, jobTitle: 'Engineer' }],
  ['/bullets', { bulletText: 'Built a dashboard', profession: 'Developer' }],
] as const)('%s rejects a malformed provider envelope without exposing it', async (path, body) => {
  const complete = jest.spyOn(ai, 'complete').mockResolvedValue('{"unexpected":"private text"}');
  const result = await request(app).post(path).send(body).expect(502);
  expect(complete).toHaveBeenCalledTimes(1);
  expect(result.body.message).toMatch(/Invalid/);
  expect(result.text).not.toContain('private text');
});
