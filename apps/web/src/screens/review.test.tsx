import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { findFamily, type LoadedFamily } from "../data/families";
import { ReviewScreen } from "./Review";
import { renderAt } from "./bench/test-utils";

/** fixture-tiny knocked back to all-draft in memory: UI tests never depend on real curation state. */
function draftFixture(): LoadedFamily {
  const fx = findFamily("fixture-tiny")!;
  const clone = structuredClone({ bundle: fx.bundle, diagram: fx.diagram });
  const walk = (x: unknown): void => {
    if (Array.isArray(x)) return x.forEach(walk);
    if (!x || typeof x !== "object") return;
    const r = x as Record<string, unknown>;
    if (r.provenance && typeof r.provenance === "object") {
      const p = r.provenance as Record<string, unknown>;
      p.status = "draft";
      delete p.validatedBy;
      delete p.validatedAt;
    }
    Object.values(r).forEach(walk);
  };
  walk(clone);
  return { ...clone, diagramSvg: fx.diagramSvg };
}

const renderScreen = (family: LoadedFamily) =>
  render(
    <MemoryRouter>
      <ReviewScreen family={family} />
    </MemoryRouter>,
  );

const fetchMock = vi.fn();

describe("review screen (fixture-tiny)", () => {
  beforeEach(() => {
    sessionStorage.clear();
    fetchMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
  });
  afterEach(() => vi.unstubAllGlobals());

  it("accept-all on a section posts validated-by decisions once a reviewer is named", async () => {
    fetchMock.mockResolvedValue({ json: async () => ({ ok: true, accepted: 8, findings: [], errors: [], wrote: ["bom.json"] }) });
    const user = userEvent.setup();
    renderScreen(draftFixture());

    expect(screen.getByRole("button", { name: "Apply 0 decisions" })).toBeDisabled();
    await user.click(screen.getByRole("button", { name: "Accept all drafts in bom.json" }));
    const apply = screen.getByRole("button", { name: "Apply 8 decisions" });
    expect(apply).toBeDisabled(); // accepting requires a reviewer for validatedBy
    await user.type(screen.getByLabelText(/Reviewer/), "Z");
    await user.click(apply);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as [string, { method: string; body: string }];
    expect(url).toBe("/__review/fixture-tiny");
    expect(init.method).toBe("POST");
    const payload = JSON.parse(init.body) as { reviewer: string; decisions: { ref: string; expect: string; action: string }[] };
    expect(payload.reviewer).toBe("Z");
    expect(payload.decisions).toHaveLength(8);
    expect(payload.decisions[0]).toMatchObject({ ref: "bom/0", action: "accept" });
    expect(payload.decisions[0]!.expect).toContain(" · ");
    expect(await screen.findByText("Wrote 8 validations")).toBeInTheDocument();
  });

  it("a reject needs no reviewer, carries its note, and comes back as a finding", async () => {
    fetchMock.mockResolvedValue({
      json: async () => ({ ok: true, accepted: 0, findings: [{ ref: "family", expect: "fixture-tiny", note: "wrong paradigm" }], errors: [], wrote: [] }),
    });
    const user = userEvent.setup();
    renderScreen(draftFixture());

    await user.click(screen.getByRole("button", { name: "Reject family" }));
    await user.type(screen.getByLabelText("Why is family.json wrong?"), "wrong paradigm");
    await user.click(screen.getByRole("button", { name: "Apply 1 decisions" }));

    const payload = JSON.parse((fetchMock.mock.calls[0] as [string, { body: string }])[1].body) as { decisions: unknown[] };
    expect(payload.decisions).toEqual([{ ref: "family", expect: "fixture-tiny", action: "reject", note: "wrong paradigm" }]);
    expect(await screen.findByText(/rejected/)).toBeInTheDocument();
    expect(screen.getByText(/wrong paradigm/)).toBeInTheDocument();
  });

  it("a fully validated family has nothing to decide, and /review lists every loaded family", () => {
    const validated = renderAt("/review/fixture-tiny");
    expect(screen.getByRole("button", { name: "Apply 0 decisions" })).toBeDisabled();
    expect(screen.queryByRole("button", { name: /Accept all drafts/ })).not.toBeInTheDocument();
    expect(screen.getAllByText("nothing to decide").length).toBeGreaterThan(0);
    validated.unmount();

    renderAt("/review");
    expect(screen.getByText("fixture-tiny")).toBeInTheDocument();
    expect(screen.getByText("danfoss-charlynn-2000-005")).toBeInTheDocument();
  });
});
