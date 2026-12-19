import mongoose from "mongoose";

const jobApplicationSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    required: true,
  },
  company: {
    type: String,
    required: true,
  },
  position: {
    type: String,
    required: true,
  },
  location: {
    type: String,
    default: "",
  },
  salary: {
    type: String,
    default: "",
  },
  status: {
    type: String,
    enum: ["saved", "prepared", "assessment", "applied", "interview", "offer", "rejected"],
    default: "applied",
  },
  appliedDate: {
    type: Date,
    default: null,
  },
  description: { type: String, default: "" },
  coverLetter: { type: String, default: "" },
  originalResumeId: { type: mongoose.Schema.Types.ObjectId, ref: "Resume" },
  optimizedResumeId: { type: mongoose.Schema.Types.ObjectId, ref: "Resume" },
  matchScore: { type: Number, min: 0, max: 100, default: null },
  notes: {
    type: String,
    default: "",
  },
  jobUrl: {
    type: String,
    default: "",
  },
}, { timestamps: true, optimisticConcurrency: true });

export default mongoose.model("JobApplication", jobApplicationSchema);
