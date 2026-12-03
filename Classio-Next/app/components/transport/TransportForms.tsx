"use client";

import { useState, type FormEvent } from "react";
import { Plus } from "lucide-react";
import { SharedModalBackdrop } from "../shared/BentoShell";
import type { PupilRecord } from "../shared/demo-pupil-records";
import {
  DEFAULT_NOTICE, TRIP_STATUSES, assignPupil, saveRoute, setRouteNotice,
  type Assignment, type Route, type RouteNotice, type Stop, type TripSelection, type TripStatus,
} from "./transport-data";
import { updateTransport } from "./useTransport";

export const transportPanel = "min-w-0 rounded-[24px] border border-white/95 bg-white p-5 shadow-[0_12px_32px_-8px_rgba(30,27,75,0.05)] dark:border-white/10 dark:bg-[#181A2A]";
export const transportField = "mt-1 block w-full min-w-0 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 dark:border-white/15 dark:bg-[#22253A] dark:text-white";
export const transportButton = "inline-flex items-center justify-center gap-1.5 rounded-full bg-[#18181B] px-4 py-2 text-sm font-medium text-white hover:bg-slate-700 dark:bg-white dark:text-[#18181B]";
export const transportSecondary = "rounded-full border border-slate-200 px-3 py-2 text-sm font-medium hover:bg-slate-50 dark:border-white/15 dark:hover:bg-white/10";

function newStop(): Stop {
  return { id: crypto.randomUUID(), name: "", morning: "", afternoon: "" };
}

export function newRoute(): Route {
  return { id: crypto.randomUUID(), name: "", driver: "", vehicle: "", capacity: 24, stops: [newStop()] };
}

export function RouteForm({ route, editing, onClose, onSaved }: {
  route: Route; editing: boolean; onClose: () => void; onSaved: () => void;
}) {
  const [stops, setStops] = useState(route.stops);
  const [error, setError] = useState("");

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const field = (name: string) => String(data.get(name) ?? "");
    const draft = {
      ...route,
      name: field("name"),
      vehicle: field("vehicle"),
      driver: field("driver"),
      driverPhone: field("driverPhone"),
      capacity: Number(data.get("capacity")),
      stops: stops.map(({ id }) => ({
        id, name: field(`name-${id}`), morning: field(`morning-${id}`), afternoon: field(`afternoon-${id}`),
      })),
    };
    const result = updateTransport((state) => saveRoute(state, draft, editing ? route : undefined));
    if (result) setError(result);
    else onSaved();
  }

  return (
    <SharedModalBackdrop title={editing ? "Edit route" : "Add route"} onClose={onClose}>
      <form onSubmit={submit} className="space-y-4 text-sm text-slate-900 dark:text-white">
        <label className="block">Route name<input className={transportField} name="name" defaultValue={route.name} required maxLength={60} /></label>
        <div className="grid gap-3 sm:grid-cols-2">
          <label>Vehicle<input className={transportField} name="vehicle" defaultValue={route.vehicle} required maxLength={40} /></label>
          <label>Capacity<input className={transportField} type="number" name="capacity" min={1} max={100} defaultValue={route.capacity} required /></label>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <label>Driver<input className={transportField} name="driver" defaultValue={route.driver} required maxLength={60} /></label>
          <div>
            <label>Driver phone number (optional)
              <input className={transportField} type="tel" name="driverPhone" defaultValue={route.driverPhone ?? ""}
                maxLength={32} aria-describedby="driver-phone-help" />
            </label>
            <p id="driver-phone-help" className="mt-1 text-slate-600 dark:text-slate-300">Visible to parents assigned to this route.</p>
          </div>
        </div>
        {stops.map((stop, index) => (
          <fieldset className="space-y-2 rounded-xl border border-slate-200 p-3 dark:border-white/15" key={stop.id}>
            <legend className="px-1 font-medium">Stop {index + 1}</legend>
            <label className="block">Stop name<input className={transportField} name={`name-${stop.id}`} defaultValue={stop.name} required maxLength={80} /></label>
            <div className="grid grid-cols-2 gap-3">
              <label>Morning pickup<input className={transportField} name={`morning-${stop.id}`} type="time" defaultValue={stop.morning} required /></label>
              <label>Afternoon drop-off<input className={transportField} name={`afternoon-${stop.id}`} type="time" defaultValue={stop.afternoon} required /></label>
            </div>
            {stops.length > 1 && <button type="button" className={transportSecondary} onClick={() => setStops((current) => current.filter((item) => item.id !== stop.id))}>Remove stop</button>}
          </fieldset>
        ))}
        <button type="button" className={transportSecondary} onClick={() => setStops((current) => [...current, newStop()])}><Plus className="mr-1 inline h-4 w-4" aria-hidden="true" /> Add stop</button>
        {error && <p role="alert" className="text-red-700 dark:text-red-300">{error}</p>}
        <div className="flex flex-wrap justify-end gap-2">
          <button type="button" className={transportSecondary} onClick={onClose}>Cancel</button>
          <button type="submit" className={transportButton}>Save route</button>
        </div>
      </form>
    </SharedModalBackdrop>
  );
}

