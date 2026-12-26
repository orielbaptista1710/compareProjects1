// src/pages/<CustomerFolder>/CustomerProfilePage/tabs/SettingsTab.jsx
import { useContext, useState } from "react";
import { User, Bell, Lock, Save, AlertCircle } from "lucide-react";
import toast from "react-hot-toast";
import { EmailAuthProvider, reauthenticateWithCredential, updatePassword } from "firebase/auth";
import { AuthContext } from "../../../../contexts/AuthContext";
import { CustomerAuth } from "../../../../config/firebase";
import API from "../../../../api/api";
import { changePasswordSchema, customerProfileSchema, firstFormError, formErrors } from "../../../../utils/formSchemas";
import toastError from "../../../../utils/toastError";
import { CUSTOMER_DEVICES, enablePush, pushErrorText, pushStatus } from "../../../../shared/push/push";

const SETTINGS_TABS = [
  { key: "account", label: "Account", icon: User },
  { key: "notifications", label: "Notifications", icon: Bell },
  { key: "security", label: "Security", icon: Lock },
];

const PASSWORD_ERRORS = {
  "auth/invalid-credential": "Current password is incorrect.",
  "auth/wrong-password": "Current password is incorrect.",
  "auth/weak-password": "New password is too weak.",
  "auth/too-many-requests": "Too many attempts. Please wait and try again.",
  "auth/network-request-failed": "Network error. Check your connection and try again.",
};

const ALERT_STATUS = {
  on: "Alerts are on in this browser. To stop them, block notifications for this site in your browser's settings.",
  off: "Alerts are off in this browser.",
  blocked: "Alerts are blocked. Allow notifications for this site in your browser's settings to get them.",
  unsupported: "This browser can't show alerts. You'll still see every message under the bell at the top of the page.",
};

