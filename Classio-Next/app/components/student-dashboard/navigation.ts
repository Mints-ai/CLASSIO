import { CalendarCheck, CalendarDays, FlaskConical, IndianRupee, MessageSquare, Trophy } from "lucide-react";
import type { NavTabItem, RailNavItem } from "../shared/BentoShell";
import type { ActiveView } from "./types";

export const TOP_TABS: NavTabItem<ActiveView>[] = [
  { id: "today", label: "Today" },
  { id: "timetable", label: "Timetable" },
  { id: "learning", label: "Learning" },
  { id: "homework", label: "Homework" },
  { id: "progress", label: "Progress" },
];

export const RAIL_ITEMS: RailNavItem<ActiveView>[] = [
  { id: "attendance", label: "Attendance", icon: CalendarCheck },
  { id: "messages", label: "Messages", icon: MessageSquare },
  { id: "events", label: "Events", icon: CalendarDays },
  { id: "extracurriculars", label: "Extracurriculars", icon: Trophy },
  { id: "fees", label: "Fees", icon: IndianRupee },
  { id: "simulations", label: "Demo Simulations", icon: FlaskConical },
];
