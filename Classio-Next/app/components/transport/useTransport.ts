"use client";

import { useMemo, useSyncExternalStore } from "react";
import { DEMO_PUPIL_RECORDS, MANAGEMENT_STORAGE_KEY, type PupilRecord } from "../shared/demo-pupil-records";
import { INITIAL_TRANSPORT, type TransportResult, type TransportState } from "./transport-data";

const STORAGE_KEY = "classio-transport-v1";
const CHANGE_EVENT = "classio-transport-changed";
const emptySnapshot = () => null;

function read(key: string) {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function parse<T>(raw: string | null): T | null {
  try {
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function subscribe(notify: () => void) {
  function onStorage(event: StorageEvent) {
    if (!event.key || event.key === STORAGE_KEY || event.key === MANAGEMENT_STORAGE_KEY) notify();
  }
  window.addEventListener("storage", onStorage);
  window.addEventListener(CHANGE_EVENT, notify);
  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener(CHANGE_EVENT, notify);
  };
}

const transportSnapshot = () => read(STORAGE_KEY);
const pupilSnapshot = () => read(MANAGEMENT_STORAGE_KEY);
const readTransport = (raw: string | null) => parse<TransportState>(raw) ?? INITIAL_TRANSPORT;

export function useTransport() {
  const raw = useSyncExternalStore(subscribe, transportSnapshot, emptySnapshot);
  return useMemo(() => readTransport(raw), [raw]);
}

export function useTransportPupils() {
  const raw = useSyncExternalStore(subscribe, pupilSnapshot, emptySnapshot);
  return useMemo(() => parse<{ pupils?: PupilRecord[] }>(raw)?.pupils ?? DEMO_PUPIL_RECORDS, [raw]);
}

export function updateTransport(update: (state: TransportState) => TransportResult) {
  const result = update(readTransport(transportSnapshot()));
  if (typeof result === "string") return result;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(result));
  } catch {
    return "This browser could not save the transport update.";
  }
  window.dispatchEvent(new Event(CHANGE_EVENT));
  return null;
}
