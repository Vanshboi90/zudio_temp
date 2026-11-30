import React from "react";
import { redirect } from "next/navigation";
import { checkIsAdminAuthenticated } from "@/lib/admin-auth";
import Link from "next/link";
import { BarChart3, Users, Settings, Headphones, LogOut, Radio } from "lucide-react";
import { AdminLogoutButton } from "@/components/AdminLogoutButton";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const isAuthed = await checkIsAdminAuthenticated();

  // If visiting /admin/login, layout renders children without navbar check
  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col">
      {/* Top Navigation */}
      {isAuthed && (
        <header className="border-b border-slate-800/80 bg-slate-900/60 backdrop-blur-md sticky top-0 z-50">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
            <div className="flex items-center gap-8">
              <Link href="/admin" className="flex items-center gap-2.5 font-bold text-white text-base">
                <div className="p-1.5 rounded-lg bg-blue-600 text-white">
                  <BarChart3 className="w-4 h-4" />
                </div>
                <span>Audio Behavioral Analytics</span>
              </Link>

              <nav className="hidden md:flex items-center gap-1 text-sm font-medium text-slate-300">
                <Link
                  href="/admin"
                  className="px-3 py-1.5 rounded-lg hover:bg-slate-800/60 hover:text-white transition"
                >
                  Overview
                </Link>
                <Link
                  href="/admin/manage"
                  className="px-3 py-1.5 rounded-lg hover:bg-slate-800/60 hover:text-white transition"
                >
                  Invitations & Settings
                </Link>
                <Link
                  href="/listen"
                  target="_blank"
                  className="px-3 py-1.5 rounded-lg hover:bg-slate-800/60 text-slate-400 hover:text-blue-400 transition flex items-center gap-1.5"
                >
                  <Headphones className="w-3.5 h-3.5" />
                  <span>Open Listener Page</span>
                </Link>
              </nav>
            </div>

            <div className="flex items-center gap-3">
              <span className="hidden sm:inline-flex items-center gap-1.5 text-xs font-mono text-emerald-400 bg-emerald-950/40 border border-emerald-800/40 px-2.5 py-1 rounded-full">
                <Radio className="w-3 h-3 animate-pulse" />
                <span>Live Admin</span>
              </span>
              <AdminLogoutButton />
            </div>
          </div>
        </header>
      )}

      {/* Main Content Body */}
      <main className="flex-1 max-w-7xl w-full mx-auto p-4 sm:p-6 lg:p-8">{children}</main>
    </div>
  );
}
