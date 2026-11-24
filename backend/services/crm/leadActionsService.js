// services/crm/leadActionsService.js
//
// Write side of the CRM: change stage/category, route to zone, assign, reveal contact.
// Every lookup is ANDed with leadScope(user); a lead outside the caller's scope
// is "not found". Results are { lead } / { contact } or { error }, where error
// is "FORBIDDEN" (role may never do this) or "NOT_FOUND".
import { CrmRole, LeadStage, ActivityType } from "@prisma/client";
import prisma from "../../config/prisma.js";
import { leadScope, canWorkLeads, canAssign, canRouteZone, canReveal } from "./leadScope.js";
import { getLead } from "./leadsService.js";

const FORBIDDEN = { error: "FORBIDDEN" };
const NOT_FOUND = { error: "NOT_FOUND" };

const inScope = (user, leadId) => ({ AND: [leadScope(user), { id: leadId }] });

// Change stage (with lostReason when lost) and/or category. One activity per change.
export async function updateLead(user, leadId, { stage, lostReason, category }) {
  if (!canWorkLeads(user)) return FORBIDDEN;

  const found = await prisma.$transaction(async (tx) => {
    const lead = await tx.lead.findFirst({
      where: inScope(user, leadId),
      select: { stage: true, category: true, lostReason: true, firstContactedAt: true },
    });
    if (!lead) return false;

    const now = new Date();
    const data = {};
    const activities = [];

    const stageChanged = stage && stage !== lead.stage;
    const reasonChanged = stage === LeadStage.lost && lostReason !== lead.lostReason;
    if (stageChanged || reasonChanged) {
      data.stage = stage;
      data.lostReason = stage === LeadStage.lost ? lostReason : null;
      if (stageChanged) {
        if (!lead.firstContactedAt && lead.stage === LeadStage.new) {
          data.firstContactedAt = now;
        }
        const reason = stage === LeadStage.lost ? `: ${lostReason}` : "";
        activities.push({ activityType: ActivityType.stage_change, notes: `${lead.stage} → ${stage}${reason}` });
      } else {
        activities.push({ activityType: ActivityType.note, notes: `Lost reason changed to: ${lostReason}` });
      }
    }
    if (category && category !== lead.category) {
      data.category = category;
      activities.push({ activityType: ActivityType.note, notes: `Category corrected: ${lead.category} → ${category}` });
    }

    if (activities.length) {
      // Scoped write: if the lead left the caller's scope since the read, nothing is written.
      const { count } = await tx.lead.updateMany({
        where: inScope(user, leadId),
        data: { ...data, lastActivityAt: now },
      });
      if (count === 0) return false;
      await tx.leadActivity.createMany({
        data: activities.map((a) => ({ leadId, crmUserId: user.id, ...a })),
      });
    }
    return true;
  });

  if (!found) return NOT_FOUND;
  return withLead(user, leadId);
}

// Re-reads the lead for the response. If it has just left the caller's scope, answer 404, never an empty 200.
async function withLead(user, leadId) {
  const lead = await getLead(user, leadId);
  return lead ? { lead } : NOT_FOUND;
}

// zonal_manager only: an active rep in a zone they manage.
export async function assignLead(user, leadId, assigneeId) {
  if (!canAssign(user)) return FORBIDDEN;

  const found = await prisma.$transaction(async (tx) => {
    const lead = await tx.lead.findFirst({ where: inScope(user, leadId), select: { assignedTo: true, zoneId: true } });
    // The rep must work in the lead's own zone (the lead is in scope, so that zone is one the caller manages).
    const assignee =
      lead?.zoneId &&
      (await tx.crmUser.findFirst({
        where: { id: assigneeId, isActive: true, role: CrmRole.sales_rep, zones: { some: { zoneId: lead.zoneId } } },
        select: { name: true },
      }));
    if (!lead || !assignee) return false;

    if (lead.assignedTo !== assigneeId) {
      // Scoped write: if the lead left the caller's scope since the read, nothing is written.
      const { count } = await tx.lead.updateMany({
        where: inScope(user, leadId),
        data: { assignedTo: assigneeId, lastActivityAt: new Date() },
      });
      if (count === 0) return false;
      await tx.leadActivity.create({
        data: { leadId, crmUserId: user.id, activityType: ActivityType.assignment, notes: `Assigned to ${assignee.name}` },
      });
      await tx.auditLog.create({
        data: { actorId: user.id, action: "lead.assign", targetType: "lead", targetId: leadId },
      });
    }
    return true;
  });

  if (!found) return NOT_FOUND;
  return withLead(user, leadId);
}

// crm_manager only: move a lead into a zone, where the zone's manager assigns it.
// A zone change clears the assignee, who belongs to the old zone.
export async function routeLeadToZone(user, leadId, zoneId) {
  if (!canRouteZone(user)) return FORBIDDEN;

  const found = await prisma.$transaction(async (tx) => {
    const lead = await tx.lead.findFirst({ where: inScope(user, leadId), select: { zoneId: true } });
    const zone = lead && (await tx.zone.findUnique({ where: { id: zoneId }, select: { name: true } }));
    if (!lead || !zone) return false;

    if (lead.zoneId !== zoneId) {
      // Scoped write: if the lead left the caller's scope since the read, nothing is written.
      const { count } = await tx.lead.updateMany({
        where: inScope(user, leadId),
        data: { zoneId, assignedTo: null, lastActivityAt: new Date() },
      });
      if (count === 0) return false;
      await tx.leadActivity.create({
        data: { leadId, crmUserId: user.id, activityType: ActivityType.assignment, notes: `Moved to zone ${zone.name}` },
      });
      await tx.auditLog.create({
        data: { actorId: user.id, action: "lead.route_zone", targetType: "lead", targetId: leadId },
      });
    }
    return true;
  });

  if (!found) return NOT_FOUND;
  return withLead(user, leadId);
}

// Admin only. The audit row is written BEFORE the contact is returned, so a
// failed audit write means no number leaves the server.
export async function revealContact(user, leadId) {
  if (!canReveal(user)) return FORBIDDEN;

  const lead = await prisma.lead.findFirst({ where: inScope(user, leadId), select: { phone: true, email: true } });
  if (!lead) return NOT_FOUND;

  await prisma.auditLog.create({
    data: { actorId: user.id, action: "lead.reveal", targetType: "lead", targetId: leadId },
  });
  return { contact: { phone: lead.phone, email: lead.email } };
}
