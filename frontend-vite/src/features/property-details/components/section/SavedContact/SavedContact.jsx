import { Mail, Phone } from "lucide-react";
import { initialsOf } from "../../../../customer-dashboard/CustomerProfileDashComponents/tabs/profileHelpers";
import "./SavedContact.css";

// Shown instead of the name, phone and email fields to a logged-in customer.
const SavedContact = ({ contact, onChange, disabled }) => (
  <div className="saved-contact">
    <div className="saved-contact__head">
      <span className="saved-contact__avatar" aria-hidden="true">{initialsOf(contact.customerName)}</span>
      <div className="saved-contact__who">
        <span className="saved-contact__label">Sending as</span>
        <strong className="saved-contact__name">{contact.customerName}</strong>
      </div>
      <button type="button" className="saved-contact__change" onClick={onChange} disabled={disabled}>
        Change
      </button>
    </div>
    <div className="saved-contact__details">
      <span><Phone size={14} aria-hidden="true" />+91 {contact.customerPhone}</span>
      <span><Mail size={14} aria-hidden="true" />{contact.customerEmail}</span>
    </div>
  </div>
);

export default SavedContact;
