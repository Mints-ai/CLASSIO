export const TRAVEL_LEGS = { morning: "Morning pickup", afternoon: "Afternoon drop-off" } as const;
export const TRIP_STATUSES = ["On schedule", "Delayed", "Cancelled"] as const;
export const RIDE_STATUSES = ["Not marked", "Boarded", "Dropped off", "Did not board"] as const;
export const FAMILY_UPDATES = ["Not travelling", "Parent drop-off / pickup"] as const;

export type Leg = keyof typeof TRAVEL_LEGS;
export type TripSelection = { date: string; leg: Leg };
export type TripStatus = (typeof TRIP_STATUSES)[number];
export type RideStatus = (typeof RIDE_STATUSES)[number];
export type FamilyUpdateType = (typeof FAMILY_UPDATES)[number];

export type Stop = { id: string; name: string; morning: string; afternoon: string };
export type Route = { id: string; name: string; vehicle: string; driver: string; driverPhone?: string; capacity: number; stops: Stop[] };
export type Assignment = { routeId: string; stopId: string };
export type FamilyUpdate = { kind: FamilyUpdateType; note: string };
export type RideRecord = Assignment & { status: RideStatus };
export type RouteNotice = { status: TripStatus; message: string };

export type Trip = {
  rides: Partial<Record<string, RideRecord>>;
  updates: Partial<Record<string, FamilyUpdate>>;
  notices: Partial<Record<string, RouteNotice>>;
};

export type TransportState = {
  routes: Route[];
  assignments: Partial<Record<string, Assignment>>;
  trips: Partial<Record<string, Trip>>;
};

export const DEMO_TRIP: TripSelection = { date: "2026-11-25", leg: "morning" };
const EMPTY_TRIP: Trip = { rides: {}, updates: {}, notices: {} };
export const DEFAULT_NOTICE: RouteNotice = { status: "On schedule", message: "" };

export const INITIAL_TRANSPORT: TransportState = {
  routes: [
    {
      id: "north", name: "North Loop", vehicle: "Bus 01", driver: "Mr. Suresh Pillai", capacity: 24,
      stops: [
        { id: "library", name: "Public Library", morning: "07:30", afternoon: "15:25" },
        { id: "park", name: "Maple Park Gate", morning: "07:45", afternoon: "15:10" },
      ],
    },
    {
      id: "east", name: "East Loop", vehicle: "Bus 02", driver: "Ms. Deepa Rao", capacity: 20,
      stops: [
        { id: "market", name: "Market Square", morning: "07:35", afternoon: "15:20" },
        { id: "centre", name: "Community Centre", morning: "07:50", afternoon: "15:05" },
      ],
    },
  ],
  assignments: {
    anaya: { routeId: "north", stopId: "library" },
    p8: { routeId: "east", stopId: "centre" },
    p1: { routeId: "north", stopId: "park" },
    p3: { routeId: "north", stopId: "library" },
    p5: { routeId: "east", stopId: "market" },
  },
  trips: {},
};

const tripKey = ({ date, leg }: TripSelection) => `${date}/${leg}`;

export function getTrip(state: TransportState, selection: TripSelection) {
  return state.trips[tripKey(selection)] ?? EMPTY_TRIP;
}

function replaceTrip(state: TransportState, selection: TripSelection, trip: Trip): TransportState {
  return { ...state, trips: { ...state.trips, [tripKey(selection)]: trip } };
}

export function getRideAssignment(state: TransportState, trip: Trip, pupilId: string) {
  return trip.rides[pupilId] ?? state.assignments[pupilId];
}

export function getStop(route: Route, stopId: string) {
  return route.stops.find((stop) => stop.id === stopId);
}

export function countAssignments(state: TransportState, routeId: string) {
  return Object.values(state.assignments).filter((assignment) => assignment?.routeId === routeId).length;
}

export type TransportResult = TransportState | string;

export function driverPhoneHref(phone?: string) {
  const value = phone?.trim();
  if (!value || !/^\+?[0-9(). -]+$/.test(value)) return null;
  const dial = value.replace(/[(). -]/g, "");
  return /^\+?[0-9]{7,15}$/.test(dial) ? `tel:${dial}` : null;
}

