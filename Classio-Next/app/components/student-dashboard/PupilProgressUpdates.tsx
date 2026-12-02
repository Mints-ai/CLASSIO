"use client";

import { useObservations, type Observation } from "../shared/pupil-observations";

const panel = "min-w-0 rounded-[24px] bg-white p-5 text-slate-900 dark:bg-[#181A2A] dark:text-white";

function UpdatesList({ records, support }: { records: Observation[]; support?: boolean }) {
  return (
    <ul className="mt-2 divide-y divide-slate-200 dark:divide-white/10">
      {records.map((record) => (
        <li key={record.id} className="space-y-1 py-3">
          <h3 className="break-words text-sm font-semibold">{record.title}</h3>
          <p className="text-xs text-slate-600 dark:text-slate-300">{record.date}{record.subject && ` · ${record.subject}`}{support && ` · ${record.supportStatus}`}</p>
          <p className="whitespace-pre-wrap break-words text-sm">{record.description}</p>
          {record.nextStep && <p className="break-words text-sm"><strong>Next step:</strong> {record.nextStep}</p>}
        </li>
      ))}
    </ul>
  );
}

export function PupilProgressUpdates({ pupilId }: { pupilId: string }) {
  const shared = useObservations(pupilId).filter((record) => record.shared);
  const support = shared.filter((record) => record.supportStatus);
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <section className={panel}>
        <h2 className="text-lg font-medium">Latest teacher updates</h2>
        {shared.length ? <UpdatesList records={shared.slice(0, 5)} /> : <p className="mt-2 text-sm">No teacher updates have been shared yet.</p>}
      </section>
      <section className={panel}>
        <h2 className="text-lg font-medium">Support tracker</h2>
        {support.length ? <UpdatesList records={support} support /> : <p className="mt-2 text-sm">No support items have been shared yet.</p>}
      </section>
    </div>
  );
}
