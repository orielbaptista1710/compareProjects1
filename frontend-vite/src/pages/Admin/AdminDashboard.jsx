// frontend-vite/src/pages/Admin/AdminDashboard.jsx
// Admin shell: banner with the signed-in admin + Listings / Agents / Developers / Notifications tabs. The active tab is in
// the URL (?tab=agents) so a refresh or shared link opens the same tab.
import { lazy, Suspense, useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Tabs, Tab, Skeleton } from "@mui/material";
import { ThemeProvider } from "@mui/material/styles";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { LogOut } from "lucide-react";
import API from "../../api/api";
import HeroSkyline from "../Home/HomePageComponents/HeroSkyline";
import adminTheme from "../../features/admin/adminTheme";
import AdminListings from "../../features/admin/listings/AdminListings";
import useAdminStatusCounts from "../../features/admin/hooks/useAdminStatusCounts";
import { DEVELOPER_DEVICES, unlinkPush } from "../../shared/push/push";
import "./AdminDashboard.css";

// Only loaded when an admin opens the tab.
const AgentApplications = lazy(() => import("../../features/admin/agents/AgentApplications"));
const DeveloperAccounts = lazy(() => import("../../features/admin/developers/DeveloperAccounts"));
const AdminNotifications = lazy(() => import("../../features/admin/notifications/AdminNotifications"));

const TAB_SLIDE_MS = 320; // Material UI moves the tab highlight in 300ms
const TABS = { LISTINGS: "listings", AGENTS: "agents", DEVELOPERS: "developers", NOTIFICATIONS: "notifications" };

export default function AdminDashboard() {
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const requested = searchParams.get("tab");
  const tab = Object.values(TABS).includes(requested) ? requested : TABS.LISTINGS;

  // Building the listings table blocks the page for a moment, which froze the tab
  // slide. So a newly picked tab's content waits until the slide is over.
  const [shownTab, setShownTab] = useState(tab);
  useEffect(() => {
    const timer = setTimeout(() => setShownTab(tab), TAB_SLIDE_MS);
    return () => clearTimeout(timer);
  }, [tab]);

  // Listings keep their filters in the URL too; switching tab starts clean.
  const switchTab = (_, next) => setSearchParams(next === TABS.LISTINGS ? {} : { tab: next });

  const { data: currentUser } = useQuery({
    queryKey: ["adminMe"],
    queryFn:  async () => (await API.get("/api/auth/me")).data.user,
    staleTime: Infinity,
    retry: false,
  });

  // Listings waiting for review, for the tab badge
  const { data: counts } = useAdminStatusCounts();
  const pending = counts?.pending ?? 0;
  const pendingEdited = counts?.pendingEdited ?? 0;
  const listingsLabel = pending
    ? `Listings, ${pending} waiting for review${pendingEdited ? ` (${pendingEdited} edited)` : ""}`
    : "Listings";

  const logoutMutation = useMutation({
    mutationFn: () => Promise.all([API.post("/api/auth/logout"), unlinkPush(DEVELOPER_DEVICES)]),
    onSettled: () => {
      queryClient.clear();
      window.location.href = "/login";
    },
  });

  const loading = <Skeleton variant="rectangular" height={200} sx={{ borderRadius: 1 }} />;

  return (
    <ThemeProvider theme={adminTheme}>
      <main className="admin-page">
        <header className="admin-hero skyline-on-navy">
          <div>
            <h1>Admin dashboard</h1>
            <p className="admin-hero__note">Review new listings and agents before they go live.</p>
          </div>

          <div className="admin-user">
            {currentUser && (
              <>
                <span className="admin-user__avatar" aria-hidden="true">
                  {currentUser.displayName?.charAt(0).toUpperCase() ?? "A"}
                </span>
                <span className="admin-user__text">
                  <strong>{currentUser.displayName}</strong>
                  <span>{currentUser.role}</span>
                </span>
              </>
            )}
            <button
              type="button"
              className="admin-user__signout"
              onClick={() => logoutMutation.mutate()}
              disabled={logoutMutation.isPending}
            >
              <LogOut size={16} aria-hidden="true" />
              {logoutMutation.isPending ? "Signing out…" : "Sign out"}
            </button>
          </div>
          <HeroSkyline />
        </header>

        <Tabs value={tab} onChange={switchTab} sx={{ mb: 3 }} aria-label="Admin sections">
          <Tab
            value={TABS.LISTINGS}
            aria-label={listingsLabel}
            label={
              <span>
                Listings
                {pending > 0 && <span className="admin-tab-count">{pending > 99 ? "99+" : pending}</span>}
              </span>
            }
          />
          <Tab value={TABS.AGENTS} label="Agents" />
          <Tab value={TABS.DEVELOPERS} label="Developers" />
          <Tab value={TABS.NOTIFICATIONS} label="Notifications" />
        </Tabs>

        {shownTab !== tab ? loading : tab === TABS.LISTINGS ? (
          <AdminListings />
        ) : (
          <Suspense fallback={loading}>
            {tab === TABS.AGENTS ? <AgentApplications /> : tab === TABS.DEVELOPERS ? <DeveloperAccounts /> : <AdminNotifications />}
          </Suspense>
        )}
      </main>
    </ThemeProvider>
  );
}
