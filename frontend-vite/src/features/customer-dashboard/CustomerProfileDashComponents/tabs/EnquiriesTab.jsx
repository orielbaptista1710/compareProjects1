// tabs/EnquiriesTab.jsx
// The lead inbox: buyers who enquired on this owner's or agent's listings,
// newest first. Read-only. Buyer details are shown as plain text; call and
// email are also one-tap actions.
import { useState } from "react";
import { Phone, Mail } from "lucide-react";
import useMyEnquiries from "../../hooks/useMyEnquiries";
import { formatWhen, initialsOf, telHref } from "./enquiryFormat";
import "./EnquiriesTab.css";

const EnquiryRow = ({ enquiry }) => {
  const name = enquiry.buyerName || "Buyer";
  return (
    <div className="eq-row" role="row">
      <div className="eq-buyer" role="cell">
        <span className="eq-avatar" aria-hidden="true">{initialsOf(enquiry.buyerName)}</span>
        <div className="eq-buyer__text">
          <p className="eq-buyer__name">{name}</p>
          <time className="eq-buyer__when" dateTime={enquiry.createdAt}>
            {formatWhen(enquiry.createdAt)}
          </time>
          {enquiry.buyerPhone && <p className="eq-buyer__detail">{enquiry.buyerPhone}</p>}
          {enquiry.buyerEmail && <p className="eq-buyer__detail">{enquiry.buyerEmail}</p>}
        </div>
      </div>

      <div className="eq-about" role="cell">
        {enquiry.propertyTitle && <p className="eq-about__listing">{enquiry.propertyTitle}</p>}
        {enquiry.message && <p className="eq-about__message">{enquiry.message}</p>}
        {enquiry.loanInterest && <span className="eq-chip">Interested in a home loan</span>}
      </div>

      <div className="eq-actions" role="cell">
        {enquiry.buyerPhone && (
          <a
            className="eq-action eq-action--call"
            href={telHref(enquiry.buyerPhone)}
            aria-label={`Call ${name}`}
            title="Call"
          >
            <Phone size={18} aria-hidden="true" />
          </a>
        )}
        {enquiry.buyerEmail && (
          <a
            className="eq-action"
            href={`mailto:${encodeURIComponent(enquiry.buyerEmail)}`}
            aria-label={`Email ${name}`}
            title="Email"
          >
            <Mail size={18} aria-hidden="true" />
          </a>
        )}
      </div>
    </div>
  );
};

const EnquiriesTab = () => {
  const [page, setPage] = useState(1);
  const { enquiries, total, totalPages, isPending, isError, isFetching, refetch } = useMyEnquiries({ page });

  // The total can shrink while the owner is on a later page; that page is then
  // empty. Step back to the last real page instead of showing a blank board.
  if (!isPending && !isError && total > 0 && page > totalPages) setPage(totalPages);

  let body;
  if (isPending) {
    body = <p className="eq-state" role="status">Loading enquiries…</p>;
  } else if (isError) {
    body = (
      <div className="eq-state" role="alert">
        <p>We couldn't load your enquiries.</p>
        <button type="button" className="btn-secondary" onClick={() => refetch()}>
          Try again
        </button>
      </div>
    );
  } else if (total === 0) {
    body = (
      <div className="eq-state">
        <h3 className="eq-state__title">No enquiries yet</h3>
        <p>When a buyer enquires on one of your live listings, they'll appear here.</p>
      </div>
    );
  } else {
    body = (
      <div className="eq-board">
        <div role="table" aria-label="Enquiries">
          <div className="eq-head" role="row">
            <span role="columnheader">Buyer</span>
            <span role="columnheader">Listing and message</span>
            <span role="columnheader" className="eq-head__contact">Contact</span>
          </div>
          <div className="eq-list" role="rowgroup" aria-busy={isFetching}>
            {enquiries.map((e) => (
              <EnquiryRow key={e.id} enquiry={e} />
            ))}
          </div>
        </div>
        {totalPages > 1 && (
          <nav className="eq-pager" aria-label="Enquiries pages">
            <button
              type="button"
              className="btn-secondary"
              onClick={() => setPage((p) => p - 1)}
              disabled={page <= 1}
            >
              Previous
            </button>
            <span className="eq-pager__label">
              Page {page} of {totalPages}
            </span>
            <button
              type="button"
              className="btn-secondary"
              onClick={() => setPage((p) => p + 1)}
              disabled={page >= totalPages}
            >
              Next
            </button>
          </nav>
        )}
      </div>
    );
  }

  const count = !isPending && !isError && total > 0 ? `${total} ${total === 1 ? "enquiry" : "enquiries"} · ` : "";

  return (
    <div className="tab-panel">
      <div className="panel-header">
        <h2>Enquiries</h2>
        <p className="panel-subtitle">
          {count}Buyers who asked about your listings. Use their details only to follow up on that enquiry.
        </p>
      </div>
      {body}
    </div>
  );
};

export default EnquiriesTab;
