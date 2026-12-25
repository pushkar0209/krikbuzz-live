export function Footer() {
  return (
    <footer
      className="mt-16 border-t pt-8 pb-24 md:pb-8 text-xs"
      style={{ borderColor: "var(--border)", color: "var(--text-muted)" }}
    >
      <div className="mx-auto flex max-w-7xl flex-col gap-2 px-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <p className="font-medium">
          Krikbuzz Live — Production Cricket Data &amp; Intelligence Platform
        </p>
        <p>
          Historical match data sourced from{" "}
          <a
            href="https://cricsheet.org/"
            target="_blank"
            rel="noreferrer"
            className="underline hover:opacity-80"
            style={{ color: "var(--accent)" }}
          >
            Cricsheet
          </a>{" "}
          under the{" "}
          <a
            href="https://opendatacommons.org/licenses/by/1-0/"
            target="_blank"
            rel="noreferrer"
            className="underline hover:opacity-80"
          >
            Open Data Commons Attribution License (ODC-By v1.0)
          </a>
          .
        </p>
      </div>
    </footer>
  );
}
