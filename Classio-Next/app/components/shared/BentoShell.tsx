"use client";

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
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
        className={`relative flex max-h-[90vh] flex-col overflow-hidden rounded-[28px] border border-white/80 bg-white shadow-[0_24px_64px_-12px_rgba(15,23,42,0.24)] dark:border-white/10 dark:bg-[#181A2A] ${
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

const THEME_GRADIENTS: Record<
  "student" | "teacher" | "management",
  { light: string; dark: string }
> = {
  student: {
    light: "linear-gradient(135deg, #F4F1FF 0%, #ECE6FE 50%, #E3DCFE 100%)",
    dark: "linear-gradient(135deg, #100E1B 0%, #19142C 55%, #141226 100%)",
  },
  teacher: {
    light: "linear-gradient(135deg, #F4F1FF 0%, #ECE6FE 50%, #E3DCFE 100%)",
    dark: "linear-gradient(135deg, #100E1B 0%, #19142C 55%, #141226 100%)",
  },
  management: {
    light: "linear-gradient(135deg, #F4F1FF 0%, #ECE6FE 50%, #E3DCFE 100%)",
    dark: "linear-gradient(135deg, #100E1B 0%, #19142C 55%, #141226 100%)",
  },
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

  // Sliding pill measurement for center top navbar
  const navRef = useRef<HTMLElement | null>(null);
  const tabRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const [pillStyle, setPillStyle] = useState<{ left: number; width: number; visible: boolean }>({
    left: 0,
    width: 0,
    visible: false,
  });

  useLayoutEffect(() => {
    const updatePill = () => {
      const btn = tabRefs.current[activeView];
      const nav = navRef.current;
      if (!btn || !nav) {
        setPillStyle((prev) => (prev.visible ? { ...prev, visible: false } : prev));
        return;
      }
      setPillStyle({
        left: btn.offsetLeft,
        width: btn.offsetWidth,
        visible: true,
      });
    };

    updatePill();
    window.addEventListener("resize", updatePill);
    return () => window.removeEventListener("resize", updatePill);
  }, [activeView, topTabs]);

  // Trigger smooth 550ms color/surface morph on Light <-> Dark switch
  const triggerThemeChange = (nextDark: boolean) => {
    if (nextDark === darkMode) return;
    setIsThemeMorphing(true);
    onToggleDarkMode(nextDark);
  };

  useEffect(() => {
    if (!isThemeMorphing) return;
    const timer = window.setTimeout(() => setIsThemeMorphing(false), 550);
    return () => window.clearTimeout(timer);
  }, [isThemeMorphing]);

  const activeRailIndex = railItems.findIndex((item) => item.id === activeView);
  const rolePalette = THEME_GRADIENTS[currentRole];

  return (
    <div className={`${darkMode ? "dark" : ""} ${isThemeMorphing ? "theme-morphing" : ""}`}>
      <div className="relative flex min-h-screen w-full lg:h-screen lg:overflow-hidden">
        {/* Dual cross-fading Lavender gradient canvas layers */}
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-0 transition-opacity duration-500 ease-in-out"
          style={{
            background: rolePalette.light,
            opacity: darkMode ? 0 : 1,
          }}
        />
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-0 transition-opacity duration-500 ease-in-out"
          style={{
            background: rolePalette.dark,
            opacity: darkMode ? 1 : 0,
          }}
        />

        {/* Full-bleed edge-to-edge workspace with zero outer gap */}
        <div className="relative z-10 flex w-full flex-1 flex-col bg-white/35 px-4 py-4 sm:px-7 sm:py-5 backdrop-blur-xl transition-colors duration-500 lg:h-full lg:overflow-hidden dark:bg-white/[0.02]">
          {/* TOP NAVIGATION BAR */}
          <header className="animate-fade-up relative z-30 flex shrink-0 flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => onSelectView(topTabs[0].id)}
              className="group flex items-center gap-5 text-left"
              title="classio. · Sunrise Public School"
            >
              <span className="flex w-11 shrink-0 items-center justify-center">
                <span className="flex h-10 w-10 items-center justify-center rounded-[12px] bg-[#18181B] text-white shadow-sm transition-all duration-300 group-hover:scale-105 group-hover:-rotate-3 group-active:scale-95 dark:bg-white dark:text-[#18181B]">
                  <BookOpen className="h-4.5 w-4.5 stroke-[2]" />
                </span>
              </span>
              <span className="-ml-2.5 text-[19px] font-semibold tracking-[-0.02em] text-[#0F172A] transition-colors duration-500 dark:text-white">
                classio<span className="text-indigo-500">.</span>
              </span>
            </button>

            {/* Center floating pill navigation with animated sliding active pill */}
            <nav
              ref={navRef}
              aria-label="Primary navigation"
              className="relative order-3 flex w-full items-center justify-start gap-1 overflow-x-auto rounded-full bg-white p-1.5 shadow-[0_6px_20px_rgba(30,27,75,0.04)] transition-colors duration-500 md:order-2 md:w-auto dark:border dark:border-white/10 dark:bg-[#181A2A]"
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
            <div className="order-2 relative flex items-center gap-2 rounded-full bg-white py-1.5 pr-1.5 pl-3 shadow-[0_6px_20px_rgba(30,27,75,0.04)] transition-colors duration-500 md:order-3 dark:border dark:border-white/10 dark:bg-[#181A2A]">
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
                <div className="animate-pop-in absolute top-13 right-0 z-50 w-72 rounded-[22px] border border-slate-100 bg-white p-3.5 shadow-xl dark:border-white/10 dark:bg-[#1F2235]">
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
                <div className="animate-pop-in absolute top-13 right-0 z-50 w-64 rounded-[22px] border border-slate-100 bg-white p-3.5 shadow-xl dark:border-white/10 dark:bg-[#1F2235]">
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
                      className="flex-1 rounded-full bg-slate-100 px-3 py-1.5 text-xs font-medium text-[#0F172A] transition hover:bg-slate-200 dark:bg-white/10 dark:text-white"
                    >
                      Reset demo
                    </button>
                    {onLogout && (
                      <button
                        type="button"
                        onClick={onLogout}
                        className="flex-1 rounded-full bg-[#18181B] px-3 py-1.5 text-xs font-medium text-white transition hover:bg-slate-800 dark:bg-white dark:text-[#18181B]"
                      >
                        Sign out
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>
          </header>

          {/* PAGE HEADER */}
          <div className="mt-4 flex shrink-0 flex-wrap items-end justify-between gap-4 md:pl-[64px]">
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

          {/* BODY: Left Floating Rail (z-40 so tooltips float cleanly above main cards!) + Main Workspace */}
          <div className="mt-4 flex min-h-0 flex-1 flex-col gap-5 md:flex-row md:items-stretch">
            <aside
              aria-label="Secondary portal tools"
              className="relative z-40 flex shrink-0 flex-row items-center justify-between gap-3 md:w-11 md:flex-col md:pb-10"
            >
              {/* Top rail pill with sliding active indicator on desktop */}
              <div className="relative flex flex-row items-center gap-1.5 overflow-x-auto rounded-full bg-white p-1.5 shadow-[0_8px_24px_rgba(30,27,75,0.05)] transition-colors duration-500 md:w-11 md:flex-col md:overflow-visible dark:border dark:border-white/10 dark:bg-[#181A2A]">
                {activeRailIndex >= 0 && (
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute top-1.5 left-1.5 hidden h-8 w-8 rounded-full bg-[#18181B] shadow-xs transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] md:block dark:bg-white"
                    style={{
                      transform: `translateY(${activeRailIndex * 38}px)`,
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
                      className={`group relative z-10 flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition-all duration-200 active:scale-90 ${
                        active
                          ? "bg-[#18181B] text-white md:bg-transparent dark:bg-white dark:text-[#18181B] md:dark:bg-transparent"
                          : "text-[#64748B] hover:scale-105 hover:bg-slate-100 hover:text-[#0F172A] dark:text-slate-400 dark:hover:bg-white/10 dark:hover:text-white"
                      }`}
                    >
                      <Icon className="h-4 w-4 stroke-[1.8]" />
                      <span className="pointer-events-none absolute left-13 z-50 hidden whitespace-nowrap rounded-full bg-[#18181B] px-3 py-1.5 text-[11px] font-medium text-white opacity-0 shadow-lg transition-all duration-200 group-hover:translate-x-0.5 group-hover:opacity-100 md:block dark:bg-white dark:text-[#18181B]">
                        {item.label}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Bottom utility pill with animated sliding Sun/Moon indicator */}
              <div className="relative flex flex-row items-center gap-1.5 rounded-full bg-white p-1.5 shadow-[0_8px_24px_rgba(30,27,75,0.05)] transition-colors duration-500 md:mt-auto md:w-11 md:flex-col dark:border dark:border-white/10 dark:bg-[#181A2A]">
                {/* Sliding Sun/Moon highlight circle on desktop */}
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute top-1.5 left-1.5 hidden h-8 w-8 rounded-full bg-[#18181B] shadow-xs transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] md:block dark:bg-white"
                  style={{
                    transform: `translateY(${darkMode ? 38 : 0}px)`,
                  }}
                />

                <button
                  type="button"
                  onClick={() => triggerThemeChange(false)}
                  aria-label="Light mode"
                  className={`group relative z-10 flex h-8 w-8 items-center justify-center rounded-full transition-all duration-300 active:scale-90 ${
                    !darkMode
                      ? "bg-[#18181B] text-white md:bg-transparent rotate-0"
                      : "text-[#64748B] hover:bg-white/10 hover:text-white -rotate-45"
                  }`}
                >
                  <Sun className="h-4 w-4 stroke-[1.8]" />
                  <span className="pointer-events-none absolute left-13 z-50 hidden whitespace-nowrap rounded-full bg-[#18181B] px-3 py-1.5 text-[11px] font-medium text-white opacity-0 shadow-lg transition-all duration-200 group-hover:translate-x-0.5 group-hover:opacity-100 md:block dark:bg-white dark:text-[#18181B]">
                    Light theme
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => triggerThemeChange(true)}
                  aria-label="Dark mode"
                  className={`group relative z-10 flex h-8 w-8 items-center justify-center rounded-full transition-all duration-300 active:scale-90 ${
                    darkMode
                      ? "bg-white text-[#18181B] md:bg-transparent rotate-0"
                      : "text-[#64748B] hover:bg-slate-100 hover:text-[#0F172A] rotate-12"
                  }`}
                >
                  <Moon className="h-4 w-4 stroke-[1.8]" />
                  <span className="pointer-events-none absolute left-13 z-50 hidden whitespace-nowrap rounded-full bg-[#18181B] px-3 py-1.5 text-[11px] font-medium text-white opacity-0 shadow-lg transition-all duration-200 group-hover:translate-x-0.5 group-hover:opacity-100 md:block dark:bg-white dark:text-[#18181B]">
                    Dark theme
                  </span>
                </button>

                <div className="h-4 w-px bg-slate-200/80 md:h-px md:w-5 dark:bg-white/10" />

                <button
                  type="button"
                  onClick={onResetDemo}
                  aria-label="Reset demo"
                  className="group relative flex h-8 w-8 items-center justify-center rounded-full text-[#64748B] transition-all duration-200 hover:rotate-[-35deg] hover:bg-slate-100 hover:text-[#0F172A] active:scale-90 dark:text-slate-400 dark:hover:bg-white/10 dark:hover:text-white"
                >
                  <RotateCcw className="h-3.5 w-3.5 stroke-[1.8]" />
                  <span className="pointer-events-none absolute left-13 z-50 hidden whitespace-nowrap rounded-full bg-[#18181B] px-3 py-1.5 text-[11px] font-medium text-white opacity-0 shadow-lg transition-all duration-200 group-hover:translate-x-0.5 group-hover:opacity-100 md:block dark:bg-white dark:text-[#18181B]">
                    Reset demo
                  </span>
                </button>
                {onLogout && (
                  <button
                    type="button"
                    onClick={onLogout}
                    aria-label="Sign out"
                    className="group relative flex h-8 w-8 items-center justify-center rounded-full text-[#64748B] transition-all duration-200 hover:bg-rose-50 hover:text-rose-600 active:scale-90 dark:text-slate-400 dark:hover:bg-rose-500/15 dark:hover:text-rose-300"
                  >
                    <LogOut className="h-3.5 w-3.5 stroke-[1.8]" />
                    <span className="pointer-events-none absolute left-13 z-50 hidden whitespace-nowrap rounded-full bg-[#18181B] px-3 py-1.5 text-[11px] font-medium text-white opacity-0 shadow-lg transition-all duration-200 group-hover:translate-x-0.5 group-hover:opacity-100 md:block dark:bg-white dark:text-[#18181B]">
                      Sign out
                    </span>
                  </button>
                )}
              </div>
            </aside>

            {/* MAIN WORKSPACE */}
            <main className="relative z-10 flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
              <div key={activeView} className="animate-tab-enter flex min-h-0 flex-1 flex-col">
                {children}
              </div>
            </main>
          </div>
        </div>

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
