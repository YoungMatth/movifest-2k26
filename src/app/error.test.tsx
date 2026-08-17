import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import ErrorPage from "./error";

describe("official feed failure state", () => {
  it("explains the outage and never substitutes demo scores", () => {
    const markup = renderToStaticMarkup(
      <ErrorPage error={new Error("Supabase unavailable")} reset={() => undefined} />,
    );

    expect(markup).toContain("Il feed ha perso palla.");
    expect(markup).toContain("Nessun punteggio demo");
    expect(markup).toContain("Riconnetti il feed");
    expect(markup).not.toContain("Southside");
    expect(markup).not.toContain("13—12");
  });
});
