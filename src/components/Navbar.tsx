'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Check, ChevronDown, FileText, Loader2 } from 'lucide-react';
import { getInitials } from '@/lib/client-types';
import { useUser } from './UserProvider';

export function Navbar() {
  const { currentUser, users, loadingUsers, switchingUser, switchUser } =
    useUser();
  const [menuOpen, setMenuOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) return;

    function handleClickOutside(event: MouseEvent) {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(event.target as Node)
      ) {
        setMenuOpen(false);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setMenuOpen(false);
      }
    }

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [menuOpen]);

  return (
    <header className="sticky top-0 z-30 h-14 border-b border-slate-200 bg-white/95 backdrop-blur">
      <div className="mx-auto flex h-full max-w-6xl items-center justify-between px-4 sm:px-6">
        <Link
          href="/"
          className="group flex items-center gap-2.5 rounded-lg py-1 pr-2 transition-colors hover:opacity-90"
        >
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600 text-white shadow-xs transition-transform group-hover:scale-[1.03]">
            <FileText className="h-4 w-4" />
          </span>
          <div className="flex items-baseline gap-2">
            <span className="text-base font-semibold tracking-tight text-slate-900">
              Ajaia Docs
            </span>
          </div>
        </Link>

        <div className="relative" ref={dropdownRef}>
          {loadingUsers || !currentUser ? (
            <div className="flex h-9 w-48 animate-pulse items-center gap-2 rounded-full border border-slate-200 bg-slate-100 px-3" />
          ) : (
            <button
              type="button"
              onClick={() => setMenuOpen((prev) => !prev)}
              disabled={switchingUser}
              aria-expanded={menuOpen}
              aria-haspopup="menu"
              className="flex items-center gap-2.5 rounded-full border border-slate-200 bg-white py-1 pl-1.5 pr-3 text-left shadow-2xs transition-colors hover:border-slate-300 hover:bg-slate-50 disabled:opacity-60"
            >
              <span
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold text-white"
                style={{ backgroundColor: currentUser.avatar_color }}
              >
                {getInitials(currentUser.name)}
              </span>
              <span className="flex items-baseline gap-1.5">
                <span className="text-sm font-medium text-slate-800">
                  {currentUser.name}
                </span>
                <span className="hidden text-xs text-slate-500 sm:inline">
                  {currentUser.email}
                </span>
              </span>
              {switchingUser ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin text-slate-400" />
              ) : (
                <ChevronDown
                  className={`h-3.5 w-3.5 text-slate-400 transition-transform ${
                    menuOpen ? 'rotate-180' : ''
                  }`}
                />
              )}
            </button>
          )}

          {menuOpen && currentUser && (
            <div
              role="menu"
              aria-label="Demo Account Switcher"
              className="absolute right-0 mt-2 w-72 overflow-hidden rounded-xl border border-slate-200 bg-white py-1.5 shadow-xl shadow-slate-900/10"
            >
              <div className="border-b border-slate-100 px-3.5 py-2">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Demo Account Switcher
                </p>
              </div>
              <div className="py-1">
                {users.map((user) => {
                  const isActive = user.id === currentUser.id;
                  return (
                    <button
                      key={user.id}
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setMenuOpen(false);
                        void switchUser(user.id);
                      }}
                      className={`flex w-full items-center gap-3 px-3.5 py-2 text-left transition-colors ${
                        isActive
                          ? 'bg-indigo-50/70 text-indigo-950'
                          : 'text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <span
                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-semibold text-white"
                        style={{ backgroundColor: user.avatar_color }}
                      >
                        {getInitials(user.name)}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium">
                          {user.name}
                        </span>
                        <span className="block truncate text-xs text-slate-500">
                          {user.email}
                        </span>
                      </span>
                      {isActive && (
                        <Check className="h-4 w-4 shrink-0 text-indigo-600" />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
