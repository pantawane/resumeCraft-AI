import express from "express";
import {
  enhanceJobDescription,
  enhanceProfessionalSummary,
  uploadResume,
  generateCoverLetter,
  analyzeATS,
  generateTemplate,
  generateInterviewQuestions,
  suggestBullets,
  importLinkedIn
} from "../controllers/aiController.js";

const aiRouter = express.Router();

aiRouter.post("/enhance-pro-sum", enhanceProfessionalSummary);
aiRouter.post("/enhance-job-desc", enhanceJobDescription);
aiRouter.post("/upload-resume", uploadResume);
aiRouter.post("/cover-letter", generateCoverLetter);
aiRouter.post("/analyze-ats", analyzeATS);
aiRouter.post('/generate-template', generateTemplate);
aiRouter.post("/interview-questions", generateInterviewQuestions);
aiRouter.post("/suggest-bullets", suggestBullets);
aiRouter.post("/import-linkedin", importLinkedIn);

export default aiRouter;
