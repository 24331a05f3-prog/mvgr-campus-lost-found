import React, { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import {
  Bell,
  Building2,
  ClipboardList,
  LogOut,
  Mail,
  Menu,
  MessageSquare,
  Moon,
  Search,
  Shield,
  Sun,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { portalService } from '../services/portalService';
import { EmailOutboxEntry } from '../types/models';
import { timeAgo } from '../utils/dateUtils';

export function Layout({ children }: { children: React.ReactNode }) {
  const {
    user,
    config,
    notifications,
    unreadCount,
    demoMode,
    darkMode,
    toggleDarkMode,
    refreshUserAndNotifications,
    signOut,
  } = useAuth();
  const navigate = useNavigate();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [outboxOpen, setOutboxOpen] = useState(false);
  const [outboxEmails, setOutboxEmails] = useState<EmailOutboxEntry[]>([]);

  const handleOpenOutbox = async () => {
    const emails = await portalService.listEmailOutbox();
    setOutboxEmails(emails);
    setOutboxOpen(true);
  };

  const handleNotificationClick = async (id: string, link: string) => {
    if (user) {
      await portalService.markNotificationRead(user.uid, id);
      await refreshUserAndNotifications();
    }
    setNotifOpen(false);
    navigate(link);
  };

  const handleMarkAllRead = async () => {
    if (!user) return;
    await portalService.markAllNotificationsRead(user.uid);
    await refreshUserAndNotifications();
  };

  const navLinkClass = ({ isActive }: { isActive: boolean }) =>
    `px-3 py-2 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
      isActive
        ? 'bg-white/15 text-white'
        : 'text-navy-100 hover:bg-white/10 hover:text-white'
    }`;

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-slate-950">
      {/* Top Navbar */}
      <header className="sticky top-0 z-40 bg-navy-800 text-white shadow-md border-b border-navy-700">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex h-16 items-center justify-between gap-3">
            {/* Brand */}
            <Link
              to="/"
              className="flex items-center gap-2.5 focus-visible:outline-white rounded-md"
            >
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-crimson-600 font-extrabold text-white shadow-sm">
                M
              </div>
              <div className="leading-tight">
                <span className="block text-sm sm:text-base font-bold tracking-tight">
                  Campus Lost &amp; Found
                </span>
                <span className="block text-[11px] text-navy-200">
                  {config.collegeName}
                </span>
              </div>
            </Link>

            {/* Desktop Navigation */}
            {user && (
              <nav aria-label="Main navigation" className="hidden lg:flex items-center gap-1">
                <NavLink to="/" end className={navLinkClass}>
                  Home
                </NavLink>
                <NavLink to="/browse/lost" className={navLinkClass}>
                  Lost Items
                </NavLink>
                <NavLink to="/browse/found" className={navLinkClass}>
                  Found Items
                </NavLink>
                <NavLink to="/my-reports" className={navLinkClass}>
                  My Past Reports
                </NavLink>
                <NavLink to="/messages" className={navLinkClass}>
                  Messages
                </NavLink>
                {(user.role === 'staff' || user.role === 'admin') && (
                  <NavLink to="/office" className={navLinkClass}>
                    <span className="inline-flex items-center gap-1">
                      <Building2 className="h-4 w-4 text-crimson-300" />
                      Office Desk
                    </span>
                  </NavLink>
                )}
                {user.role === 'admin' && (
                  <NavLink to="/admin" className={navLinkClass}>
                    <span className="inline-flex items-center gap-1">
                      <Shield className="h-4 w-4 text-amber-300" />
                      Admin
                    </span>
                  </NavLink>
                )}
              </nav>
            )}

            {/* Right Controls */}
            <div className="flex items-center gap-1.5 sm:gap-2">
              {demoMode && (
                <button
                  type="button"
                  onClick={handleOpenOutbox}
                  className="hidden sm:inline-flex items-center gap-1.5 rounded-lg bg-navy-700 hover:bg-navy-600 px-2.5 py-1.5 text-xs font-medium text-navy-100 border border-navy-600 transition"
                  title="Inspect simulated emails sent by the portal"
                >
                  <Mail className="h-3.5 w-3.5 text-amber-300" />
                  <span>Demo Emails</span>
                </button>
              )}

              <button
                type="button"
                onClick={toggleDarkMode}
                aria-label={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
                className="p-2 rounded-lg text-navy-100 hover:bg-white/10 transition touch-target flex items-center justify-center"
              >
                {darkMode ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
              </button>

              {user && (
                <>
                  {/* Notification Bell */}
                  <div className="relative">
                    <button
                      type="button"
                      onClick={() => setNotifOpen((o) => !o)}
                      aria-label={`Notifications (${unreadCount} unread)`}
                      className="relative p-2 rounded-lg text-navy-100 hover:bg-white/10 transition touch-target flex items-center justify-center"
                    >
                      <Bell className="h-5 w-5" />
                      {unreadCount > 0 && (
                        <span className="absolute top-1.5 right-1.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-crimson-600 px-1 text-[10px] font-bold text-white">
                          {unreadCount}
                        </span>
                      )}
                    </button>

                    {notifOpen && (
                      <div className="absolute right-0 mt-2 w-80 sm:w-96 rounded-xl bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xl border border-slate-200 dark:border-slate-700 overflow-hidden z-50">
                        <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60">
                          <span className="text-sm font-semibold">Notifications</span>
                          {unreadCount > 0 && (
                            <button
                              type="button"
                              onClick={handleMarkAllRead}
                              className="text-xs font-medium text-navy-600 dark:text-navy-300 hover:underline"
                            >
                              Mark all read
                            </button>
                          )}
                        </div>
                        <div className="max-h-80 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
                          {notifications.length === 0 ? (
                            <p className="p-6 text-center text-sm text-slate-500">
                              No notifications yet.
                            </p>
                          ) : (
                            notifications.slice(0, 10).map((n) => (
                              <button
                                key={n.id}
                                type="button"
                                onClick={() => handleNotificationClick(n.id, n.link)}
                                className={`w-full text-left px-4 py-3 hover:bg-slate-50 dark:hover:bg-slate-800/70 transition ${
                                  !n.read ? 'bg-navy-50/70 dark:bg-navy-900/30' : ''
                                }`}
                              >
                                <div className="flex items-start justify-between gap-2">
                                  <p className="text-sm font-semibold">{n.title}</p>
                                  <span className="text-[11px] text-slate-400 shrink-0">
                                    {timeAgo(n.createdAt)}
                                  </span>
                                </div>
                                <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                                  {n.body}
                                </p>
                              </button>
                            ))
                          )}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* User Identity Pill + Sign Out */}
                  <div className="hidden md:flex items-center gap-2 pl-2 border-l border-navy-700">
                    <div className="text-right leading-tight">
                      <p className="text-xs font-semibold text-white truncate max-w-[140px]">
                        {user.displayName}
                      </p>
                      <p className="text-[11px] text-navy-200 capitalize">
                        {user.role === 'staff' ? user.officeName || 'Office Staff' : user.role}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => signOut().then(() => navigate('/login'))}
                      title="Sign out"
                      className="p-2 rounded-lg text-navy-200 hover:bg-white/10 hover:text-white transition"
                    >
                      <LogOut className="h-4 w-4" />
                    </button>
                  </div>

                  {/* Mobile Menu Toggle */}
                  <button
                    type="button"
                    onClick={() => setMobileMenuOpen((v) => !v)}
                    aria-label="Toggle navigation menu"
                    className="lg:hidden p-2 rounded-lg text-navy-100 hover:bg-white/10 touch-target flex items-center justify-center"
                  >
                    {mobileMenuOpen ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
                  </button>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Mobile Drawer */}
        {user && mobileMenuOpen && (
          <div className="lg:hidden border-t border-navy-700 bg-navy-900 px-4 py-3 space-y-1">
            <div className="pb-2 mb-2 border-b border-navy-700 flex items-center justify-between">
              <div>
                <p className="text-sm font-semibold">{user.displayName}</p>
                <p className="text-xs text-navy-300">{user.email}</p>
              </div>
              <span className="rounded-full bg-navy-700 px-2.5 py-0.5 text-xs font-semibold uppercase">
                {user.role}
              </span>
            </div>
            <Link
              to="/"
              onClick={() => setMobileMenuOpen(false)}
              className="flex items-center gap-2 px-3 py-2.5 rounded-lg text-sm font-medium hover:bg-white/10"
            >
              Home
            </Link>
            <Link
              to="/browse/lost"
              onClick={() => setMobileMenuOpen(false)}
              className="flex items-center gap-2 px-3 py-2.5 rounded-lg text-sm font-medium hover:bg-white/10"
            >
              <Search className="h-4 w-4" /> Browse Lost Items
            </Link>
            <Link
              to="/browse/found"
              onClick={() => setMobileMenuOpen(false)}
              className="flex items-center gap-2 px-3 py-2.5 rounded-lg text-sm font-medium hover:bg-white/10"
            >
              <Search className="h-4 w-4" /> Browse Found Items
            </Link>
            <Link
              to="/my-reports"
              onClick={() => setMobileMenuOpen(false)}
              className="flex items-center gap-2 px-3 py-2.5 rounded-lg text-sm font-medium hover:bg-white/10"
            >
              <ClipboardList className="h-4 w-4" /> My Past Reports &amp; Claims
            </Link>
            <Link
              to="/messages"
              onClick={() => setMobileMenuOpen(false)}
              className="flex items-center gap-2 px-3 py-2.5 rounded-lg text-sm font-medium hover:bg-white/10"
            >
              <MessageSquare className="h-4 w-4" /> Portal Messages
            </Link>
            {(user.role === 'staff' || user.role === 'admin') && (
              <Link
                to="/office"
                onClick={() => setMobileMenuOpen(false)}
                className="flex items-center gap-2 px-3 py-2.5 rounded-lg text-sm font-medium text-crimson-200 hover:bg-white/10"
              >
                <Building2 className="h-4 w-4" /> Department Office Desk
              </Link>
            )}
            {user.role === 'admin' && (
              <Link
                to="/admin"
                onClick={() => setMobileMenuOpen(false)}
                className="flex items-center gap-2 px-3 py-2.5 rounded-lg text-sm font-medium text-amber-200 hover:bg-white/10"
              >
                <Shield className="h-4 w-4" /> Admin Panel
              </Link>
            )}
            {demoMode && (
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  handleOpenOutbox();
                }}
                className="w-full flex items-center gap-2 px-3 py-2.5 rounded-lg text-sm font-medium text-amber-200 hover:bg-white/10"
              >
                <Mail className="h-4 w-4" /> View Demo Email Outbox
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                signOut().then(() => navigate('/login'));
              }}
              className="w-full flex items-center gap-2 px-3 py-2.5 rounded-lg text-sm font-medium text-red-200 hover:bg-white/10"
            >
              <LogOut className="h-4 w-4" /> Sign Out
            </button>
          </div>
        )}
      </header>

      {/* Main Content */}
      <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
        {children}
      </main>

      {/* Footer */}
      <footer className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 py-5 text-center text-xs text-slate-500 dark:text-slate-400">
        <div className="max-w-7xl mx-auto px-4 flex flex-col sm:flex-row items-center justify-between gap-2">
          <p>
            Campus Lost &amp; Found Portal • {config.collegeName} (Only{' '}
            <code className="font-mono text-navy-700 dark:text-navy-300">
              @{config.collegeDomain}
            </code>{' '}
            accounts)
          </p>
          <p>Privacy-first: Emails &amp; hidden verification details are never exposed publicly.</p>
        </div>
      </footer>

      {/* Demo Email Outbox Inspector Modal */}
      {outboxOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Demo Email Outbox"
        >
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-2xl w-full max-h-[85vh] flex flex-col shadow-2xl border border-slate-200 dark:border-slate-700">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800">
              <div>
                <h2 className="text-lg font-bold">Simulated Email Outbox (Demo Mode)</h2>
                <p className="text-xs text-slate-500">
                  In production, these emails are sent via Resend / Firebase Trigger Email.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setOutboxOpen(false)}
                className="p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
                aria-label="Close email outbox"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="p-5 overflow-y-auto space-y-3">
              {outboxEmails.length === 0 ? (
                <p className="text-sm text-slate-500 text-center py-8">No emails dispatched yet.</p>
              ) : (
                outboxEmails.map((m) => (
                  <div
                    key={m.id}
                    className="rounded-xl border border-slate-200 dark:border-slate-700 p-4 bg-slate-50 dark:bg-slate-800/50"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 mb-1">
                      <span>
                        To: <strong className="text-slate-800 dark:text-slate-200">{m.toEmail}</strong>
                      </span>
                      <span className="rounded bg-navy-100 dark:bg-navy-900 text-navy-800 dark:text-navy-200 px-2 py-0.5 font-medium">
                        {m.eventType}
                      </span>
                    </div>
                    <p className="text-sm font-semibold text-navy-900 dark:text-white">{m.subject}</p>
                    <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">{m.text}</p>
                    <p className="text-[11px] text-slate-400 mt-2">{timeAgo(m.sentAt)}</p>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
