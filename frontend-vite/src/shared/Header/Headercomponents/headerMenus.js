// Content of the "For Owners" and "For Agents" header menus (HeaderMegaMenu).
// signupPath is where "Post Property" (list item and banner button) goes.
// items are placeholders until those pages exist; they render as "Coming soon".

export const OWNER_MENU = Object.freeze({
  label: "For Owners",
  railLabel: "Owner Offerings",
  signupPath: "/customer-signup",
  items: ["Owner Services"],
  banner: Object.freeze({
    title: "Sell faster at the right price!",
    text: "List your property now for FREE",
  }),
});

export const AGENT_MENU = Object.freeze({
  label: "For Agents",
  railLabel: "Agent Offerings",
  signupPath: "/agent-signup",
  items: ["Agent Services"],
  banner: Object.freeze({
    title: "Reach more buyers with your listings!",
    text: "Join as an agent and list for FREE",
  }),
});
