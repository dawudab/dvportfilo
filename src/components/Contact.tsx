import { contact, vega } from "@/content/site";
import styles from "./Contact.module.css";

/** The two contact routes: email (people) and Vega (AI receptionist). */
export function ContactLinks({ compact = false }: { compact?: boolean }) {
  return (
    <ul className={`${styles.list} ${compact ? styles.compact : ""}`}>
      <li>
        <span className="pixel-label">Email</span>
        <a href={`mailto:${contact.email}`} className={styles.link}>
          {contact.email}
        </a>
      </li>
      <li>
        <span className="pixel-label">
          Call {vega.name}, {vega.role}
        </span>
        <a href={contact.phoneHref} className={styles.link}>
          {contact.phoneDisplay}
        </a>
      </li>
    </ul>
  );
}

export function SiteFooter() {
  return (
    <footer id="contact" className={styles.footer} tabIndex={-1}>
      <div className={`wrap ${styles.inner}`}>
        <div>
          <h2 className={styles.heading}>Contact DV Labs</h2>
          <p className={styles.note}>
            Email reaches the studio. {vega.name} is {vega.role} and answers calls.
          </p>
        </div>
        <ContactLinks />
      </div>
      <div className={`wrap ${styles.fine}`}>
        <p>© 2026 DV Labs · Portfolio of Derrick Parker Jr.</p>
      </div>
    </footer>
  );
}
