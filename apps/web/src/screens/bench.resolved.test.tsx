import { beforeEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { db } from "../store/db";
import { itemState, onlySession, pane, renderAt, resetBench } from "./bench/test-utils";

const CODE_FIELD = "Model code — type or paste from the nameplate";

async function startResolved(user: ReturnType<typeof userEvent.setup>) {
  renderAt("/");
  await user.type(screen.getByLabelText(CODE_FIELD), "FX 20 C1/10L-VM");
  await user.click(screen.getByRole("button", { name: "Decode" }));
  expect(await screen.findByText(/Repair-resolved/)).toBeInTheDocument();
}

describe("bench: resolved state (fixture-tiny)", () => {
  beforeEach(resetBench);

  it("a fully determined code lands straight on the packet with the right lines", async () => {
    const user = userEvent.setup();
    await startResolved(user);
    expect(pane("Resolved")).not.toBeNull();
    expect(screen.getByText("FX-HSG-20")).toBeInTheDocument();
    expect(screen.getByText("FX-VP-L")).toBeInTheDocument();
    expect(screen.getByText("FX-SK-V")).toBeInTheDocument();
    expect(screen.queryByText("FX-HSG-10")).not.toBeInTheDocument();
    expect(screen.getByText("FX 20 C1/10L-VM")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Export packet" })).toBeInTheDocument();
    expect(onlySession().resolvedAt).not.toBeNull();

    // Selection sync: a BOM row selects its callout.
    await user.click(screen.getByText("FX-VP-L"));
    expect(document.querySelector('[data-item="12"]')).toHaveAttribute("data-selected", "true");
    await user.click(screen.getByText("FX-VP-L"));
    expect(document.querySelector('[data-item="12"]')).not.toHaveAttribute("data-selected");
  });

  it("marks failed parts from the BOM and the diagram; the export follows the marks and is persisted", async () => {
    const user = userEvent.setup();
    await startResolved(user);
    await user.click(screen.getByRole("button", { name: "Mark failed parts" }));
    expect(screen.getByText("tap callouts or BOM rows to mark")).toBeInTheDocument();

    await user.click(screen.getByRole("checkbox", { name: "Mark item 7 failed" }));
    expect(screen.getByText("1 part marked failed")).toBeInTheDocument();
    expect(itemState("7")).toBe("failed");

    fireEvent.click(document.querySelector('[data-item="20"]')!);
    expect(screen.getByText("2 parts marked failed")).toBeInTheDocument();
    expect(itemState("20")).toBe("failed");

    await user.click(screen.getByRole("button", { name: "Done marking" }));
    await user.click(screen.getByRole("button", { name: "Export failed-parts list (2)" }));
    expect(await screen.findByText("failed-parts_FX-20-C1-10L-VM.json → bench export folder")).toBeInTheDocument();

    const rows = await db.sessions.toArray();
    expect(rows).toHaveLength(1);
    expect(rows[0]!.failedItems).toEqual(["7", "20"]);
    expect(rows[0]!.evidence).toHaveLength(1);
  });

  it("New session returns to entry, and the packet stays reachable by its URL", async () => {
    const user = userEvent.setup();
    await startResolved(user);
    const { id } = onlySession();
    await user.click(screen.getByRole("button", { name: "New session" }));
    expect(await screen.findByLabelText("Model code — type or paste from the nameplate")).toBeInTheDocument();
    expect(pane("Entry")).not.toBeNull();

    cleanup();
    renderAt(`/session/${id}/packet`);
    expect(await screen.findByText("FX-HSG-20")).toBeInTheDocument();
    expect(pane("Resolved")).not.toBeNull();
  });
});
