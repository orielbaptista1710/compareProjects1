// Site theme for the admin screens, which are built with Material UI. Covers its
// dialogs, menus and the listings table as well.
// MUI calculates shades from the palette, so it needs real hex values: keep them
// in sync with styles/tokens.css. Everything else reads the tokens directly.
import { createTheme } from "@mui/material/styles";

const heading = { fontFamily: "var(--font-heading)", fontWeight: 600 };

const adminTheme = createTheme({
  palette: {
    primary: { main: "#2457ff", dark: "#1a43d6", light: "#6a8bff", contrastText: "#ffffff" },
    error: { main: "#dc2626" },
    success: { main: "#15803d" },
    warning: { main: "#92400e" },
    info: { main: "#2457ff" },
    text: { primary: "#151b33", secondary: "#505a73" },
    divider: "#dde2ee",
    background: { default: "#f8faff", paper: "#ffffff" },
  },
  shape: { borderRadius: 12 },
  typography: {
    fontFamily: "var(--font-body)",
    h5: heading,
    h6: heading,
    button: { fontFamily: "var(--font-heading)", fontWeight: 600, textTransform: "none" },
  },
  components: {
    // Keep the page scrollbar while a menu or dialog is open: hiding it changes the
    // page width, which made the navbar and page move. "contain" stops the wheel
    // from scrolling the page behind instead.
    MuiModal: {
      defaultProps: { disableScrollLock: true },
      styleOverrides: { root: { overflow: "hidden", overscrollBehavior: "contain" } },
    },
    // Fixed by default, which lets the wheel past the "contain" above
    MuiBackdrop: { styleOverrides: { root: { position: "absolute" } } },
    MuiPopover: {
      defaultProps: { disableScrollLock: true },
      styleOverrides: { root: { overflow: "hidden", overscrollBehavior: "contain" } },
    },
    MuiButton: {
      defaultProps: { disableElevation: true },
      styleOverrides: { root: { borderRadius: "var(--radius-full)", paddingInline: "var(--space-4)" } },
    },
    MuiOutlinedInput: {
      styleOverrides: { root: { background: "var(--color-surface)" }, notchedOutline: { borderColor: "var(--color-line-strong)" } },
    },
    MuiChip: {
      styleOverrides: {
        root: { fontWeight: 600 },
        // Tinted instead of outlined, like the pills on the profile page
        outlined: {
          border: 0,
          background: "var(--color-ink-fill)",
          "&.MuiChip-colorSuccess": { background: "var(--color-success-bg)" },
          "&.MuiChip-colorError": { background: "var(--color-error-bg)" },
          "&.MuiChip-colorWarning": { background: "var(--color-highlight-tint)" },
          "&.MuiChip-colorInfo": { background: "var(--color-primary-tint)" },
        },
      },
    },
    // Pill switch, same look as Settings on the profile page
    MuiTabs: {
      styleOverrides: {
        root: {
          width: "fit-content",
          maxWidth: "100%",
          minHeight: 0,
          padding: "var(--space-1)",
          border: "1px solid var(--color-line)",
          borderRadius: "var(--radius-full)",
          background: "var(--color-surface)",
        },
        indicator: { height: "100%", borderRadius: "var(--radius-full)", background: "var(--color-primary-deep)" },
      },
    },
    MuiTab: {
      styleOverrides: {
        root: {
          zIndex: 1,
          minHeight: 40,
          padding: "0 var(--space-5)",
          borderRadius: "var(--radius-full)",
          transition: "color var(--dur-medium) var(--ease-out)",
          "&.Mui-selected": { color: "var(--color-on-dark)" },
          "&.Mui-focusVisible": { outline: "2px solid var(--color-primary)", outlineOffset: -2 },
        },
      },
    },
    MuiDialog: { styleOverrides: { paper: { borderRadius: "var(--radius-lg)", boxShadow: "var(--shadow-pop)" } } },
    MuiDialogTitle: { styleOverrides: { root: { padding: "var(--space-5) var(--space-5) var(--space-3)" } } },
    MuiDialogContent: { styleOverrides: { root: { paddingInline: "var(--space-5)" } } },
    MuiDialogActions: { styleOverrides: { root: { padding: "var(--space-4) var(--space-5)" } } },
    MuiTableCell: {
      styleOverrides: {
        root: { padding: "var(--space-3) var(--space-4)" },
        head: { background: "var(--color-bg-page)", color: "var(--color-ink-muted)", fontWeight: 600 },
      },
    },
    MuiTooltip: { styleOverrides: { tooltip: { background: "var(--color-ink)", fontSize: "var(--text-help)" } } },
  },
});

export default adminTheme;
