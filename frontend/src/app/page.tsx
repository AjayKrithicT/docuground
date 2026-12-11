export default function HomePage() {
  return (
    <main className="mx-auto flex min-h-screen max-w-4xl flex-col items-center justify-center px-6 py-16 text-center">
      <span className="mb-4 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs font-medium uppercase tracking-wider text-emerald-300">
        DocuGround Workspace
      </span>
      <h1 className="text-4xl font-semibold tracking-tight text-white sm:text-5xl">
        Grounded Document Intelligence
      </h1>
      <p className="mt-4 max-w-2xl text-base text-slate-300">
        Multi-tenant document ingestion, table-aware PDF parsing, atomic versioning, and verifiable
        source-cited Q&amp;A.
      </p>
      <div className="mt-8 rounded-lg border border-slate-800 bg-slate-900/70 px-5 py-3 text-sm text-slate-400">
        Milestone 1 shell initialized. Authentication, document management, and grounded chat arrive
        in subsequent milestones.
      </div>
    </main>
  );
}
