// Where a "Post property" link goes. Someone whose account can already post skips
// the role picker on /post-property and lands on the form in their profile (the
// Post tab explains it if their email or agent account isn't approved yet).
import { CUSTOMER_LISTINGS_ENABLED } from "../config/features";
import { AGENT_STATUS, LISTED_BY } from "../constants/roles";

export const POST_TAB_PATH = "/customer-profile?tab=post";

export const isAgentAccount = (customer) =>
  (customer?.agent?.status ?? AGENT_STATUS.NONE) !== AGENT_STATUS.NONE;

// role: LISTED_BY.AGENT for links meant for agents. A plain customer can't post
// as an agent, so they get the role picker with Agent chosen, which explains it.
export const postPropertyPath = (customer, role) => {
  const needsAgentSignup = role === LISTED_BY.AGENT && !isAgentAccount(customer);
  if (customer && CUSTOMER_LISTINGS_ENABLED && !needsAgentSignup) return POST_TAB_PATH;
  return role === LISTED_BY.AGENT ? "/post-property?role=agent" : "/post-property";
};
