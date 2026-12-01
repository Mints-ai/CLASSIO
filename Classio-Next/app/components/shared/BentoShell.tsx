"use client";

import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type MouseEvent,
  type ReactNode,
} from "react";
import { flushSync } from "react-dom";
import {
  Bell,
  BookOpen,
  LogOut,
  Moon,
  RotateCcw,
  Search,
  Sparkles,
  Sun,
  X,
  type LucideIcon,
} from "lucide-react";

export interface NavTabItem<T extends string = string> {
  id: T;
  label: string;
}

export interface RailNavItem<T extends string = string> {
  id: T;
  label: string;
  icon: LucideIcon;
}

export interface NotificationItem {
  id: string;
  title: string;
  description: string;
  toneClass: string;
  onClick: () => void;
}

export function SharedModalBackdrop({
  title,
  subtitle,
  onClose,
  children,
  drawer = false,
}: {
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: ReactNode;
  drawer?: boolean;
}) {
  return (
    <div
      className="animate-backdrop-in fixed inset-0 z-50 flex items-center justify-center bg-slate-950/35 p-3 backdrop-blur-xs sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={`relative flex max-h-[90vh] flex-col overflow-hidden rounded-[28px] border border-white/80 bg-white shadow-[0_24px_64px_-12px_rgba(15,23,42,0.24)] dark:border-white/[0.08] dark:bg-[#17162B] ${
          drawer
            ? "animate-drawer-in ml-auto h-full max-h-[92vh] w-full max-w-lg"
            : "animate-pop-in w-full max-w-lg"
        }`}
      >
        <div className="flex items-start justify-between gap-4 border-b border-slate-100 px-6 py-5 dark:border-white/10">
          <div>
            <h3 className="text-lg font-medium tracking-tight text-[#0F172A] dark:text-white">{title}</h3>
            {subtitle && <p className="mt-0.5 text-xs text-[#64748B] dark:text-slate-400">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-100 text-[#64748B] transition hover:rotate-90 hover:bg-slate-200 hover:text-[#0F172A] dark:bg-white/10 dark:text-slate-300 dark:hover:bg-white/15"
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="classio-scroll flex-1 overflow-y-auto px-6 py-5">{children}</div>
      </div>
    </div>
  );
}

const LAVENDER_CANVAS = {
  light:
    "linear-gradient(135deg, rgba(255,255,255,0.35), rgba(255,255,255,0.35)), linear-gradient(135deg, #F4F1FF 0%, #ECE6FE 50%, #E3DCFE 100%)",
  dark:
    "linear-gradient(135deg, rgba(13,11,24,0.58), rgba(13,11,24,0.58)), radial-gradient(circle at 12% 14%, rgba(124, 92, 255, 0.18), transparent 44%), radial-gradient(circle at 86% 85%, rgba(99, 102, 241, 0.15), transparent 46%), linear-gradient(135deg, #090812 0%, #110E22 52%, #0B0C18 100%)",
};

export function BentoShell<TView extends string>({
  activeView,
  onSelectView,
  topTabs,
  railItems,
  pageTitle,
  pageSubtitle,
  headerActions,
  darkMode,
  onToggleDarkMode,
  onResetDemo,
  onLogout,
  onOpenSearch,
  roleBadge,
  avatarInitials,
  avatarGradient = "from-indigo-500 via-purple-500 to-pink-400",
  profileName,
  profileSubtitle,
  profileMeta,
  notifications,
  currentRole,
  onSwitchRole,
  toast,
  children,
}: {
  activeView: TView;
  onSelectView: (view: TView) => void;
  topTabs: NavTabItem<TView>[];
  railItems: RailNavItem<TView>[];
  pageTitle: string;
  pageSubtitle: string;
  headerActions?: ReactNode;
  darkMode: boolean;
  onToggleDarkMode: (dark: boolean) => void;
  onResetDemo: () => void;
  onLogout?: () => void;
  onOpenSearch?: () => void;
  roleBadge: string;
  avatarInitials: string;
  avatarGradient?: string;
  profileName: string;
  profileSubtitle: string;
  profileMeta: string;
  notifications: NotificationItem[];
  currentRole: "student" | "teacher" | "management";
  onSwitchRole?: (role: "student" | "teacher" | "management") => void;
  toast: string | null;
  children: ReactNode;
}) {
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [isThemeMorphing, setIsThemeMorphing] = useState(false);
  const [rippleWave, setRippleWave] = useState<{ x: number; y: number; size: number; dark: boolean; key: number } | null>(null);

  // Sliding pill measurement for center top navbar
  const navRef = useRef<HTMLElement | null>(null);
  const tabRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const [pillStyle, setPillStyle] = useState<{ left: number; width: number; visible: boolean }>({
    left: 0,
    width: 0,
    visible: false,
  });

  useLayoutEffect(() => {
    let rafId = 0;
    const updatePill = () => {
      const btn = tabRefs.current[activeView];
      if (!btn || !navRef.current) {
        setPillStyle((prev) => (prev.visible ? { ...prev, visible: false } : prev));
        return;
      }
      const nextLeft = btn.offsetLeft;
      const nextWidth = btn.offsetWidth;
      setPillStyle((prev) =>
        prev.left === nextLeft && prev.width === nextWidth && prev.visible
          ? prev
          : { left: nextLeft, width: nextWidth, visible: true }
      );
    };

    const scheduleUpdate = () => {
      window.cancelAnimationFrame(rafId);
      rafId = window.requestAnimationFrame(updatePill);
    };

    updatePill();
    const observer =
      typeof ResizeObserver !== "undefined" && navRef.current
        ? new ResizeObserver(scheduleUpdate)
        : null;
    if (observer && navRef.current) observer.observe(navRef.current);

    return () => {
      window.cancelAnimationFrame(rafId);
      observer?.disconnect();
    };
  }, [activeView, topTabs]);

  // Circular ripple reveal from clicked Sun/Moon button on Light <-> Dark switch
  const triggerThemeChange = (nextDark: boolean, event: MouseEvent<HTMLButtonElement>) => {
    if (nextDark === darkMode) return;

    const rect = event.currentTarget.getBoundingClientRect();
    const x = rect.left + rect.width / 2;
    const y = rect.top + rect.height / 2;
    const maxRadius = Math.hypot(
      Math.max(x, window.innerWidth - x),
      Math.max(y, window.innerHeight - y)
    );

    setRippleWave({ x, y, size: (maxRadius * 2) / 120, dark: nextDark, key: Date.now() });

    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const startViewTransition = (
      document as Document & {
        startViewTransition?: (cb: () => void) => { ready: Promise<void> };
      }
    ).startViewTransition?.bind(document);

    if (startViewTransition && !prefersReduced) {
      const transition = startViewTransition(() => {
        flushSync(() => {
          onToggleDarkMode(nextDark);
        });
      });

      transition.ready
        .then(() => {
          document.documentElement.animate(
            {
              clipPath: [
                `circle(0px at ${x}px ${y}px)`,
                `circle(${maxRadius}px at ${x}px ${y}px)`,
              ],
            },
            {
              duration: 620,
              easing: "cubic-bezier(0.22, 1, 0.36, 1)",
              pseudoElement: "::view-transition-new(root)",
            }
          );
        })
        .catch(() => {});
      return;
    }

    setIsThemeMorphing(true);
    onToggleDarkMode(nextDark);
  };

  useEffect(() => {
    if (!rippleWave) return;
    const timer = window.setTimeout(() => setRippleWave(null), 700);
    return () => window.clearTimeout(timer);
  }, [rippleWave]);

  useEffect(() => {
    if (!isThemeMorphing) return;
    const timer = window.setTimeout(() => setIsThemeMorphing(false), 550);
    return () => window.clearTimeout(timer);
  }, [isThemeMorphing]);

  const activeRailIndex = railItems.findIndex((item) => item.id === activeView);

  return (
    <div className={`${darkMode ? "dark" : ""} ${isThemeMorphing ? "theme-morphing" : ""}`}>
      <div
        className="relative flex min-h-screen w-full transition-[background] duration-500 lg:h-screen lg:overflow-hidden"
        style={{ background: darkMode ? LAVENDER_CANVAS.dark : LAVENDER_CANVAS.light }}
      >
        {/* Full-bleed edge-to-edge workspace with zero outer gap and zero full-screen blur texture overhead */}
        <div className="relative z-10 flex w-full flex-1 flex-col px-4 py-4 sm:px-7 sm:py-5 lg:h-full lg:overflow-hidden">
          {/* TOP NAVIGATION BAR */}
          <header className="animate-fade-up relative z-30 flex shrink-0 flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => onSelectView(topTabs[0].id)}
              className="group flex items-center gap-3 text-left"
              title="classio. · Sunrise Public School"
            >
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px] bg-[#18181B] text-white shadow-sm transition-all duration-300 group-hover:scale-105 group-hover:-rotate-3 group-active:scale-95 dark:bg-white dark:text-[#18181B]">
                <BookOpen className="h-5 w-5 stroke-[2]" />
              </span>
              <span className="text-[19px] font-semibold tracking-[-0.02em] text-[#0F172A] transition-colors duration-500 dark:text-white">
                classio<span className="text-indigo-500">.</span>
              </span>
            </button>

            {/* Center floating pill navigation with animated sliding active pill */}
            <nav
              ref={navRef}
              aria-label="Primary navigation"
              className="relative order-3 flex w-full items-center justify-start gap-1 overflow-x-auto rounded-full bg-white p-1.5 shadow-[0_6px_20px_rgba(30,27,75,0.04)] transition-colors duration-500 md:order-2 md:w-auto dark:border dark:border-white/[0.08] dark:bg-[#161528]"
            >
              {/* Sliding active background pill */}
              <span
                aria-hidden="true"
                className="pointer-events-none absolute top-1.5 bottom-1.5 rounded-full bg-[#18181B] shadow-xs transition-[transform,width,opacity] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] dark:bg-white"
                style={{
                  width: `${pillStyle.width}px`,
                  transform: `translateX(${pillStyle.left - 6}px)`,
                  opacity: pillStyle.visible ? 1 : 0,
                }}
              />

              {topTabs.map((tab) => {
                const isActive = activeView === tab.id;
                return (
                  <button
                    key={tab.id}
                    ref={(el) => {
                      tabRefs.current[tab.id] = el;
                    }}
                    type="button"
                    onClick={() => onSelectView(tab.id)}
                    className={`relative z-10 whitespace-nowrap rounded-full px-4 sm:px-5 py-2 text-[13px] font-medium transition-colors duration-200 active:scale-[0.97] ${
                      isActive
                        ? "text-white dark:text-[#18181B]"
                        : "text-[#64748B] hover:text-[#0F172A] dark:text-slate-400 dark:hover:text-white"
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </nav>

            {/* Right unified white capsule pill */}
            <div className="order-2 relative flex items-center gap-2 rounded-full bg-white py-1.5 pr-1.5 pl-3 shadow-[0_6px_20px_rgba(30,27,75,0.04)] transition-colors duration-500 md:order-3 dark:border dark:border-white/[0.08] dark:bg-[#161528]">
              {onOpenSearch && (
                <button
                  type="button"
                  onClick={onOpenSearch}
                  className="flex h-8 w-8 items-center justify-center rounded-full text-[#334155] transition duration-200 hover:scale-110 hover:bg-slate-100 hover:text-[#0F172A] active:scale-95 dark:text-slate-200 dark:hover:bg-white/10"
                  aria-label="Quick search"
                  title="Quick search"
                >
                  <Search className="h-4 w-4" />
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  setNotificationsOpen((prev) => !prev);
                  setProfileOpen(false);
                }}
                className="group relative flex h-8 w-8 items-center justify-center rounded-full text-[#334155] transition duration-200 hover:scale-110 hover:bg-slate-100 hover:text-[#0F172A] active:scale-95 dark:text-slate-200 dark:hover:bg-white/10"
                aria-label="Notifications"
                title="Notifications"
              >
                <Bell className="animate-bell-hover h-4 w-4" />
                {notifications.length > 0 && (
                  <span className="absolute top-1.5 right-1.5 h-2 w-2 rounded-full bg-rose-500 ring-2 ring-white dark:ring-[#181A2A]" />
                )}
              </button>

              <span className="hidden sm:inline-flex items-center rounded-full bg-[#F5F6FA] px-3 py-1 text-[11.5px] font-medium text-[#334155] transition-colors duration-500 dark:bg-white/10 dark:text-slate-200">
                {roleBadge}
              </span>

              <button
                type="button"
                onClick={() => {
                  setProfileOpen((prev) => !prev);
                  setNotificationsOpen(false);
                }}
                className={`flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-br ${avatarGradient} text-[11px] font-semibold text-white ring-2 ring-white transition duration-200 hover:scale-105 active:scale-95 dark:ring-[#181A2A]`}
                title={`${profileName} · ${roleBadge}`}
                aria-label="Profile and role menu"
              >
                {avatarInitials}
              </button>

              {notificationsOpen && (
                <div className="animate-pop-in absolute top-13 right-0 z-50 w-72 rounded-[22px] border border-slate-100 bg-white p-3.5 shadow-xl dark:border-white/[0.08] dark:bg-[#1C1A32]">
                  <div className="flex items-center justify-between">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                      Notifications
                    </p>
                    <button
                      type="button"
                      onClick={() => setNotificationsOpen(false)}
                      className="text-xs font-medium text-indigo-600 dark:text-indigo-300"
                    >
                      Close
                    </button>
                  </div>
                  <div className="mt-2.5 space-y-2">
                    {notifications.map((note) => (
                      <button
                        key={note.id}
                        type="button"
                        onClick={() => {
                          setNotificationsOpen(false);
                          note.onClick();
                        }}
                        className={`w-full rounded-2xl p-2.5 text-left text-xs transition hover:opacity-90 ${note.toneClass}`}
                      >
                        <p className="font-semibold">{note.title}</p>
                        <p className="mt-0.5 opacity-80">{note.description}</p>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {profileOpen && (
                <div className="animate-pop-in absolute top-13 right-0 z-50 w-64 rounded-[22px] border border-slate-100 bg-white p-3.5 shadow-xl dark:border-white/[0.08] dark:bg-[#1C1A32]">
                  <p className="text-sm font-semibold text-[#0F172A] dark:text-white">{profileName}</p>
                  <p className="text-xs text-[#64748B] dark:text-slate-400">{profileSubtitle}</p>
                  <p className="mt-1 text-[11px] font-medium text-indigo-600 dark:text-indigo-300">
                    {profileMeta}
                  </p>

                  {onSwitchRole && (
                    <div className="mt-3 border-t border-slate-100 pt-2.5 dark:border-white/10">
                      <p className="mb-1.5 text-[10.5px] font-semibold uppercase tracking-wider text-[#94A3B8]">
                        Switch Demo Portal
                      </p>
                      <div className="grid grid-cols-3 gap-1 rounded-full bg-[#F5F6FA] p-1 dark:bg-white/5">
                        {(
                          [
                            { id: "student", label: "Parents" },
                            { id: "teacher", label: "Teacher" },
                            { id: "management", label: "Management" },
                          ] as const
                        ).map((roleOption) => (
                          <button
                            key={roleOption.id}
                            type="button"
                            onClick={() => {
                              setProfileOpen(false);
                              onSwitchRole(roleOption.id);
                            }}
                            className={`rounded-full py-1 text-[11px] font-medium transition ${
                              currentRole === roleOption.id
                                ? "bg-[#18181B] text-white dark:bg-white dark:text-[#18181B]"
                                : "text-[#64748B] hover:text-[#0F172A] dark:text-slate-300"
                            }`}
                          >
                            {roleOption.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="mt-3 flex gap-2 border-t border-slate-100 pt-2.5 dark:border-white/10">
                    <button
                      type="button"
                      onClick={() => {
                        setProfileOpen(false);
                        onResetDemo();
                      }}
                      className="flex flex-1 items-center justify-center gap-1.5 rounded-full bg-slate-100 px-3 py-1.5 text-xs font-medium text-[#0F172A] transition hover:bg-slate-200 dark:bg-white/10 dark:text-white"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      Reset demo
                    </button>
                    {onLogout && (
                      <button
                        type="button"
                        onClick={onLogout}
                        className="flex flex-1 items-center justify-center gap-1.5 rounded-full bg-[#18181B] px-3 py-1.5 text-xs font-medium text-white transition hover:bg-slate-800 dark:bg-white dark:text-[#18181B]"
                      >
                        <LogOut className="h-3.5 w-3.5" />
                        Sign out
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>
          </header>

          {/* WORKSPACE GRID: Full-height 44px Left Rail + Right Content Column (Page Header + Main) */}
          <div className="mt-4 flex min-h-0 flex-1 flex-col gap-4 md:grid md:grid-cols-[44px_minmax(0,1fr)] md:grid-rows-[auto_minmax(0,1fr)] md:gap-x-5 md:gap-y-4">
            {/* PAGE HEADER */}
            <div className="flex shrink-0 flex-wrap items-end justify-between gap-4 md:col-start-2 md:row-start-1">
              <div key={activeView} className="animate-fade-up">
                <h1 className="text-[32px] sm:text-[36px] font-medium leading-[1.12] tracking-[-0.03em] text-[#0F172A] transition-colors duration-500 dark:text-white">
                  {pageTitle}
                </h1>
                <p className="mt-1 text-[12.5px] font-normal text-[#64748B] transition-colors duration-500 dark:text-slate-400">
                  {pageSubtitle}
                </p>
              </div>
              {headerActions && <div className="flex flex-wrap items-center gap-2">{headerActions}</div>}
            </div>

            {/* LEFT FLOATING RAIL: brand above -> centered tool pill -> bottom utility pill */}
            <aside
              aria-label="Secondary portal tools"
              className="relative z-40 flex shrink-0 flex-row items-center justify-between gap-3 md:col-start-1 md:row-span-2 md:row-start-1 md:w-11 md:flex-col md:items-center md:justify-between md:pb-10"
            >
              {/* Invisible top anchor so justify-between centers the middle pill evenly between top brand and bottom toggle */}
              <span aria-hidden="true" className="hidden md:block md:h-0" />

              {/* Center tool pill: 1px border + 4px padding + 34px circle = 44px exact */}
              <div className="relative flex flex-row items-center gap-1.5 overflow-x-auto rounded-full border border-white/95 bg-white p-[4px] shadow-[0_8px_24px_rgba(30,27,75,0.05)] transition-colors duration-500 md:w-11 md:flex-col md:gap-2.5 md:overflow-visible dark:border-white/[0.08] dark:bg-[#161528]">
                {activeRailIndex >= 0 && (
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute top-[4px] left-[4px] hidden h-[34px] w-[34px] rounded-full bg-[#18181B] shadow-[0_6px_14px_rgba(15,23,42,0.22)] transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] md:block dark:bg-white dark:shadow-[0_6px_14px_rgba(0,0,0,0.45)]"
                    style={{
                      transform: `translateY(${activeRailIndex * 44}px)`,
                    }}
                  />
                )}

                {railItems.map((item) => {
                  const Icon = item.icon;
                  const active = activeView === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => onSelectView(item.id)}
                      aria-label={item.label}
                      className={`group relative z-10 flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-full transition-all duration-200 active:scale-90 ${
                        active
                          ? "bg-[#18181B] text-white md:bg-transparent dark:bg-white dark:text-[#18181B] md:dark:bg-transparent"
                          : "text-[#64748B] hover:scale-105 hover:bg-slate-100 hover:text-[#0F172A] dark:text-slate-400 dark:hover:bg-white/10 dark:hover:text-white"
                      }`}
                    >
                      <Icon className="h-[17px] w-[17px] stroke-[1.75]" />
                      <span className="pointer-events-none absolute left-12 z-50 hidden whitespace-nowrap rounded-full bg-[#18181B] px-3 py-1.5 text-[11px] font-medium text-white opacity-0 shadow-lg transition-all duration-200 group-hover:translate-x-0.5 group-hover:opacity-100 md:block dark:bg-white dark:text-[#18181B]">
                        {item.label}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Bottom utility pill (Sun, Moon, Reset demo, Sign out): 1px border + 4px padding + 34px circle = 44px exact */}
              <div className="relative flex shrink-0 flex-row items-center gap-1.5 rounded-full border border-white/95 bg-white p-[4px] shadow-[0_8px_24px_rgba(30,27,75,0.05)] transition-colors duration-500 md:w-11 md:flex-col md:gap-2 dark:border-white/[0.08] dark:bg-[#161528]">
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute top-[4px] left-[4px] hidden h-[34px] w-[34px] rounded-full bg-[#18181B] shadow-[0_6px_14px_rgba(15,23,42,0.22)] transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] md:block dark:bg-white dark:shadow-[0_6px_14px_rgba(0,0,0,0.45)]"
                  style={{
                    transform: `translateY(${darkMode ? 42 : 0}px)`,
                  }}
                />

                <button
                  type="button"
                  onClick={(e) => triggerThemeChange(false, e)}
                  aria-label="Light mode"
                  className={`group relative z-10 flex h-[34px] w-[34px] items-center justify-center rounded-full transition-all duration-300 active:scale-90 ${
                    !darkMode
                      ? "bg-[#18181B] text-white md:bg-transparent rotate-0"
                      : "text-[#64748B] hover:bg-white/10 hover:text-white -rotate-45"
                  }`}
                >
                  <Sun className="h-[17px] w-[17px] stroke-[1.75]" />
                  <span className="pointer-events-none absolute left-12 z-50 hidden whitespace-nowrap rounded-full bg-[#18181B] px-3 py-1.5 text-[11px] font-medium text-white opacity-0 shadow-lg transition-all duration-200 group-hover:translate-x-0.5 group-hover:opacity-100 md:block dark:bg-white dark:text-[#18181B]">
                    Light theme
                  </span>
                </button>
                <button
                  type="button"
                  onClick={(e) => triggerThemeChange(true, e)}
                  aria-label="Dark mode"
                  className={`group relative z-10 flex h-[34px] w-[34px] items-center justify-center rounded-full transition-all duration-300 active:scale-90 ${
                    darkMode
                      ? "bg-white text-[#18181B] md:bg-transparent rotate-0"
                      : "text-[#64748B] hover:bg-slate-100 hover:text-[#0F172A] rotate-12"
                  }`}
                >
                  <Moon className="h-[17px] w-[17px] stroke-[1.75]" />
                  <span className="pointer-events-none absolute left-12 z-50 hidden whitespace-nowrap rounded-full bg-[#18181B] px-3 py-1.5 text-[11px] font-medium text-white opacity-0 shadow-lg transition-all duration-200 group-hover:translate-x-0.5 group-hover:opacity-100 md:block dark:bg-white dark:text-[#18181B]">
                    Dark theme
                  </span>
                </button>

                <div className="h-4 w-px bg-slate-200/80 md:h-px md:w-5 dark:bg-white/10" />

                <button
                  type="button"
                  onClick={onResetDemo}
                  aria-label="Reset demo"
                  className="group relative flex h-[34px] w-[34px] items-center justify-center rounded-full text-[#64748B] transition-all duration-200 hover:rotate-[-35deg] hover:bg-slate-100 hover:text-[#0F172A] active:scale-90 dark:text-slate-400 dark:hover:bg-white/10 dark:hover:text-white"
                >
                  <RotateCcw className="h-[16px] w-[16px] stroke-[1.75]" />
                  <span className="pointer-events-none absolute left-12 z-50 hidden whitespace-nowrap rounded-full bg-[#18181B] px-3 py-1.5 text-[11px] font-medium text-white opacity-0 shadow-lg transition-all duration-200 group-hover:translate-x-0.5 group-hover:opacity-100 md:block dark:bg-white dark:text-[#18181B]">
                    Reset demo
                  </span>
                </button>
                {onLogout && (
                  <button
                    type="button"
                    onClick={onLogout}
                    aria-label="Sign out"
                    className="group relative flex h-[34px] w-[34px] items-center justify-center rounded-full text-[#64748B] transition-all duration-200 hover:bg-rose-50 hover:text-rose-600 active:scale-90 dark:text-slate-400 dark:hover:bg-rose-500/15 dark:hover:text-rose-300"
                  >
                    <LogOut className="h-[16px] w-[16px] stroke-[1.75]" />
                    <span className="pointer-events-none absolute left-12 z-50 hidden whitespace-nowrap rounded-full bg-[#18181B] px-3 py-1.5 text-[11px] font-medium text-white opacity-0 shadow-lg transition-all duration-200 group-hover:translate-x-0.5 group-hover:opacity-100 md:block dark:bg-white dark:text-[#18181B]">
                      Sign out
                    </span>
                  </button>
                )}
              </div>
            </aside>

            {/* MAIN WORKSPACE */}
            <main className="relative z-10 flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden md:col-start-2 md:row-start-2">
              <div key={activeView} className="animate-tab-enter flex min-h-0 flex-1 flex-col">
                {children}
              </div>
            </main>
          </div>
        </div>

        {/* Compact GPU-scaled radial ripple ring accent */}
        {rippleWave && (
          <div
            key={rippleWave.key}
            aria-hidden="true"
            className="animate-ripple-ring pointer-events-none fixed z-[9998] h-[120px] w-[120px] rounded-full border"
            style={
              {
                left: rippleWave.x,
                top: rippleWave.y,
                "--ripple-scale": rippleWave.size,
                borderColor: rippleWave.dark
                  ? "rgba(139, 92, 246, 0.45)"
                  : "rgba(167, 139, 250, 0.55)",
              } as CSSProperties
            }
          />
        )}

        {/* Toast confirmation */}
        {toast && (
          <div
            role="status"
            aria-live="polite"
            className="animate-toast-in fixed right-5 bottom-5 z-50 flex items-center gap-2 rounded-full bg-[#18181B] px-4 py-2.5 text-xs font-medium text-white shadow-xl dark:bg-white dark:text-[#18181B]"
          >
            <Sparkles className="h-3.5 w-3.5 text-indigo-400 dark:text-indigo-600" />
            <span>{toast}</span>
          </div>
        )}
      </div>
    </div>
  );
}
