"use client";

export default function WorkspaceError({ retry }: { retry: () => void }) {
  return <section className="panel"><h2>Something went wrong</h2><p>This page could not be loaded.</p>
    <button type="button" className="button button-dark" onClick={() => retry()}>Try again</button></section>;
}
