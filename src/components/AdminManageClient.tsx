"use client";

import React, { useState } from "react";
import {
  Link2,
  Copy,
  Check,
  Ban,
  Download,
  Trash2,
  AlertTriangle,
  FileSpreadsheet,
  Plus,
} from "lucide-react";

interface InvitationItem {
  id: string;
  recipientLabel: string;
  createdAt: string;
  revokedAt?: string | null;
  visitorsCount: number;
}

interface AdminManageClientProps {
  initialInvitations: InvitationItem[];
}

export function AdminManageClient({ initialInvitations }: AdminManageClientProps) {
  const [invitations, setInvitations] = useState<InvitationItem[]>(initialInvitations);
  const [newLabel, setNewLabel] = useState("");
  const [createdUrl, setCreatedUrl] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [loading, setLoading] = useState(false);
  const [purgeStatus, setPurgeStatus] = useState<string | null>(null);

  const handleCreateInvitation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newLabel.trim()) return;
    setLoading(true);
    setCreatedUrl(null);

    try {
      const res = await fetch("/api/admin/invitations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ recipientLabel: newLabel }),
      });

      if (res.ok) {
        const data = await res.json();
        setCreatedUrl(data.invitation.inviteUrl);
        setInvitations([
          {
            id: data.invitation.id,
            recipientLabel: data.invitation.recipientLabel,
            createdAt: data.invitation.createdAt,
            visitorsCount: 0,
          },
          ...invitations,
        ]);
        setNewLabel("");
      }
    } catch {
      alert("Failed to create invitation");
    } finally {
      setLoading(false);
    }
  };

  const handleCopy = () => {
    if (createdUrl) {
      navigator.clipboard.writeText(createdUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const handleRevoke = async (id: string) => {
    if (!confirm("Are you sure you want to revoke this invitation token?")) return;
    try {
      const res = await fetch(`/api/admin/invitations/${id}/revoke`, { method: "POST" });
      if (res.ok) {
        setInvitations(
          invitations.map((inv) =>
            inv.id === id ? { ...inv, revokedAt: new Date().toISOString() } : inv
          )
        );
      }
    } catch {
      alert("Failed to revoke invitation");
    }
  };

  const handlePurgeAll = async () => {
    if (
      !confirm(
        "WARNING: This will permanently delete all recorded visitor profiles, playback intervals, and event logs. Are you sure?"
      )
    ) {
      return;
    }

    try {
      const res = await fetch("/api/admin/manage/purge", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ target: "all_telemetry" }),
      });
      if (res.ok) {
        setPurgeStatus("All telemetry data has been successfully purged.");
        setTimeout(() => setPurgeStatus(null), 5000);
      }
    } catch {
      alert("Purge operation failed");
    }
  };

  return (
    <div className="space-y-10">
      {/* Top Header */}
      <div>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
          Invitations, Exports & Data Controls
        </h1>
        <p className="text-sm text-slate-400 mt-1">
          Issue recipient-specific personalized links, export analysis datasets, or purge telemetry
        </p>
      </div>

      {purgeStatus && (
        <div className="p-4 rounded-xl bg-emerald-950/50 border border-emerald-800 text-emerald-300 text-sm">
          {purgeStatus}
        </div>
      )}

      {/* Invitation Generator Section */}
      <div className="p-6 rounded-2xl bg-slate-900/60 border border-slate-800 space-y-6">
        <div>
          <h2 className="text-lg font-bold text-white flex items-center gap-2">
            <Link2 className="w-5 h-5 text-blue-400" />
            <span>Generate Recipient Invitation Link</span>
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            Create an unguessable invitation token assigned to a specific recipient. When opened,
            future listening activity will be tagged with this label.
          </p>
        </div>

        <form onSubmit={handleCreateInvitation} className="flex flex-col sm:flex-row gap-3">
          <input
            type="text"
            required
            value={newLabel}
            onChange={(e) => setNewLabel(e.target.value)}
            placeholder="Recipient Name / Label (e.g. Dr. Jane Doe)..."
            className="flex-1 px-4 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-white placeholder-slate-500 focus:outline-none focus:border-blue-500 text-sm"
          />
          <button
            type="submit"
            disabled={loading}
            className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-semibold text-xs flex items-center justify-center gap-2 transition active:scale-95 disabled:opacity-50"
          >
            <Plus className="w-4 h-4" />
            <span>{loading ? "Generating..." : "Generate Link"}</span>
          </button>
        </form>

        {createdUrl && (
          <div className="p-4 rounded-xl bg-blue-950/40 border border-blue-800/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-1">
              <span className="text-xs font-semibold text-blue-300">Generated Invitation Link:</span>
              <p className="font-mono text-xs text-slate-300 break-all select-all">{createdUrl}</p>
            </div>
            <button
              onClick={handleCopy}
              className="px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold flex items-center gap-1.5 self-start sm:self-center transition"
            >
              {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copied ? "Copied!" : "Copy Link"}</span>
            </button>
          </div>
        )}
      </div>

      {/* Invitations Table */}
      <div className="space-y-4">
        <h2 className="text-lg font-bold text-white">Issued Invitation Tokens</h2>

        <div className="bg-slate-900/60 border border-slate-800 rounded-2xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-slate-300">
              <thead className="bg-slate-900 border-b border-slate-800 uppercase font-semibold text-slate-400 tracking-wider">
                <tr>
                  <th className="py-3 px-4">Recipient Label</th>
                  <th className="py-3 px-4">Created Date</th>
                  <th className="py-3 px-4">Visitors Associated</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {invitations.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-slate-500">
                      No personalized invitations created yet. All visitors currently access via the
                      shared URL.
                    </td>
                  </tr>
                ) : (
                  invitations.map((inv) => (
                    <tr key={inv.id} className="hover:bg-slate-800/30 transition">
                      <td className="py-3 px-4 font-semibold text-white">{inv.recipientLabel}</td>
                      <td className="py-3 px-4 text-slate-400">
                        {new Date(inv.createdAt).toLocaleDateString([], {
                          year: "numeric",
                          month: "short",
                          day: "numeric",
                        })}
                      </td>
                      <td className="py-3 px-4">
                        {inv.visitorsCount > 1 ? (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-400 bg-amber-950/60 px-2 py-0.5 rounded border border-amber-800/40" title="This link was opened by multiple distinct devices">
                            ⚠️ Forwarded ({inv.visitorsCount} devices)
                          </span>
                        ) : inv.visitorsCount === 1 ? (
                          <span className="font-mono text-purple-300">1 device</span>
                        ) : (
                          <span className="text-slate-500 font-mono">0 visits</span>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        {inv.revokedAt ? (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-red-400 bg-red-950/60 px-2 py-0.5 rounded border border-red-800/40">
                            <Ban className="w-3 h-3" />
                            Revoked
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-400 bg-emerald-950/60 px-2 py-0.5 rounded border border-emerald-800/40">
                            Active
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right">
                        {!inv.revokedAt && (
                          <button
                            onClick={() => handleRevoke(inv.id)}
                            className="px-2.5 py-1 rounded bg-slate-800 hover:bg-red-900/60 text-slate-300 hover:text-red-300 text-xs transition"
                          >
                            Revoke
                          </button>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* CSV Data Exports */}
      <div className="p-6 rounded-2xl bg-slate-900/60 border border-slate-800 space-y-4">
        <div>
          <h2 className="text-lg font-bold text-white flex items-center gap-2">
            <FileSpreadsheet className="w-5 h-5 text-emerald-400" />
            <span>CSV Analytics Exports</span>
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            Download raw event logs, visitor summaries, and per-second heatmap tables formatted with
            UTC timestamps.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <a
            href="/api/admin/export?type=visitors"
            download
            className="p-4 rounded-xl bg-slate-950 border border-slate-800 hover:border-blue-500/50 flex items-center justify-between transition group"
          >
            <div>
              <div className="font-semibold text-white text-xs">Visitor Summary CSV</div>
              <div className="text-[11px] text-slate-500">Totals, coverage, duration</div>
            </div>
            <Download className="w-4 h-4 text-slate-400 group-hover:text-blue-400 transition" />
          </a>

          <a
            href="/api/admin/export?type=events"
            download
            className="p-4 rounded-xl bg-slate-950 border border-slate-800 hover:border-blue-500/50 flex items-center justify-between transition group"
          >
            <div>
              <div className="font-semibold text-white text-xs">Raw Playback Events CSV</div>
              <div className="text-[11px] text-slate-500">Every play, seek, pause, rate</div>
            </div>
            <Download className="w-4 h-4 text-slate-400 group-hover:text-blue-400 transition" />
          </a>

          <a
            href="/api/admin/export?type=heatmap"
            download
            className="p-4 rounded-xl bg-slate-950 border border-slate-800 hover:border-blue-500/50 flex items-center justify-between transition group"
          >
            <div>
              <div className="font-semibold text-white text-xs">Per-Second Heatmap CSV</div>
              <div className="text-[11px] text-slate-500">Passes, skips, rewinds per sec</div>
            </div>
            <Download className="w-4 h-4 text-slate-400 group-hover:text-blue-400 transition" />
          </a>
        </div>
      </div>

      {/* Retention & Privacy Purge Controls */}
      <div className="p-6 rounded-2xl bg-red-950/20 border border-red-900/30 space-y-4">
        <div>
          <h2 className="text-lg font-bold text-red-400 flex items-center gap-2">
            <AlertTriangle className="w-5 h-5" />
            <span>Data Retention & Privacy Controls</span>
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            In compliance with PRD privacy guidelines, you may permanently purge visitor records and
            associated telemetry. The three preconfigured audio assets will remain intact.
          </p>
        </div>

        <div>
          <button
            onClick={handlePurgeAll}
            className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-500 text-white font-semibold text-xs flex items-center gap-2 transition"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Purge All Telemetry Data</span>
          </button>
        </div>
      </div>
    </div>
  );
}
