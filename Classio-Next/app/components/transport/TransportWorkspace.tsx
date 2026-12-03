"use client";

import { useState, type FormEvent } from "react";
import { BusFront, Clock, MapPin, Phone, Plus, Users } from "lucide-react";
import type { PupilRecord } from "../shared/demo-pupil-records";
import {
  DEFAULT_NOTICE, DEMO_TRIP, FAMILY_UPDATES, RIDE_STATUSES, TRAVEL_LEGS,
  countAssignments, driverPhoneHref, getRideAssignment, getStop, getTrip, setFamilyUpdate, setRideStatus,
  type FamilyUpdate, type FamilyUpdateType, type Leg, type RideStatus, type Route, type RouteNotice, type TripSelection,
} from "./transport-data";
import {
  AssignmentForm, NoticeForm, RouteForm, newRoute,
  transportButton, transportField, transportPanel, transportSecondary,
} from "./TransportForms";
import { updateTransport, useTransport, useTransportPupils } from "./useTransport";

const muted = "text-slate-600 dark:text-slate-300";
const layout = "classio-scroll min-h-0 min-w-0 flex-1 space-y-4 overflow-y-auto pr-1 text-slate-900 dark:text-white";
const statusTone = {
  "On schedule": "bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200",
  Delayed: "bg-amber-100 text-amber-950 dark:bg-amber-950 dark:text-amber-200",
  Cancelled: "bg-red-100 text-red-900 dark:bg-red-950 dark:text-red-200",
};

function TripFields({ selection, onChange }: { selection: TripSelection; onChange: (selection: TripSelection) => void }) {
  return (
    <>
      <label className="min-w-0 text-sm font-medium">Date
        <input className={transportField} type="date" value={selection.date} onChange={(event) => onChange({ ...selection, date: event.target.value })} />
      </label>
      <label className="min-w-0 text-sm font-medium">Journey
        <select className={transportField} value={selection.leg} onChange={(event) => onChange({ ...selection, leg: event.target.value as Leg })}>
          <option value="morning">{TRAVEL_LEGS.morning}</option>
          <option value="afternoon">{TRAVEL_LEGS.afternoon}</option>
        </select>
      </label>
    </>
  );
}

function TripNotice({ notice }: { notice: RouteNotice }) {
  return (
    <div className="flex flex-wrap items-baseline gap-2 text-sm" role="status">
      <span className={`rounded-full px-3 py-1 font-medium ${statusTone[notice.status]}`}>{notice.status}</span>
      {notice.message && <p className={`break-words ${muted}`}>{notice.message}</p>}
    </div>
  );
}

export function TeacherTransport() {
  const pupils = useTransportPupils();
  return <StaffTransport pupils={pupils.filter((pupil) => pupil.grade === "4A")} management={false} />;
}

