import React from "react";
import { redirect } from "next/navigation";
import { checkIsAdminAuthenticated } from "@/lib/admin-auth";
import { prisma } from "@/lib/prisma";
import { AdminManageClient } from "@/components/AdminManageClient";


export default async function AdminManagePage() {
  const isAuthed = await checkIsAdminAuthenticated();
  if (!isAuthed) {
    redirect("/admin/login");
  }

  const invitations = await prisma.invitation.findMany({
    include: {
      _count: {
        select: { visitors: true },
      },
    },
    orderBy: { createdAt: "desc" },
  });

  const formatted = invitations.map((inv) => ({
    id: inv.id,
    recipientLabel: inv.recipientLabel,
    createdAt: inv.createdAt.toISOString(),
    revokedAt: inv.revokedAt ? inv.revokedAt.toISOString() : null,
    visitorsCount: inv._count.visitors,
  }));

  return <AdminManageClient initialInvitations={formatted} />;
}
