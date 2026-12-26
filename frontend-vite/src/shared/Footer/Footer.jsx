import { useContext } from "react";
import { ArrowRight, ArrowUp, LifeBuoy, Mail, MapPin, Phone } from "lucide-react";
import { AuthContext } from "../../contexts/AuthContext";
import { postPropertyPath } from "../../utils/postPropertyPath";
import "./Footer.css";

// ─── Static data ──────────────────────────────────────────────────────────────

const EXPLORE_LINKS = [
  { label: "Properties",       href: "/properties" },
  { label: "Compare projects", href: "/compare" },
  { label: "Smart search",     href: "/" },
  { label: "For buyers",       href: "/buyer" },
  { label: "Avodah Loan",      href: "/apnaloan" },
  { label: "Home Interiors",   href: "/interior" },
];

const COMPANY_LINKS = [
  { label: "About us",        href: "/#about" },
  { label: "News",            href: "/property-guide" },
  { label: "Testimonials",    href: "/#testimonials" },
  { label: "For developers",  href: "/developer" },
  { label: "Developer login", href: "/login" },
  { label: "Sitemap",         href: "/sitemap.xml" },
];

const CONTACT_LINKS = [
  { label: "+91 99999 99999",         href: "tel:+919999999999",              Icon: Phone },
  { label: "info@compareprojects.in", href: "mailto:info@compareprojects.in", Icon: Mail },
  { label: "Mumbai, Maharashtra",                                              Icon: MapPin },
  { label: "Support & Help",          href: "/#contact",                      Icon: LifeBuoy },
];

// Only links with a confirmed `href` render. Fill these in once the company's
// real profiles exist — until then the row is hidden rather than pointing at
// accounts we may not own.
const SOCIAL_LINKS = [
  { label: "Instagram", href: null },
  { label: "LinkedIn",  href: null },
  { label: "YouTube",   href: null },
  { label: "Facebook",  href: null },
].filter((s) => s.href);

const LEGAL_LINKS = [
  { label: "Privacy policy", href: "/privacy-policy" },
  { label: "Terms of use",   href: "/terms" },
  { label: "Disclaimer",     href: "/disclaimer" },
  { label: "Cookie policy",  href: "/cookie-policy" },
];

// ─── Footer ───────────────────────────────────────────────────────────────────

const LinkColumn = ({ title, links }) => (
  <div>
    <h2 className="site-footer__col-title">{title}</h2>
    <ul className="site-footer__col-list">
      {links.map((l) => (
        <li key={l.label}><a href={l.href}>{l.label}</a></li>
      ))}
    </ul>
  </div>
);

const scrollToTop = () => {
  const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  window.scrollTo({ top: 0, behavior: reduce ? "auto" : "smooth" });
};

// Layout: a floating rounded navy card. Top: brand block (logo, tagline,
// description, CTA) on the left, then Explore / Company / Contact columns.
// Bottom, under a divider: copyright, legal links, back to top.
const Footer = () => {
  const auth = useContext(AuthContext);

  return (
    <footer className="site-footer">
      <div className="site-footer__card">
        <div className="site-footer__main">
          <div className="site-footer__brand">
            <a href="/" className="site-footer__logo-link" aria-label="CompareProjects home">
              <img
                className="site-footer__logo"
                src="/compare-logo-mark.webp"
                alt=""
                width="56"
                height="56"
                loading="lazy"
                decoding="async"
              />
              <span aria-hidden="true">
                <span className="site-footer__wordmark">
                  CompareProjects
                  <sup className="site-footer__tm">TM</sup>
                </span>
                <span className="site-footer__tagline">Compare first, then choose your home</span>
              </span>
            </a>
            <p className="site-footer__about">
              Search homes and projects across India, compare them side by side, and shortlist the ones that suit you.
            </p>
            {SOCIAL_LINKS.length > 0 && (
              <ul className="site-footer__social" aria-label="CompareProjects on social media">
                {SOCIAL_LINKS.map((s) => (
                  <li key={s.label}>
                    <a href={s.href} target="_blank" rel="noopener noreferrer">
                      {s.label}
                    </a>
                  </li>
                ))}
              </ul>
            )}
            <a href={postPropertyPath(auth?.currentUser)} className="site-footer__cta">
              Post property free
              <ArrowRight size={16} aria-hidden="true" />
            </a>
          </div>

          <nav className="site-footer__links" aria-label="Footer">
            <LinkColumn title="Explore" links={EXPLORE_LINKS} />
            <LinkColumn title="Company" links={COMPANY_LINKS} />
          </nav>

          <div>
            <h2 className="site-footer__col-title">Contact</h2>
            <ul className="site-footer__col-list" aria-label="Contact">
              {CONTACT_LINKS.map(({ label, href, Icon }) => {
                const Tag = href ? "a" : "span";
                return (
                  <li key={label}>
                    <Tag href={href} className="site-footer__contact-item">
                      <Icon size={16} aria-hidden="true" />
                      {label}
                    </Tag>
                  </li>
                );
              })}
            </ul>
          </div>
        </div>

        <div className="site-footer__bottom">
          <p className="site-footer__copy">© {new Date().getFullYear()} CompareProjects Pvt. Ltd.</p>
          <ul className="site-footer__legal" aria-label="Legal">
            {LEGAL_LINKS.map((l) => (
              <li key={l.label}><a href={l.href}>{l.label}</a></li>
            ))}
          </ul>
          <button type="button" className="site-footer__top" onClick={scrollToTop}>
            Back to top
            <ArrowUp size={16} aria-hidden="true" />
          </button>
        </div>
      </div>
    </footer>
  );
};

export default Footer;
