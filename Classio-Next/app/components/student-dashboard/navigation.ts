import {
  BookOpen,
  BusFront,
  CalendarCheck,
  CalendarDays,
  ClipboardCheck,
  Clock,
  FlaskConical,
  IndianRupee,
  LayoutGrid,
  Megaphone,
  MessageSquare,
  TrendingUp,
  Trophy,
} from "lucide-react";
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
  { id: "today", label: "Today", icon: LayoutGrid },
  { id: "timetable", label: "Timetable", icon: Clock },
  { id: "learning", label: "Learning", icon: BookOpen },
  { id: "homework", label: "Homework", icon: ClipboardCheck },
  { id: "progress", label: "Progress", icon: TrendingUp },
  { id: "attendance", label: "Attendance", icon: CalendarCheck },
  { id: "messages", label: "Messages", icon: MessageSquare },
  { id: "notices", label: "School Notices", icon: Megaphone },
  { id: "events", label: "Events", icon: CalendarDays },
  { id: "extracurriculars", label: "Extracurriculars", icon: Trophy },
  { id: "fees", label: "Fees", icon: IndianRupee },
  { id: "transport", label: "Transport", icon: BusFront },
  { id: "simulations", label: "Demo Simulations", icon: FlaskConical },
];
