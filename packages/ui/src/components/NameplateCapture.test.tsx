import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NameplateCapture } from "./NameplateCapture";

describe("NameplateCapture", () => {
  it("offers the shutter before a photo is taken", async () => {
    const user = userEvent.setup();
    const onCapture = vi.fn();
    render(<NameplateCapture phase="idle" onCapture={onCapture} />);
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Photograph the nameplate" }));
    expect(onCapture).toHaveBeenCalledTimes(1);
  });

  it("shows the read with its confidence and hands over only the confirmed text", async () => {
    const user = userEvent.setup();
    const onUse = vi.fn();
    const onRetake = vi.fn();
    const onTextChange = vi.fn();
    render(<NameplateCapture phase="confirm" text=" FX 45 ?/10-N " confidence={0.82} onUse={onUse} onRetake={onRetake} onTextChange={onTextChange} />);
    expect(screen.getByText(/OCR confidence 0\.82/)).toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: /confirm or correct/ })).toHaveValue(" FX 45 ?/10-N ");
    await user.type(screen.getByRole("textbox"), "M");
    expect(onTextChange).toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Use this code" }));
    expect(onUse).toHaveBeenCalledWith("FX 45 ?/10-N");
    await user.click(screen.getByRole("button", { name: "Retake" }));
    expect(onRetake).toHaveBeenCalledTimes(1);
  });

  it("cannot use an empty read", () => {
    render(<NameplateCapture phase="confirm" text="" />);
    expect(screen.getByRole("button", { name: "Use this code" })).toBeDisabled();
  });

  it("says the photo is with the model while it reads, and can be cancelled", async () => {
    const user = userEvent.setup();
    const onRetake = vi.fn();
    render(<NameplateCapture phase="reading" onRetake={onRetake} />);
    expect(screen.getByRole("status")).toHaveTextContent("Reading the nameplate");
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(onRetake).toHaveBeenCalledTimes(1);
  });

  it("a failed read leaves the shutter usable and points at the keyboard", () => {
    render(<NameplateCapture phase="idle" error="The nameplate could not be read." />);
    expect(screen.getByRole("status")).toHaveTextContent("The nameplate could not be read. Type the code instead");
    expect(screen.getByRole("button", { name: "Photograph the nameplate" })).toBeEnabled();
  });

  it("shows the plate's other lines without letting them into the code", () => {
    render(<NameplateCapture phase="confirm" text="FX 45 C1/10-N" otherLines={["S/N 4471-2", "2019-04"]} />);
    expect(screen.getByText("Also on the plate — not part of the code:")).toBeInTheDocument();
    expect(screen.getByText("S/N 4471-2")).toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: /confirm or correct/ })).toHaveValue("FX 45 C1/10-N");
  });
});
