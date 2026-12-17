"use client";

import {
  useEffect,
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
  PanelLeftClose,
  PanelLeftOpen,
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

// Include unnamed controlled inputs (timetable) and unchecked boxes, which FormData skips.
function formSnapshot(panel: HTMLDivElement | null) {
  const fields = panel?.querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>(
    "form input, form select, form textarea",
  );
  return JSON.stringify(Array.from(fields ?? [], field =>
    field.type === "checkbox" || field.type === "radio" ? (field as HTMLInputElement).checked : field.value
  ));
}

export function SharedModalBackdrop({
  title,
  subtitle,
  onClose,
  children,
  drawer = false,
  protectEdits = false,
  busy = false,
}: {
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: ReactNode;
  drawer?: boolean;
  protectEdits?: boolean;
  busy?: boolean;
}) {
  const panelRef = useRef<HTMLDivElement>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const original = useRef<string | null>(null);
  const hasChanges = () => original.current !== null && formSnapshot(panelRef.current) !== original.current;
  function requestClose() {
    if (busy) return;
    if (hasChanges() && !window.confirm("Discard unsaved changes?")) return;
    onClose();
  }
  const onCloseRef = useRef(requestClose);
  onCloseRef.current = requestClose;

  useEffect(() => {
    if (!protectEdits) return;
    original.current = formSnapshot(panelRef.current);
    function warn(event: BeforeUnloadEvent) {
      if (!hasChanges()) return;
      event.preventDefault();
      event.returnValue = true;
    }
    window.addEventListener("beforeunload", warn);
    return () => {
      original.current = null;
      window.removeEventListener("beforeunload", warn);
    };
  }, [protectEdits]);

  useEffect(() => {
    const previous = typeof document !== "undefined" ? (document.activeElement as HTMLElement | null) : null;
    const dialog = dialogRef.current;
    dialog?.showModal();
    panelRef.current?.focus();
    const handleKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented || (dialog && !dialog.contains(document.activeElement))) return;
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        if (event.repeat) return;
        onCloseRef.current();
        return;
      }
      if (event.key === "Tab" && panelRef.current) {
        const focusable = Array.from(
          panelRef.current.querySelectorAll<HTMLElement>(
            'a[href], button, textarea, input, select, [tabindex]',
          ),
        ).filter(el => el.tabIndex >= 0 && !el.matches(":disabled") && !el.closest("[inert]") &&
          el.getClientRects().length > 0 && getComputedStyle(el).visibility === "visible");
        if (focusable.length === 0) {
          event.preventDefault();
          panelRef.current.focus();
          return;
        }
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (event.shiftKey && (document.activeElement === first || document.activeElement === panelRef.current)) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener("keydown", handleKey);
    return () => {
      window.removeEventListener("keydown", handleKey);
      dialog?.close();
      if (previous && typeof previous.focus === "function") {
        previous.focus();
      }
    };
  }, []);

  return (
    <dialog
      ref={dialogRef}
      onCancel={event => { event.preventDefault(); requestClose(); }}
      className="animate-backdrop-in fixed inset-0 m-0 h-dvh max-h-none w-full max-w-none items-center justify-center bg-slate-950/35 p-2 text-inherit backdrop-blur-xs open:flex backdrop:bg-transparent sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={(e) => {
        if (e.target === e.currentTarget) requestClose();
      }}
      onReset={(event) => {
        if (!protectEdits) return;
        event.preventDefault();
        requestClose();
      }}
    >
      <div
        ref={panelRef}
        tabIndex={-1}
        className={`relative flex max-h-[calc(100dvh-2.5rem)] min-w-0 flex-col overflow-hidden rounded-[28px] border border-white/80 bg-white text-slate-900 shadow-[0_24px_64px_-12px_rgba(15,23,42,0.24)] focus:outline-none dark:border-white/[0.08] dark:bg-[#17162B] dark:text-slate-100 ${drawer
          ? "animate-drawer-in ml-auto h-full max-h-[92vh] w-full max-w-lg"
          : "animate-pop-in w-full max-w-lg"
          }`}
      >
        <div className="flex shrink-0 items-start justify-between gap-3 border-b border-slate-100 p-4 sm:px-6 sm:py-5 dark:border-white/10">
          <div className="min-w-0 wrap-anywhere">
            <h3 className="text-lg font-medium tracking-tight text-[#0F172A] dark:text-white">{title}</h3>
            {subtitle && <p className="mt-0.5 text-xs text-[#64748B] dark:text-slate-400">{subtitle}</p>}
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={requestClose}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-100 text-[#64748B] transition hover:rotate-90 hover:bg-slate-200 hover:text-[#0F172A] dark:bg-white/10 dark:text-slate-300 dark:hover:bg-white/15"
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="classio-scroll min-h-0 flex-1 overscroll-contain overflow-y-auto p-4 sm:px-6 sm:py-5">
          {protectEdits ? <fieldset className="min-w-0" disabled={busy}>{children}</fieldset> : children}
        </div>
      </div>
    </dialog>
  );
}