export function AssignmentForm({ pupils, routes, assignments, onClose, onSaved }: {
  pupils: PupilRecord[]; routes: Route[]; assignments: Partial<Record<string, Assignment>>;
  onClose: () => void; onSaved: (name: string) => void;
}) {
  const [pupilId, setPupilId] = useState("");
  const [routeId, setRouteId] = useState("");
  const [stopId, setStopId] = useState("");
  const [error, setError] = useState("");
  const route = routes.find((item) => item.id === routeId);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const pupil = pupils.find((item) => item.id === pupilId);
    if (!pupil) return;
    const result = updateTransport((state) => assignPupil(state, pupilId, routeId ? { routeId, stopId } : null));
    if (result) setError(result);
    else onSaved(pupil.name);
  }

  return (
    <SharedModalBackdrop title="Assign pupil transport" onClose={onClose}>
      <form onSubmit={submit} className="space-y-4 text-sm text-slate-900 dark:text-white">
        <label className="block">Pupil<select className={transportField} value={pupilId} required onChange={(event) => {
          const id = event.target.value;
          setPupilId(id);
          setRouteId(assignments[id]?.routeId ?? "");
          setStopId(assignments[id]?.stopId ?? "");
          setError("");
        }}>
          <option value="">Select pupil</option>
          {pupils.map((pupil) => <option key={pupil.id} value={pupil.id}>{pupil.name} · Class {pupil.grade}</option>)}
        </select></label>
        <label className="block">Assigned route<select className={transportField} value={routeId} onChange={(event) => { setRouteId(event.target.value); setStopId(""); setError(""); }}>
          <option value="">No route</option>
          {routes.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
        </select></label>
        {route && <label className="block">Assigned stop<select className={transportField} required value={stopId} onChange={(event) => setStopId(event.target.value)}>
          <option value="">Select stop</option>
          {route.stops.map((stop) => <option key={stop.id} value={stop.id}>{stop.name}</option>)}
        </select></label>}
        {error && <p role="alert" className="text-red-700 dark:text-red-300">{error}</p>}
        <div className="flex flex-wrap justify-end gap-2">
          <button type="button" className={transportSecondary} onClick={onClose}>Cancel</button>
          <button type="submit" className={transportButton}>Save assignment</button>
        </div>
      </form>
    </SharedModalBackdrop>
  );
}

export function NoticeForm({ route, selection, notice = DEFAULT_NOTICE, onClose, onSaved }: {
  route: Route; selection: TripSelection; notice?: RouteNotice; onClose: () => void; onSaved: () => void;
}) {
  const [error, setError] = useState("");

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const status = data.get("status") as TripStatus;
    const message = String(data.get("message") ?? "").trim();
    const result = updateTransport((state) => setRouteNotice(state, selection, route.id, { status, message }));
    if (result) setError(result);
    else onSaved();
  }

  return (
    <SharedModalBackdrop title="Update trip status" subtitle={route.name} onClose={onClose}>
      <form onSubmit={submit} className="space-y-4 text-sm text-slate-900 dark:text-white">
        <label className="block">Status<select name="status" className={transportField} defaultValue={notice.status}>
          {TRIP_STATUSES.map((item) => <option key={item}>{item}</option>)}
        </select></label>
        <label className="block">Message to families (optional)<textarea name="message" className={transportField} rows={3} maxLength={240} defaultValue={notice.message} /></label>
        {error && <p role="alert" className="text-red-700 dark:text-red-300">{error}</p>}
        <div className="flex flex-wrap justify-end gap-2">
          <button type="button" className={transportSecondary} onClick={onClose}>Cancel</button>
          <button type="submit" className={transportButton}>Save trip status</button>
        </div>
      </form>
    </SharedModalBackdrop>
  );
}
