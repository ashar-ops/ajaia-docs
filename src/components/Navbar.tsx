'use client';

import Link from 'next/link';
import { Check, ChevronDown, FileText, Loader2 } from 'lucide-react';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Skeleton } from '@/components/ui/skeleton';
import { getInitials } from '@/lib/client-types';
import { useUser } from './UserProvider';

export function Navbar() {
  const { currentUser, users, loadingUsers, switchingUser, switchUser } =
    useUser();

  const firstName = currentUser?.name.trim().split(/\s+/)[0] ?? '';

  return (
    <header className="sticky top-0 z-30 h-14 w-full border-b border-slate-200 bg-white/95 backdrop-blur">
      <div className="mx-auto flex h-full max-w-6xl min-w-0 items-center justify-between gap-2 px-3 sm:px-6">
        <Link
          href="/"
          className="group flex min-w-0 shrink-0 items-center gap-2 rounded-lg py-1 pr-2 transition-opacity hover:opacity-90"
        >
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-indigo-600 text-white shadow-xs transition-transform group-hover:scale-[1.03]">
            <FileText className="h-4 w-4" />
          </span>
          <span className="truncate text-base font-semibold tracking-tight text-slate-900">
            Ajaia Docs
          </span>
        </Link>

        <div className="flex min-w-0 shrink-0 items-center">
          {loadingUsers || !currentUser ? (
            <Skeleton className="h-9 w-28 rounded-full sm:w-48" />
          ) : (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  type="button"
                  variant="outline"
                  disabled={switchingUser}
                  aria-label="Demo Account Switcher"
                  className="h-9 max-w-full gap-2 rounded-full border-slate-200 bg-white pl-1.5 pr-2.5 shadow-2xs hover:bg-slate-50 sm:pr-3"
                >
                  <Avatar size="sm" className="size-6.5 shrink-0 after:hidden">
                    <AvatarFallback
                      className="text-[11px] font-semibold text-white"
                      style={{ backgroundColor: currentUser.avatar_color }}
                    >
                      {getInitials(currentUser.name)}
                    </AvatarFallback>
                  </Avatar>

                  <span className="flex min-w-0 items-baseline gap-1.5">
                    <span className="truncate text-sm font-medium text-slate-800 sm:hidden">
                      {firstName}
                    </span>
                    <span className="hidden truncate text-sm font-medium text-slate-800 sm:inline">
                      {currentUser.name}
                    </span>
                    <span className="hidden truncate text-xs text-slate-500 md:inline">
                      {currentUser.email}
                    </span>
                  </span>

                  {switchingUser ? (
                    <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-slate-400" />
                  ) : (
                    <ChevronDown className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                  )}
                </Button>
              </DropdownMenuTrigger>

              <DropdownMenuContent
                align="end"
                className="w-72 max-w-[calc(100vw-2rem)] p-1.5"
              >
                <DropdownMenuLabel className="px-2 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Demo Account Switcher
                </DropdownMenuLabel>
                <DropdownMenuSeparator />

                {users.map((user) => {
                  const isActive = user.id === currentUser.id;
                  return (
                    <DropdownMenuItem
                      key={user.id}
                      onSelect={() => {
                        void switchUser(user.id);
                      }}
                      className={`flex cursor-pointer items-center gap-3 rounded-lg px-2.5 py-2 ${
                        isActive ? 'bg-indigo-50/80 text-indigo-950' : ''
                      }`}
                    >
                      <Avatar className="size-8 shrink-0 after:hidden">
                        <AvatarFallback
                          className="text-xs font-semibold text-white"
                          style={{ backgroundColor: user.avatar_color }}
                        >
                          {getInitials(user.name)}
                        </AvatarFallback>
                      </Avatar>

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span className="truncate text-sm font-medium text-slate-900">
                            {user.name}
                          </span>
                          {isActive && (
                            <Badge
                              variant="secondary"
                              className="h-4 bg-indigo-100 px-1.5 text-[10px] font-semibold text-indigo-700"
                            >
                              Active
                            </Badge>
                          )}
                        </div>
                        <span className="block truncate text-xs text-slate-500">
                          {user.email}
                        </span>
                      </div>

                      {isActive && (
                        <Check className="h-4 w-4 shrink-0 text-indigo-600" />
                      )}
                    </DropdownMenuItem>
                  );
                })}
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </div>
      </div>
    </header>
  );
}
