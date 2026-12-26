import { useContext, useMemo } from "react";
import { AuthContext } from "../contexts/AuthContext";
import { isValidEmail } from "../utils/emailValidation";
import { isValidIndianMobile, normalizeIndianMobile } from "../utils/phoneInput";

// The logged-in customer's name, phone and email for the enquiry forms.
// isComplete: all three would pass the form's checks, so nothing needs typing.
// (Google sign-ups have no phone until they add one.)
export default function useSavedContact() {
  const { currentUser } = useContext(AuthContext) ?? {};
  const { customerName, customerPhone, customerEmail } = currentUser ?? {};

  return useMemo(() => {
    const contact = {
      customerName: (customerName ?? "").trim(),
      customerPhone: normalizeIndianMobile(customerPhone),
      customerEmail: (customerEmail ?? "").trim(),
    };
    const nameLength = contact.customerName.length;
    const isComplete =
      nameLength >= 2 && nameLength <= 100 &&
      isValidIndianMobile(contact.customerPhone) &&
      isValidEmail(contact.customerEmail);
    return { contact, isComplete };
  }, [customerName, customerPhone, customerEmail]);
}
