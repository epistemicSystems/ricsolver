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
});