export function saveRoute(state: TransportState, draft: Route, original?: Route): TransportResult {
  const route: Route = {
    ...draft, name: draft.name.trim(), vehicle: draft.vehicle.trim(), driver: draft.driver.trim(),
    driverPhone: draft.driverPhone?.trim() || undefined,
    stops: draft.stops.map((stop) => ({ ...stop, name: stop.name.trim() })),
  };
  const current = state.routes.find((item) => item.id === route.id);
  if (original && JSON.stringify(current) !== JSON.stringify(original)) return "This route changed. Reopen the latest version.";
  if (!route.name || !route.vehicle || !route.driver) return "Enter a route name, vehicle and driver.";
  if (route.driverPhone && !driverPhoneHref(route.driverPhone)) return "Enter a valid driver phone number with 7–15 digits.";
  if (state.routes.some((item) => item.id !== route.id && item.name.toLowerCase() === route.name.toLowerCase())) return "That route name is already in use.";
  if (!Number.isInteger(route.capacity) || route.capacity < 1 || route.capacity > 100) return "Enter a capacity from 1 to 100.";
  if (route.capacity < countAssignments(state, route.id)) return "Capacity cannot be lower than the number of assigned pupils.";
  const clock = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
  if (!route.stops.length || route.stops.some((stop) => !stop.name || !clock.test(stop.morning) || !clock.test(stop.afternoon))) {
    return "Add at least one stop and enter both times for each stop.";
  }
  if (new Set(route.stops.map((stop) => stop.name.toLowerCase())).size !== route.stops.length) return "Give each stop a unique name on this route.";
  const usedStops = [
    ...Object.values(state.assignments),
    ...Object.values(state.trips).flatMap((trip) => Object.values(trip?.rides ?? {})),
  ];
  if (usedStops.some((entry) => entry?.routeId === route.id && !getStop(route, entry.stopId))) {
    return "A stop with a pupil assignment or boarding record cannot be removed.";
  }
  return { ...state, routes: current ? state.routes.map((item) => item.id === route.id ? route : item) : [...state.routes, route] };
}

export function assignPupil(state: TransportState, pupilId: string, assignment: Assignment | null): TransportResult {
  const assignments = { ...state.assignments };
  if (!assignment) {
    delete assignments[pupilId];
    return { ...state, assignments };
  }
  const route = state.routes.find((item) => item.id === assignment.routeId);
  if (!route || !getStop(route, assignment.stopId)) return "Select a route and one of its stops.";
  if (assignments[pupilId]?.routeId !== route.id && countAssignments(state, route.id) >= route.capacity) {
    return "This route is at capacity.";
  }
  return { ...state, assignments: { ...assignments, [pupilId]: assignment } };
}

export function setRouteNotice(state: TransportState, selection: TripSelection, routeId: string, notice: RouteNotice): TransportResult {
  const trip = getTrip(state, selection);
  if (!state.routes.some((route) => route.id === routeId)) return "Select an available route.";
  if (notice.status === "Cancelled" && Object.values(trip.rides).some((ride) => ride?.routeId === routeId && ride.status === "Boarded")) {
    return "Record the outcome for boarded pupils before cancelling this trip.";
  }
  return replaceTrip(state, selection, { ...trip, notices: { ...trip.notices, [routeId]: notice } });
}

export function setRideStatus(state: TransportState, selection: TripSelection, pupilId: string, status: RideStatus): TransportResult {
  const trip = getTrip(state, selection);
  const assignment = getRideAssignment(state, trip, pupilId);
  if (!assignment) return "This pupil has no route assignment.";
  if (trip.notices[assignment.routeId]?.status === "Cancelled") return "This trip is cancelled.";
  const rides = { ...trip.rides };
  if (status === "Not marked") delete rides[pupilId];
  else rides[pupilId] = { routeId: assignment.routeId, stopId: assignment.stopId, status };
  return replaceTrip(state, selection, { ...trip, rides });
}

export function setFamilyUpdate(state: TransportState, selection: TripSelection, pupilId: string, update: FamilyUpdate | null): TransportResult {
  const trip = getTrip(state, selection);
  const assignment = getRideAssignment(state, trip, pupilId);
  if (!assignment) return "This pupil has no route assignment.";
  const status = trip.rides[pupilId]?.status;
  if (status === "Boarded" || status === "Dropped off") return "The school has already marked this journey.";
  if (trip.notices[assignment.routeId]?.status === "Cancelled") return "This trip is cancelled.";
  const updates = { ...trip.updates };
  if (update) updates[pupilId] = update;
  else delete updates[pupilId];
  return replaceTrip(state, selection, { ...trip, updates });
}
