import Link from "next/link";

export default function WorkspaceNotFound() {
  return <section className="panel"><h2>Page not found</h2><p>This page does not exist in your account.</p>
    <Link className="button button-dark" href="/dashboard">Go to Dashboard</Link></section>;
}
