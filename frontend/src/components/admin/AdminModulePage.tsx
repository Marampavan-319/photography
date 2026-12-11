export function AdminModulePage({ title, description, note }: { title: string; description: string; note?: string }) {
  return (
    <div>
      <div className="mb-8">
        <p className="text-sm font-medium text-blue-700">Administration</p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight">{title}</h1>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-500">{description}</p>
      </div>
      <section className="admin-card p-6">
        <h2 className="font-semibold">Module workspace</h2>
        <p className="mt-2 text-sm leading-6 text-slate-500">This section is scaffolded. Its detailed workflows, permissions and data operations will be implemented in the next development steps.</p>
        {note ? <p className="mt-4 rounded-lg bg-blue-50 p-3 text-sm leading-6 text-blue-800">{note}</p> : null}
      </section>
    </div>
  );
}
