type Description = string | string[];
interface LinkedInProfile {
  personal_info?: { name?: string; full_name?: string; email?: string; phone?: string; website?: string; location?: string; linkedin?: string };
  experience?: Array<{
    company?: string; position?: string; title?: string; description?: Description;
    startDate?: string; start_date?: string; endDate?: string; end_date?: string; is_current?: boolean;
  }>;
  project?: Array<{ name?: string; description?: Description; link?: string }>;
  education?: Array<{ degree?: string; institution?: string; endDate?: string; end_date?: string; graduation_date?: string }>;
  skills?: string[];
  professional_summary?: string;
}

function description(value?: Description) {
  return Array.isArray(value) ? value.join('\n') : value ?? '';
}

// Accept older parser responses as well as canonical resume fields.
export function linkedInFields(profile: LinkedInProfile) {
  const contact = profile.personal_info ?? {};
  const fullName = contact.full_name || contact.name || '';
  const experience = (profile.experience ?? []).map(item => {
    const end = item.end_date || item.endDate || '';
    const current = item.is_current === true || /^(present|current|ongoing)$/i.test(end.trim());
    return {
      company: item.company,
      position: item.position || item.title,
      start_date: item.start_date || item.startDate,
      end_date: current ? '' : end,
      is_current: current,
      description: description(item.description),
    };
  });
  return {
    personal_info: { ...contact, full_name: fullName },
    professional_summary: profile.professional_summary,
    experience,
    education: (profile.education ?? []).map(item => ({
      ...item,
      graduation_date: item.graduation_date || item.endDate || item.end_date,
    })),
    skills: profile.skills ?? [],
    project: (profile.project ?? []).map(item => ({
      ...item, description: description(item.description),
    })),
  };
}
