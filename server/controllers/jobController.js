import { isObjectIdOrHexString } from 'mongoose';
import JobApplication from "../models/JobApplication.js";

function validJobUrl(value) {
  if (value === undefined || value === '') return true;
  return typeof value === 'string' && URL.canParse(value) &&
    ['https:', 'http:'].includes(new URL(value).protocol);
}

// Get all jobs for user
export const getAllJobs = async (req, res) => {
  const jobs = await JobApplication.find({ userId: req.userId })
    .sort({ createdAt: -1 });
  res.json({ jobs });
};

// Add new job
export const addJob = async (req, res) => {
  const { company, position, location, salary, status, notes, jobUrl } = req.body ?? {};

  if (!validJobUrl(jobUrl)) return res.status(400).json({ message: 'Invalid job URL' });
  if (![company, position].every(value => typeof value === 'string' && value.trim())) {
    return res.status(400).json({ message: "Company and position are required" });
  }

  const job = await JobApplication.create({
    userId: req.userId,
    company,
    position,
    location,
    salary,
    status: status || "applied",
    notes,
    jobUrl,
  });

  res.status(201).json({ message: "Job added successfully", job });
};

// Update job status or details
export const updateJob = async (req, res) => {
  const { jobId } = req.body ?? {};
  const allowed = ['company', 'position', 'location', 'salary', 'status', 'notes', 'jobUrl'];
  const updateData = Object.fromEntries(allowed.filter(key => Object.hasOwn(req.body ?? {}, key))
    .map(key => [key, req.body[key]]));
  if (!validJobUrl(updateData.jobUrl) || !isObjectIdOrHexString(jobId) || !Object.keys(updateData).length ||
      Object.values(updateData).some(value => typeof value !== 'string')) {
    return res.status(400).json({ message: 'Invalid job update' });
  }

  const job = await JobApplication.findOneAndUpdate(
    { _id: jobId, userId: req.userId },
    { $set: updateData },
    { new: true, runValidators: true }
  );

  if (!job) {
    return res.status(404).json({ message: "Job not found" });
  }

  res.json({ message: "Job updated successfully", job });
};

// Delete job
export const deleteJob = async (req, res) => {
  const { jobId } = req.params;

  const job = await JobApplication.findOneAndDelete({
    _id: jobId,
    userId: req.userId,
  });

  if (!job) {
    return res.status(404).json({ message: "Job not found" });
  }

  res.json({ message: "Job deleted successfully" });
};