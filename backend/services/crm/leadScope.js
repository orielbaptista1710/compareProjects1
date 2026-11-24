// services/crm/leadScope.js
//
// The ONLY place that decides which leads a CRM user may see. Every lead
// query must AND its where clause with leadScope(user), the way listing
// queries use ownerFilter. Unknown roles get null: deny by default.
//
//   crm_manager    all leads
//   admin          all leads, contact details masked (see contactMasked)
//   zonal_manager  leads in zones they manage, contacts masked (Unzoned stays with crm_manager)
//   sales_rep      leads assigned to them
import { CrmRole } from "@prisma/client";

export function leadScope(user) {
  switch (user?.role) {
    case CrmRole.crm_manager:
    case CrmRole.admin:
      return {};
    case CrmRole.zonal_manager:
      return { zone: { staff: { some: { userId: user.id, isManager: true } } } };
    case CrmRole.sales_rep:
      return { assignedTo: user.id };
    default:
      return null;
  }
}

// Admins oversee the system, not buyers: they see masked contacts and must
// use the audited reveal action to see a number. Zonal managers hand leads to
// reps and never call buyers, so they get masked contacts too (no reveal).
export const contactMasked = (user) => [CrmRole.admin, CrmRole.zonal_manager].includes(user?.role);

// Who may act on a lead (always together with leadScope, which says which leads).
// Admins oversee only; they never change a lead.
export const canWorkLeads = (user) =>
  [CrmRole.crm_manager, CrmRole.zonal_manager, CrmRole.sales_rep].includes(user?.role);
// The crm_manager routes leads to zones; the zone's manager assigns them to reps.
export const canRouteZone = (user) => user?.role === CrmRole.crm_manager;
export const canAssign = (user) => user?.role === CrmRole.zonal_manager;
export const canReveal = (user) => user?.role === CrmRole.admin;
