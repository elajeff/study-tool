import Link from "next/link";

export default function NotFound() {
  return <main className="auth-page"><section className="auth-card"><h1>Page not found</h1><p className="muted">This page does not exist.</p>
    <Link className="button button-dark" href="/">Go to the home page</Link></section></main>;
}