const LAVENDER_CANVAS = {
  light:
    "radial-gradient(circle at 92% 20%, rgba(255,255,255,0.68) 0%, transparent 48%), radial-gradient(circle at 6% 82%, rgba(255,255,255,0.45) 0%, transparent 42%), linear-gradient(110deg, rgba(255,255,255,0.36) 0%, rgba(255,255,255,0.46) 72%, rgba(255,255,255,0.72) 100%), #DB9DE3",
  dark: "linear-gradient(rgba(13,11,24,0.72), rgba(13,11,24,0.72)), #241628",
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
  signingOut = false,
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
  topTabs?: NavTabItem<TView>[];
  railItems: RailNavItem<TView>[];
  pageTitle: string;
  pageSubtitle: string;
  headerActions?: ReactNode;
  darkMode: boolean;
  onToggleDarkMode: (dark: boolean) => void;
  onResetDemo?: () => void;
  onLogout?: () => void;
  signingOut?: boolean;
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
  const notificationButton = useRef<HTMLButtonElement>(null);
  const profileButton = useRef<HTMLButtonElement>(null);
  const popover = useRef<HTMLDivElement>(null);
  const workspace = useRef<HTMLElement>(null);

  useEffect(() => {
    if (!notificationsOpen && !profileOpen) return;
    const trigger = notificationsOpen ? notificationButton.current : profileButton.current;
    function dismiss() {
      setNotificationsOpen(false);
      setProfileOpen(false);
    }
    function handleOutside(event: Event) {
      if (event.target instanceof Node && !popover.current?.contains(event.target) && !trigger?.contains(event.target)) dismiss();
    }
    function handleEscape(event: KeyboardEvent) {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      event.preventDefault();
      dismiss();
      trigger?.focus();
    }
    const panel = popover.current;
    if (panel) (panel.querySelector<HTMLElement>("button:enabled") ?? panel).focus();
    document.addEventListener("keydown", handleEscape);
    document.addEventListener("focusin", handleOutside);
    document.addEventListener("pointerdown", handleOutside);
    return () => {
      document.removeEventListener("keydown", handleEscape);
      document.removeEventListener("focusin", handleOutside);
      document.removeEventListener("pointerdown", handleOutside);
    };
  }, [notificationsOpen, profileOpen]);

  const [sidebarHovered, setSidebarHovered] = useState(false);
  const [sidebarPinned, setSidebarPinned] = useState(false);
  const [keyboardNav, setKeyboardNav] = useState(false);
  const sidebarCollapsed = !(sidebarHovered || sidebarPinned || keyboardNav);
  const [isThemeMorphing, setIsThemeMorphing] = useState(false);
  const [rippleWave, setRippleWave] = useState<{ x: number; y: number; size: number; dark: boolean; key: number } | null>(null);

  // Circular ripple reveal from clicked Sun/Moon button on Light <-> Dark switch
  const triggerThemeChange = (nextDark: boolean, event: MouseEvent<HTMLButtonElement>) => {
    if (nextDark === darkMode) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      onToggleDarkMode(nextDark);
      return;
    }

    const rect = event.currentTarget.getBoundingClientRect();
    const x = rect.left + rect.width / 2;
    const y = rect.top + rect.height / 2;
    const maxRadius = Math.hypot(
      Math.max(x, window.innerWidth - x),
      Math.max(y, window.innerHeight - y)
    );

    setRippleWave({ x, y, size: (maxRadius * 2) / 120, dark: nextDark, key: Date.now() });

    const startViewTransition = (
      document as Document & {
        startViewTransition?: (cb: () => void) => { ready: Promise<void> };
      }
    ).startViewTransition?.bind(document);

    if (startViewTransition) {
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
        .catch(() => { });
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

  const firstRailItem = railItems[0];
  const groupedRailItems = railItems.slice(1);

  const renderSidebarItem = (item: RailNavItem<TView>) => {
    const Icon = item.icon;
    const active = activeView === item.id;
    return (
      <button
        key={item.id}
        type="button"
        onClick={() => { onSelectView(item.id); workspace.current?.focus(); }}
        aria-label={item.label}
        aria-current={active ? "page" : undefined}
        title={sidebarCollapsed ? item.label : undefined}
        className={`group relative flex w-auto shrink-0 items-center gap-2.5 lg:w-full rounded-full transition-all duration-200 ${
          sidebarCollapsed ? "justify-center" : "justify-start"
        }`}
      >
        <span
          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition-all duration-200 ${
            active
              ? "bg-[#18181B] text-white shadow-[0_6px_14px_rgba(15,23,42,0.18)] dark:bg-white dark:text-[#18181B]"
              : "text-[#64748B] group-hover:bg-slate-100 group-hover:text-[#0F172A] dark:text-slate-400 dark:group-hover:bg-white/[0.08] dark:group-hover:text-white"
          }`}
        >
          <Icon className="h-[17px] w-[17px] stroke-[1.8]" />
        </span>
        <span className="hidden whitespace-nowrap pr-2 text-xs font-medium max-lg:group-focus-visible:block">{item.label}</span>
        {!sidebarCollapsed && (
          <span
            className={`hidden flex-1 truncate rounded-full lg:block px-3.5 py-2 text-left text-[12.5px] font-medium transition-all duration-200 ${
              active
                ? "bg-[#18181B] font-semibold text-white shadow-xs dark:bg-white dark:text-[#18181B]"
                : "text-[#475569] group-hover:bg-slate-100 group-hover:text-[#0F172A] dark:text-slate-300 dark:group-hover:bg-white/[0.06] dark:group-hover:text-white"
            }`}
          >
            {item.label}
          </span>
        )}
      </button>
    );
  };

  return (
    <div className={`${darkMode ? "dark" : ""} ${isThemeMorphing ? "theme-morphing" : ""}`}>
      <a href="#classio-workspace" className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-xl focus:bg-white focus:p-3 focus:text-indigo-800">Skip to workspace</a>
      <div
        className="classio-dashboard relative flex min-h-dvh w-full min-w-0 transition-[background] duration-500"
        style={{ background: darkMode ? LAVENDER_CANVAS.dark : LAVENDER_CANVAS.light }}
      >
        <div className="classio-dashboard-frame relative z-10 flex w-full min-w-0 flex-1 flex-col gap-4 px-3 py-4 sm:px-6 sm:py-5 lg:flex-row lg:gap-5">
          {/* LEFT HOVER-TO-EXPAND SIDEBAR */}
          <div
            className={`classio-dashboard-rail relative z-40 min-h-0 min-w-0 shrink-0 transition-[width] duration-200 ease-out ${
              sidebarCollapsed ? "lg:w-[68px]" : "lg:w-[244px]"
            }`}
          >
            <aside
              aria-label="Primary navigation"
              onMouseEnter={() => setSidebarHovered(window.matchMedia("(hover: hover) and (min-width: 64rem)").matches)}
              onMouseLeave={() => setSidebarHovered(false)}
              className={`flex h-full min-h-0 w-full min-w-0 flex-row items-center justify-between gap-3 rounded-[24px] border border-white/95 bg-white p-3 text-[#475569] transition-[box-shadow,background-color] duration-200 ease-out lg:flex-col lg:items-stretch lg:justify-between dark:border-white/[0.08] dark:bg-[#161528]/95 dark:text-slate-300 ${
                sidebarCollapsed
                  ? "shadow-[0_12px_32px_-8px_rgba(30,27,75,0.06)]"
                  : "shadow-[0_20px_48px_-10px_rgba(15,23,42,0.16)]"
              }`}
            >
              {/* Brand */}
              <button
                type="button"
                onClick={() => {
                  const home = railItems[0]?.id ?? topTabs?.[0]?.id;
                  if (home) { onSelectView(home); workspace.current?.focus(); }
                }}
                className={`group flex items-center gap-3 text-left ${
                  sidebarCollapsed ? "lg:justify-center" : "px-1 pt-1"
                }`}
                aria-label="Workspace home" title="Workspace home"
              >
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#18181B] text-white shadow-sm transition-transform duration-300 group-hover:scale-105 dark:bg-white dark:text-[#18181B]">
                  <BookOpen className="h-[18px] w-[18px] stroke-[2]" />
                </span>
                {!sidebarCollapsed && (
                  <span className="hidden whitespace-nowrap text-[18px] font-semibold tracking-[-0.02em] text-[#0F172A] lg:inline dark:text-white">
                    classio<span className="text-indigo-500">.</span>
                  </span>
                )}
              </button>

              {/* Navigation items */}
              <nav
                aria-label="Portal sections"
                onFocus={event => setKeyboardNav(event.target.matches(":focus-visible"))}
                onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setKeyboardNav(false); }}
                className="classio-scroll flex min-h-0 min-w-0 flex-1 flex-row items-center gap-1.5 overflow-x-auto lg:my-auto lg:flex-none lg:flex-col lg:items-stretch lg:gap-2.5 lg:overflow-x-hidden lg:overflow-y-auto"
              >
                {firstRailItem && <div className="shrink-0">{renderSidebarItem(firstRailItem)}</div>}

                {groupedRailItems.length > 0 && (
                  <div className="flex shrink-0 flex-row gap-1.5 lg:shrink rounded-2xl bg-[#F5F6FA] p-1.5 lg:flex-col lg:gap-1.5 dark:bg-white/[0.04]">
                    {groupedRailItems.map(renderSidebarItem)}
                  </div>
                )}
              </nav>

              {/* Pin / Unpin toggle */}
              <button
                type="button"
                onClick={() => setSidebarPinned((prev) => !prev)}
                aria-pressed={sidebarPinned}
                aria-label={sidebarPinned ? "Unpin sidebar" : "Pin sidebar open"}
                title={sidebarPinned ? "Unpin sidebar" : "Pin sidebar open"}
                className={`hidden items-center gap-2.5 rounded-full py-1.5 text-[#64748B] transition hover:text-[#0F172A] lg:flex dark:text-slate-400 dark:hover:text-white ${
                  sidebarCollapsed ? "justify-center" : "px-1"
                }`}
              >
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#F5F6FA] text-[#334155] dark:bg-white/[0.06] dark:text-slate-300">
                  {sidebarPinned ? (
                    <PanelLeftClose className="h-4 w-4" />
                  ) : (
                    <PanelLeftOpen className="h-4 w-4" />
                  )}
                </span>
                {!sidebarCollapsed && (
                  <span className="whitespace-nowrap text-[12.5px] font-medium text-[#475569] dark:text-slate-300">
                    {sidebarPinned ? "Collapse Sidebar" : "Pin Sidebar"}
                  </span>
                )}
              </button>
            </aside>
          </div>

          {/* RIGHT WORKSPACE COLUMN */}
          <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-4">
            {/* TOP UTILITY BAR */}
            <header className="animate-fade-up relative z-30 flex shrink-0 flex-wrap items-center justify-between gap-4">
              <div key={activeView} className="animate-fade-up min-w-0 wrap-anywhere">
                <h1 className="break-words text-[clamp(1.6rem,5vw,2.25rem)] font-medium leading-[1.12] tracking-[-0.03em] text-[#0F172A] transition-colors duration-500 dark:text-white">
                  {pageTitle}
                </h1>
                <p className="mt-1 text-[12.5px] font-normal text-slate-600 transition-colors duration-500 dark:text-slate-300">
                  {pageSubtitle}
                </p>
              </div>

              <div className="flex min-w-0 max-w-full flex-wrap items-center gap-3 max-lg:w-full">
                {headerActions && <div className="flex flex-wrap items-center gap-2">{headerActions}</div>}

                {/* Right unified white capsule pill */}
                <div className="relative ml-auto flex min-w-0 max-w-full items-center gap-2 rounded-full bg-white py-1.5 pr-1.5 pl-3 shadow-[0_6px_20px_rgba(30,27,75,0.04)] transition-colors duration-500 dark:border dark:border-white/[0.08] dark:bg-[#161528]">
                  {onOpenSearch && (
                    <button
                      type="button"
                      onClick={onOpenSearch}
                      className="flex h-8 w-8 items-center justify-center rounded-full text-[#334155] transition duration-200 hover:scale-110 hover:bg-slate-100 hover:text-[#0F172A] active:scale-95 dark:text-slate-200 dark:hover:bg-white/10 dark:hover:text-white"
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
                    className="group relative flex h-8 w-8 items-center justify-center rounded-full text-[#334155] transition duration-200 hover:scale-110 hover:bg-slate-100 hover:text-[#0F172A] active:scale-95 dark:text-slate-200 dark:hover:bg-white/10 dark:hover:text-white"
                    ref={notificationButton}
                    aria-expanded={notificationsOpen}
                    aria-controls={notificationsOpen ? "classio-notifications" : undefined}
                    aria-label="Notifications"
                    title="Notifications"
                  >
                    <Bell className="animate-bell-hover h-4 w-4" />
                    {notifications.length > 0 && (
                      <span className="absolute top-1.5 right-1.5 h-2 w-2 rounded-full bg-rose-500 ring-2 ring-white dark:ring-[#181A2A]" />
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={(e) => triggerThemeChange(!darkMode, e)}
                    className="flex h-8 w-8 items-center justify-center rounded-full text-[#334155] transition duration-200 hover:scale-110 hover:bg-slate-100 hover:text-[#0F172A] active:scale-95 dark:text-slate-200 dark:hover:bg-white/10 dark:hover:text-white"
                    aria-label={darkMode ? "Switch to light mode" : "Switch to dark mode"}
                    title={darkMode ? "Switch to light mode" : "Switch to dark mode"}
                  >
                    {darkMode ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
                  </button>

                  <span className="hidden min-w-0 truncate sm:inline-block rounded-full bg-[#F5F6FA] px-3 py-1 text-[11.5px] font-medium text-[#334155] transition-colors duration-500 dark:bg-white/10 dark:text-slate-200">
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
                    ref={profileButton}
                    aria-expanded={profileOpen}
                    aria-controls={profileOpen ? "classio-profile" : undefined}
                    aria-label="Profile and role menu"
                  >
                    {avatarInitials}
                  </button>

                  {notificationsOpen && (
                    <div ref={popover} id="classio-notifications" role="region" aria-label="Notifications" tabIndex={-1} className="animate-pop-in absolute top-13 right-0 z-50 w-72 wrap-anywhere text-slate-900 dark:text-slate-100 max-h-[58dvh] max-w-[calc(100vw-1.5rem)] overflow-y-auto rounded-[22px] border border-slate-100 bg-white p-3.5 shadow-xl dark:border-white/[0.08] dark:bg-[#1C1A32]">
                      <div className="flex items-center justify-between">
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                          Notifications
                        </p>
                        <button
                          type="button"
                          onClick={() => { setNotificationsOpen(false); notificationButton.current?.focus(); }}
                          className="text-xs font-medium text-indigo-600 dark:text-indigo-300"
                        >
                          Close
                        </button>
                      </div>
                      <div className="mt-2.5 space-y-2">
                        {!notifications.length && <p className="text-sm">No new notifications.</p>}
                        {notifications.map((note) => (
                          <button
                            key={note.id}
                            type="button"
                            onClick={() => {
                              setNotificationsOpen(false);
                              notificationButton.current?.focus();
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
                    <div ref={popover} id="classio-profile" role="region" aria-label="Profile and role menu" tabIndex={-1} className="animate-pop-in absolute top-13 right-0 z-50 w-72 wrap-anywhere max-h-[58dvh] max-w-[calc(100vw-1.5rem)] overflow-y-auto rounded-[22px] border border-slate-100 bg-white p-3.5 shadow-xl dark:border-white/[0.08] dark:bg-[#1C1A32]">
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
                          <div className="grid grid-cols-1 gap-1 rounded-2xl bg-[#F5F6FA] p-1 dark:bg-white/5">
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
                                className={`rounded-full py-1 text-[11px] font-medium transition ${currentRole === roleOption.id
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

                      <div className="mt-3 flex flex-wrap gap-2 border-t border-slate-100 pt-2.5 dark:border-white/10">
                        {onResetDemo && (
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
                        )}
                        {onLogout && (
                          <button
                            type="button"
                            onClick={onLogout}
                            disabled={signingOut}
                            className="flex flex-1 items-center justify-center gap-1.5 rounded-full bg-[#18181B] px-3 py-1.5 text-xs font-medium text-white transition hover:bg-slate-800 disabled:opacity-60 dark:bg-white dark:text-[#18181B]"
                          >
                            <LogOut className="h-3.5 w-3.5" />
                            {signingOut ? "Signing out…" : "Sign out"}
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </header>

            {/* MAIN WORKSPACE */}
            <main id="classio-workspace" ref={workspace} tabIndex={-1} aria-label={railItems.find(item => item.id === activeView)?.label ?? pageTitle} className="relative z-10 flex min-h-0 min-w-0 flex-1 flex-col overflow-auto">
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
            className="animate-toast-in fixed right-5 bottom-5 z-50 flex max-w-[calc(100vw-2.5rem)] wrap-anywhere items-center gap-2 rounded-full bg-[#18181B] px-4 py-2.5 text-xs font-medium text-white shadow-xl dark:bg-white dark:text-[#18181B]"
          >
            <Sparkles className="h-3.5 w-3.5 text-indigo-400 dark:text-indigo-600" />
            <span>{toast}</span>
          </div>
        )}
      </div>
    </div>
  );
}