export function StaffTransport({ pupils, management }: { pupils: PupilRecord[]; management: boolean }) {
  const state = useTransport();
  const [selection, setSelection] = useState<TripSelection>(DEMO_TRIP);
  const [routeId, setRouteId] = useState(state.routes[0]?.id ?? "");
  const [dialog, setDialog] = useState<
    { kind: "route"; route: Route; editing: boolean } | { kind: "assign" } | { kind: "notice" } | null
  >(null);
  const [feedback, setFeedback] = useState<{ text: string; error: boolean } | null>(null);
  const route = state.routes.find((item) => item.id === routeId);
  const trip = getTrip(state, selection);
  const notice = trip.notices[routeId] ?? DEFAULT_NOTICE;
  const roster = pupils.flatMap((pupil) => {
    const assignment = getRideAssignment(state, trip, pupil.id);
    return assignment?.routeId === routeId ? [{ pupil, assignment }] : [];
  });
  const stops = route ? [...route.stops].sort((a, b) => a[selection.leg].localeCompare(b[selection.leg])) : [];

  function markRide(pupilId: string, status: RideStatus) {
    const error = updateTransport((current) => setRideStatus(current, selection, pupilId, status));
    setFeedback({ text: error ?? "Boarding register updated.", error: !!error });
  }

  function saved(text: string) {
    setDialog(null);
    setFeedback({ text, error: false });
  }

  return (
    <div className={layout}>
      <section className={transportPanel} aria-label="Transport controls">
        <div className="grid items-end gap-3 sm:grid-cols-3">
          <label className="min-w-0 text-sm font-medium">Route
            <select className={transportField} value={routeId} onChange={(event) => { setRouteId(event.target.value); setFeedback(null); }}>
              {state.routes.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
            </select>
          </label>
          <TripFields selection={selection} onChange={(value) => { setSelection(value); setFeedback(null); }} />
        </div>
        {management && (
          <div className="mt-4 flex flex-wrap gap-2">
            <button type="button" className={transportButton} onClick={() => setDialog({ kind: "route", route: newRoute(), editing: false })}><Plus className="h-4 w-4" aria-hidden="true" /> Add route</button>
            <button type="button" className={transportSecondary} onClick={() => setDialog({ kind: "assign" })}>Assign pupil</button>
            {route && <button type="button" className={transportSecondary} onClick={() => setDialog({ kind: "route", route, editing: true })}>Edit route</button>}
            {route && selection.date && <button type="button" className={transportSecondary} onClick={() => setDialog({ kind: "notice" })}>Update trip status</button>}
          </div>
        )}
        {feedback && <p role={feedback.error ? "alert" : "status"} className={`mt-3 text-sm ${feedback.error ? "text-red-700 dark:text-red-300" : muted}`}>{feedback.text}</p>}
      </section>

      {route && (
        <section className={transportPanel}>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="flex items-center gap-2 text-lg font-medium"><BusFront className="h-5 w-5 text-indigo-600 dark:text-indigo-300" aria-hidden="true" />{route.name}</h2>
              <p className={`mt-1 text-sm ${muted}`}>{route.vehicle} · {route.driver}{management && ` · ${countAssignments(state, route.id)} / ${route.capacity} seats assigned`}</p>
            </div>
            {selection.date && <TripNotice notice={notice} />}
          </div>
          <ul className="mt-4 grid gap-2 sm:grid-cols-2 xl:grid-cols-3" aria-label="Scheduled stops">
            {stops.map((stop) => (
              <li key={stop.id} className="flex min-w-0 items-start justify-between gap-2 rounded-xl bg-slate-50 px-3 py-2 text-sm dark:bg-white/5">
                <span className="flex min-w-0 items-start gap-2 break-words"><MapPin className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />{stop.name}</span>
                <time className="shrink-0 font-medium tabular-nums">{stop[selection.leg]}</time>
              </li>
            ))}
          </ul>
        </section>
      )}

      {selection.date ? (
        <section className={transportPanel}>
          <h2 className="flex items-center gap-2 text-lg font-medium"><Users className="h-5 w-5 text-indigo-600 dark:text-indigo-300" aria-hidden="true" />Boarding register</h2>
          <p className={`mt-1 text-sm ${muted}`}>{management ? "All classes" : "Class 4A"} · {roster.length} {roster.length === 1 ? "pupil" : "pupils"}</p>
          {roster.length === 0 && <p className={`mt-4 text-sm ${muted}`}>No pupils on this route for this view.</p>}
          <ul className="mt-3 divide-y divide-slate-100 dark:divide-white/10">
            {roster.map(({ pupil, assignment }) => {
              const update = trip.updates[pupil.id];
              const status = trip.rides[pupil.id]?.status ?? "Not marked";
              return (
                <li key={pupil.id} className="grid items-center gap-2 py-3 sm:grid-cols-[minmax(0,1fr)_10rem]">
                  <div className="min-w-0 break-words">
                    <p className="font-medium">{pupil.name}</p>
                    <p className={`text-sm ${muted}`}>Class {pupil.grade} · {route && getStop(route, assignment.stopId)?.name}</p>
                    {update && <p className="mt-1 text-sm text-amber-900 dark:text-amber-200">Parent update · {update.kind}{update.note && ` · ${update.note}`}</p>}
                  </div>
                  {management ? <span className="text-sm font-medium">{status}</span> : (
                    <select className={transportField} aria-label={`Boarding status for ${pupil.name}`}
                      value={status} disabled={notice.status === "Cancelled"} onChange={(event) => markRide(pupil.id, event.target.value as RideStatus)}>
                      {RIDE_STATUSES.map((item) => <option key={item}>{item}</option>)}
                    </select>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      ) : <p className={transportPanel}>Choose a date to view the boarding register.</p>}

      {dialog?.kind === "route" && <RouteForm route={dialog.route} editing={dialog.editing} onClose={() => setDialog(null)} onSaved={() => {
        setRouteId(dialog.route.id);
        saved("Route saved.");
      }} />}
      {dialog?.kind === "assign" && <AssignmentForm pupils={pupils} routes={state.routes} assignments={state.assignments}
        onClose={() => setDialog(null)} onSaved={(name) => saved(`Transport assignment saved for ${name}.`)} />}
      {dialog?.kind === "notice" && route && <NoticeForm route={route} selection={selection} notice={notice}
        onClose={() => setDialog(null)} onSaved={() => saved("Trip status saved.")} />}
    </div>
  );
}

function FamilyUpdateForm({ update, locked, onSave }: {
  update?: FamilyUpdate; locked: boolean; onSave: (update: FamilyUpdate | null) => void;
}) {
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const kind = data.get("kind") as FamilyUpdateType;
    onSave({ kind, note: String(data.get("note") ?? "").trim() });
  }

  return (
    <form className="mt-3 space-y-3" onSubmit={submit}>
      <fieldset disabled={locked} className="grid gap-3 disabled:opacity-60 sm:grid-cols-2">
        <label className="text-sm font-medium">Travel update<select name="kind" className={transportField} defaultValue={update?.kind ?? ""} required>
          <option value="">Choose an update</option>
          {FAMILY_UPDATES.map((item) => <option key={item}>{item}</option>)}
        </select></label>
        <label className="text-sm font-medium">Note (optional)<input name="note" className={transportField} defaultValue={update?.note ?? ""} maxLength={160} /></label>
      </fieldset>
      {!locked && (
        <div className="flex flex-wrap gap-2">
          <button type="submit" className={transportButton}>{update ? "Save changes" : "Send travel update"}</button>
          {update && <button type="button" className={transportSecondary} onClick={() => onSave(null)}>Withdraw update</button>}
        </div>
      )}
    </form>
  );
}

export function ParentTransport({ pupilId, pupilName }: { pupilId: string; pupilName: string }) {
  const state = useTransport();
  const [selection, setSelection] = useState<TripSelection>(DEMO_TRIP);
  const [feedback, setFeedback] = useState<{ text: string; error: boolean } | null>(null);
  const trip = getTrip(state, selection);
  const assignment = getRideAssignment(state, trip, pupilId);
  const route = state.routes.find((item) => item.id === assignment?.routeId);
  const stop = route && assignment ? getStop(route, assignment.stopId) : undefined;
  const phoneHref = driverPhoneHref(route?.driverPhone);
  const notice = (route && trip.notices[route.id]) || DEFAULT_NOTICE;
  const status = trip.rides[pupilId]?.status ?? "Not marked";
  const update = trip.updates[pupilId];
  const locked = notice.status === "Cancelled" || status === "Boarded" || status === "Dropped off";

  function saveUpdate(next: FamilyUpdate | null) {
    const error = updateTransport((current) => setFamilyUpdate(current, selection, pupilId, next));
    setFeedback({ text: error ?? (next ? "Travel update saved for school staff." : "Travel update withdrawn."), error: !!error });
  }

  return (
    <div className={layout}>
      <section className={transportPanel}>
        <div className="grid max-w-lg gap-3 sm:grid-cols-2">
          <TripFields selection={selection} onChange={(value) => { setSelection(value); setFeedback(null); }} />
        </div>
      </section>
      {!route || !stop ? (
        <section className={transportPanel}><h2 className="text-lg font-medium">No route assigned</h2><p className={`mt-1 text-sm ${muted}`}>School Management can assign a route and stop for {pupilName}.</p></section>
      ) : (
        <section className={transportPanel}>
          <div className="flex flex-wrap items-baseline justify-between gap-3">
            <div>
              <h2 className="flex items-center gap-2 text-lg font-medium"><BusFront className="h-5 w-5 text-indigo-600 dark:text-indigo-300" aria-hidden="true" />{route.name}</h2>
              <p className={`mt-1 text-sm ${muted}`}>{pupilName} · {route.vehicle} · {route.driver}</p>
            </div>
            {selection.date && <TripNotice notice={notice} />}
          </div>
          <dl className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {[
              { icon: MapPin, label: "Your stop", value: stop.name },
              { icon: Clock, label: "Scheduled time", value: stop[selection.leg] },
              { icon: BusFront, label: "Boarding status", value: selection.date ? status : "Choose a date" },
              {
                icon: Phone, label: "Driver phone number",
                value: phoneHref ? <a href={phoneHref} className="text-indigo-700 underline underline-offset-4 dark:text-indigo-300">{route.driverPhone}</a> : "Not provided",
              },
            ].map(({ icon: Icon, label, value }) => (
              <div key={label} className="rounded-xl bg-slate-50 p-3 dark:bg-white/5">
                <dt className={`flex items-center gap-2 text-sm ${muted}`}><Icon className="h-4 w-4" aria-hidden="true" />{label}</dt>
                <dd className="mt-1 break-words font-medium">{value}</dd>
              </div>
            ))}
          </dl>
        </section>
      )}
      {route && stop && selection.date && (
        <section className={transportPanel}>
          <h2 className="text-lg font-medium">Tell the school about a travel change</h2>
          {update && <p className={`mt-1 text-sm ${muted}`}>Saved update · {update.kind}</p>}
          {locked && <p className={`mt-1 text-sm ${muted}`}>{notice.status === "Cancelled" ? "This trip is cancelled." : "The school has already marked this journey."}</p>}
          {(!locked || update) && <FamilyUpdateForm key={`${selection.date}/${selection.leg}/${update?.kind}/${update?.note}`} update={update} locked={locked} onSave={saveUpdate} />}
          {feedback && <p role={feedback.error ? "alert" : "status"} className={`mt-3 text-sm ${feedback.error ? "text-red-700 dark:text-red-300" : muted}`}>{feedback.text}</p>}
        </section>
      )}
      <p className={`px-1 pb-1 text-sm ${muted}`}>Demo transport updates are shared across portals in this browser.</p>
    </div>
  );
}