const SettingsTab = ({ initialSection = "account" }) => {
  const { currentUser, updateProfile } = useContext(AuthContext);
  const [settingsTab, setSettingsTab] = useState(initialSection);

  const [accountForm, setAccountForm] = useState({
    customerName: currentUser?.customerName || "",
    customerPhone: currentUser?.customerPhone || "",
  });

  const [accountErrors, setAccountErrors] = useState({});
  const [savingAccount, setSavingAccount] = useState(false);
  // Someone who signs in with an OTP can't change that number here
  const phoneIsLogin = Boolean(CustomerAuth.currentUser?.phoneNumber);
  const accountChanged = ["customerName", "customerPhone"].some((key) => accountForm[key].trim() !== (currentUser?.[key] || ""));

  const [alerts, setAlerts] = useState(pushStatus);
  const [turningOn, setTurningOn] = useState(false);

  const [passwordForm, setPasswordForm] = useState({
    currentPassword: "",
    newPassword: "",
    confirmPassword: "",
  });

  const [savingPassword, setSavingPassword] = useState(false);

  const setAccountField = (key) => (e) => {
    setAccountForm((form) => ({ ...form, [key]: e.target.value }));
    setAccountErrors((all) => ({ ...all, [key]: undefined }));
  };

  // Like every form on the site: a toast, and the wrong field marked
  const showAccountErrors = (problems) => {
    setAccountErrors(problems);
    toast.error(Object.values(problems)[0]);
  };

  const handleAccountSave = async (e) => {
    e.preventDefault();
    const { customerPhone, ...rest } = accountForm;
    // An account without a number may stay without one
    const values = phoneIsLogin || (!customerPhone.trim() && !currentUser?.customerPhone) ? rest : accountForm;
    const problems = formErrors(values === rest ? customerProfileSchema.omit({ customerPhone: true }) : customerProfileSchema, values);
    if (Object.keys(problems).length) {
      showAccountErrors(problems);
      return;
    }

    setSavingAccount(true);
    try {
      const { data } = await API.put("/api/customers/me", values);
      updateProfile(data.customer);
      setAccountForm({ customerName: data.customer.customerName || "", customerPhone: data.customer.customerPhone || "" });
      toast.success("Changes saved");
    } catch (err) {
      if (err.response?.data?.errors) showAccountErrors(err.response.data.errors);
      else toastError(err, "Couldn't save your changes. Please try again.");
    } finally {
      setSavingAccount(false);
    }
  };

  const handleAlertsOn = async () => {
    setTurningOn(true);
    try {
      setAlerts(await enablePush(CUSTOMER_DEVICES));
    } catch (err) {
      console.error("Push enable failed:", err.response?.status || err.code || err.message);
      toast.error(pushErrorText(err));
    } finally {
      setTurningOn(false);
    }
  };

  // Firebase only lets a signed-in user change their password right after
  // proving they know the current one, so re-authenticate first.
  const handlePasswordSave = async () => {
    const problem = firstFormError(changePasswordSchema, passwordForm);
    if (problem) {
      toast.error(problem);
      return;
    }

    const user = CustomerAuth.currentUser;
    if (!user?.email) {
      toast.error("Please log in again to change your password.");
      return;
    }

    setSavingPassword(true);
    try {
      const credential = EmailAuthProvider.credential(user.email, passwordForm.currentPassword);
      await reauthenticateWithCredential(user, credential);
      await updatePassword(user, passwordForm.newPassword);
      toast.success("Password updated successfully!");
      setPasswordForm({ currentPassword: "", newPassword: "", confirmPassword: "" });
    } catch (err) {
      toast.error(PASSWORD_ERRORS[err.code] || "Couldn't update your password. Please try again.");
    } finally {
      setSavingPassword(false);
    }
  };

  const renderSettingsBody = () => {
    switch (settingsTab) {
      case "account":
        return (
          <form className="settings-body" onSubmit={handleAccountSave} noValidate>
            <div className="settings-section">
              <h4>Display Name</h4>
              <p>This is how your name appears across the platform.</p>
              <div className="form-row">
                <div className="form-field">
                  <label htmlFor="settings-name">Full Name</label>
                  <input
                    id="settings-name"
                    type="text"
                    autoComplete="name"
                    maxLength={100}
                    value={accountForm.customerName}
                    onChange={setAccountField("customerName")}
                    placeholder="Your full name"
                    aria-invalid={Boolean(accountErrors.customerName)}
                    aria-describedby={accountErrors.customerName ? "settings-name-error" : undefined}
                  />
                  {accountErrors.customerName && <span id="settings-name-error" className="field-hint field-hint--error">{accountErrors.customerName}</span>}
                </div>
              </div>
            </div>

            <div className="settings-divider" />

            <div className="settings-section">
              <h4>Contact Information</h4>
              <p>Our team uses this to reach you about your listings and enquiries.</p>
              <div className="form-row">
                <div className="form-field">
                  <label htmlFor="settings-email">Email Address</label>
                  <input
                    id="settings-email"
                    type="email"
                    value={currentUser?.customerEmail || ""}
                    disabled
                    className="input-disabled"
                    aria-describedby="settings-email-hint"
                  />
                  <span id="settings-email-hint" className="field-hint">
                    <AlertCircle size={12} aria-hidden="true" />
                    {currentUser?.customerEmail ? "You sign in with this email. Contact support to change it." : "No email added yet."}
                  </span>
                </div>
                <div className="form-field">
                  <label htmlFor="settings-phone">Phone Number</label>
                  <input
                    id="settings-phone"
                    type="tel"
                    autoComplete="tel"
                    maxLength={20}
                    value={accountForm.customerPhone}
                    onChange={setAccountField("customerPhone")}
                    placeholder="+91 98765 43210"
                    disabled={phoneIsLogin}
                    aria-invalid={Boolean(accountErrors.customerPhone)}
                    aria-describedby={accountErrors.customerPhone ? "settings-phone-error" : phoneIsLogin ? "settings-phone-hint" : undefined}
                  />
                  {accountErrors.customerPhone ? (
                    <span id="settings-phone-error" className="field-hint field-hint--error">{accountErrors.customerPhone}</span>
                  ) : phoneIsLogin ? (
                    <span id="settings-phone-hint" className="field-hint"><AlertCircle size={12} aria-hidden="true" />You sign in with this number, so it can&apos;t be changed here.</span>
                  ) : null}
                </div>
              </div>
            </div>

            <div className="settings-actions">
              <button type="submit" className="btn-primary" disabled={!accountChanged || savingAccount}>
                <Save size={15} aria-hidden="true" />
                {savingAccount ? "Saving…" : "Save Changes"}
              </button>
            </div>
          </form>
        );

      case "notifications":
        return (
          <div className="settings-body">
            <div className="settings-section">
              <h4>Alerts in this browser</h4>
              <p>When a listing is approved or rejected, a buyer enquires, or we have an offer for you.</p>
              <p role="status">{ALERT_STATUS[alerts]}</p>
            </div>
            {alerts === "off" && (
              <div className="settings-actions">
                <button type="button" className="btn-primary" onClick={handleAlertsOn} disabled={turningOn}>
                  <Bell size={15} aria-hidden="true" />
                  {turningOn ? "Turning on…" : "Turn on alerts"}
                </button>
              </div>
            )}
          </div>
        );

      case "security":
        return (
          <div className="settings-body">
            <div className="settings-section">
              <h4>Change Password</h4>
              <p>Use a strong password with at least 8 characters.</p>
              <div className="form-row form-col">
                <div className="form-field">
                  <label>Current Password</label>
                  <input
                    type="password"
                    value={passwordForm.currentPassword}
                    onChange={(e) => setPasswordForm((p) => ({ ...p, currentPassword: e.target.value }))}
                    placeholder="Enter current password"
                  />
                </div>
                <div className="form-field">
                  <label>New Password</label>
                  <input
                    type="password"
                    value={passwordForm.newPassword}
                    onChange={(e) => setPasswordForm((p) => ({ ...p, newPassword: e.target.value }))}
                    placeholder="Min. 8 characters"
                  />
                </div>
                <div className="form-field">
                  <label>Confirm New Password</label>
                  <input
                    type="password"
                    value={passwordForm.confirmPassword}
                    onChange={(e) => setPasswordForm((p) => ({ ...p, confirmPassword: e.target.value }))}
                    placeholder="Re-enter new password"
                  />
                </div>
              </div>
            </div>

            <div className="settings-actions">
              <button className="btn-primary" onClick={handlePasswordSave} disabled={savingPassword}>
                <Save size={15} />
                {savingPassword ? "Updating..." : "Update Password"}
              </button>
            </div>

            <div className="settings-divider" />

            <div className="settings-section danger-zone">
              <h4 className="danger-title">Danger Zone</h4>
              <p>Permanently delete your account and all associated data. This action cannot be undone.</p>
              <button
                className="btn-danger"
                onClick={() => toast.error("Please contact support to delete your account.")}
              >
                Delete My Account
              </button>
            </div>
          </div>
        );

      default:
        return null;
    }
  };

  return (
    <div className="tab-panel">
      <div className="panel-header">
        <h2>Settings</h2>
        <p className="panel-subtitle">Manage your account, notifications, and security</p>
      </div>

      <div className="settings-layout">
        <nav
          className="settings-subnav"
          aria-label="Settings sections"
          style={{ "--subnav-active": SETTINGS_TABS.findIndex((t) => t.key === settingsTab) }}
        >
          {SETTINGS_TABS.map(({ key, label, icon: Icon }) => (
            <button
              key={key}
              className={`subnav-item ${settingsTab === key ? "active" : ""}`}
              aria-current={settingsTab === key ? "true" : undefined}
              onClick={() => setSettingsTab(key)}
            >
              <Icon size={16} strokeWidth={1.75} />
              {label}
            </button>
          ))}
        </nav>

        <div key={settingsTab} className="settings-panel">{renderSettingsBody()}</div>
      </div>
    </div>
  );
};

export default SettingsTab;