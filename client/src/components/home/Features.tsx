const steps = [
  ['Compare versions', 'See which skills match and which requirements need a closer look. Scores are estimates, and employers set their own criteria.'],
  ['Review the evidence', 'Import text PDFs into Master Profile. Verify claims before using them and save edits as a private copy.'],
  ['Prepare your application', 'Check the one-page TecnoAI PDF, review your cover letter and record the application in your tracker.'],
]

export default function Features() {
  return <section id="features" aria-label="How it works" className="public-steps">
    {steps.map(([title, text], i) => <div key={title}><small>0{i + 1}</small><h2>{title}</h2><p>{text}</p></div>)}
  </section>
}
