import mongoose from "mongoose";

const ResumeSchema = new mongoose.Schema({
    automaticKey: { type: String, select: false },
    importSource: { type: String, select: false },
    versionRoot: { type: mongoose.Schema.Types.ObjectId, select: false },
    userId: {type: mongoose.Schema.Types.ObjectId, ref: "User"},
    title: {type: String, default: 'Untitled Resume'},
    public : {type: Boolean, default: false},
    template: {type: String, default: 'classic'},
    accent_color: {type: String, default: '#3B82F6' },
    professional_summary: {type: String, default: ''},
    skills: [{type: String}],
    personal_info: {
        image: {type: String, default: ''},
        full_name: {type: String, default: ''},
        profession: {type: String, default: ''},
        email: {type: String, default: ''},
        phone: {type: String, default: ''},
        location: {type: String, default: ''},
        linkedin: {type: String, default: ''},
        coding_profile: {type: String},
        website: {type: String, default: ''},
    },
    experience: [
        {
            company: {type: String},
            position: {type: String},
            start_date: {type: String},
            end_date: {type: String},
            description: {type: String},
            is_current: {type: Boolean} ,
        }
    ],
    project: [
        {
            name: {type: String},
            type: {type: String},
            repository: {type: String},
            tests_url: {type: String},
            demo: {type: String},
            description: {type: String},
        }
    ],
    achievements: [
  {
    title: { type: String, default: '' },
    description: { type: String, default: '' }
  }
  ],
    education: [
        {
            institution: {type: String},
            degree: {type: String},
            field: {type: String},
            graduation_date: {type: String},
            gpa: {type: String},
        }
    ],
}, {timestamps: true, minimize: false});

// A retry must never replace an edited draft or duplicate an import.
ResumeSchema.index({ userId: 1, importSource: 1 }, {
    unique: true, partialFilterExpression: { importSource: { $type: 'string' } },
});

ResumeSchema.index({ userId: 1, automaticKey: 1 }, {
    unique: true, partialFilterExpression: { automaticKey: { $type: 'string' } },
});

const Resume = mongoose.model("Resume", ResumeSchema);

export default Resume;
