import { AppWindow, Apple, Globe, MonitorSmartphone, Smartphone } from "lucide-react";

// Same values as backend/constants/notifications.js
export const AUDIENCES = [
  { value: "all", label: "All devices", note: "Website and both apps", Icon: MonitorSmartphone },
  { value: "web", label: "Website", note: "Browsers", Icon: Globe },
  { value: "app", label: "Both apps", note: "Android and iPhone", Icon: AppWindow },
  { value: "android", label: "Android app", note: "Android only", Icon: Smartphone },
  { value: "ios", label: "iPhone app", note: "iPhone only", Icon: Apple },
];

export const AUDIENCE_LABELS = Object.fromEntries(AUDIENCES.map(({ value, label }) => [value, label]));
