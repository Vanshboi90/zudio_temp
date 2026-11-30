"use client";

import { LogOut } from "lucide-react";
import { useRouter } from "next/navigation";

export function AdminLogoutButton() {
  const router = useRouter();

  const handleLogout = async () => {
    await fetch("/api/admin/auth/logout", { method: "POST" });
    router.push("/admin/login");
    router.refresh();
  };

  return (
    <button
      onClick={handleLogout}
      className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition"
      title="Sign Out"
      aria-label="Sign Out"
    >
      <LogOut className="w-4 h-4" />
    </button>
  );
}
