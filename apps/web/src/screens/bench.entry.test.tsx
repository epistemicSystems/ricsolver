import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { OcrRead } from "@resolver/schemas/ocr";
import { useSessionStore } from "../store/session";
import { onlySession, pane, renderAt, resetBench } from "./bench/test-utils";

const CODE_FIELD = "Model code — type or paste from the nameplate";

/** jsdom has neither object URLs nor `createImageBitmap`; the reader falls back to the raw bytes. */
function stubBrowserBits() {
  vi.stubGlobal("URL", Object.assign(URL, { createObjectURL: () => "blob:nameplate", revokeObjectURL: () => {} }));
}

const jpeg = () => new File([new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10])], "nameplate.jpg", { type: "image/jpeg" });

/** A proxy that answers with one read, and records what it was sent. */
function stubProxy(read: OcrRead | Error) {
  const fetchMock = vi.fn(async (_url: string, init?: RequestInit) => {
    if (read instanceof Error) throw read;
    return {
      ok: true,
      status: 200,
      headers: new Headers({ "content-type": "application/json" }),
      json: async () => read,
      _sent: init?.body,
    } as unknown as Response;
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

describe("bench: entry state (fixture-tiny)", () => {
  beforeEach(resetBench);

  it("frames the family chips on the left, and decodes what is typed before it is submitted", async () => {
    const user = userEvent.setup();
    renderAt("/");
    expect(pane("Diagram pane")).not.toBeNull();
    expect(pane("Entry")).not.toBeNull();
    expect(screen.getByText("Fixture bench")).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Decode" })).not.toBeInTheDocument();

    await user.type(screen.getByLabelText(CODE_FIELD), "FX 45 ?/10-N");
    expect(screen.getByRole("heading", { name: "Decode" })).toBeInTheDocument();
    expect(screen.getByText("12 variants match")).toBeInTheDocument();
    // The live strip is read-only: holes show, nothing is pickable until the code is submitted.
    expect(screen.getByLabelText("Control: undetermined")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Control: choose a value" })).not.toBeInTheDocument();
    expect(Object.keys(useSessionStore.getState().sessions)).toHaveLength(0);
  });

  it("an unloaded family only leaves a note; the loaded family is evidence on its own", async () => {
    const user = userEvent.setup();
    renderAt("/");
    await user.click(screen.getByRole("button", { name: /Parker D3W/ }));
    expect(screen.getByText(/is loaded on this bench — other families sync from the library/)).toBeInTheDocument();
    expect(Object.keys(useSessionStore.getState().sessions)).toHaveLength(0);
    expect(pane("Entry")).not.toBeNull();

    await user.click(screen.getByRole("button", { name: /Fixture FX \/10/ }));
    expect(await screen.findByText("Family: Fixture FX /10 (synthetic test family)")).toBeInTheDocument();
    expect(pane("Resolving")).not.toBeNull();
    expect(screen.getByText("Which way does the shaft turn viewed from the shaft end?")).toBeInTheDocument();
    expect(onlySession().evidence).toMatchObject([{ kind: "familyGuess", source: "manual", raw: "fixture-tiny" }]);
  });

  it("with no proxy configured there is no camera card at all — the bench is a keyboard", () => {
    renderAt("/");
    expect(screen.queryByRole("button", { name: "Photograph the nameplate" })).not.toBeInTheDocument();
    expect(screen.getByLabelText(CODE_FIELD)).toBeInTheDocument();
  });

  describe("with a nameplate proxy configured", () => {
    beforeEach(() => {
      vi.stubEnv("VITE_OCR_URL", "/__ocr");
      stubBrowserBits();
    });
    afterEach(() => {
      vi.unstubAllEnvs();
      vi.unstubAllGlobals();
    });

    it("a confirmed nameplate read becomes OCR evidence with its confidence and starts resolving", async () => {
      const user = userEvent.setup();
      const fetchMock = stubProxy({ text: "FX 45 ?/10-N", confidence: 0.82, complete: true, otherLines: ["S/N 4471-2"] });
      renderAt("/");

      fireEvent.change(screen.getByLabelText("Nameplate photograph"), { target: { files: [jpeg()] } });

      const read = await screen.findByRole("textbox", { name: /confirm or correct/ });
      expect(read).toHaveValue("FX 45 ?/10-N");
      expect(screen.getByText(/OCR confidence 0\.82/)).toBeInTheDocument();
      // The other lines on the plate are shown, and stay out of the code.
      expect(screen.getByText("S/N 4471-2")).toBeInTheDocument();
      expect(fetchMock).toHaveBeenCalledWith("/__ocr", expect.objectContaining({ method: "POST" }));
      expect(JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body))).toMatchObject({ image: { mediaType: "image/jpeg", data: expect.any(String) } });

      await user.click(screen.getByRole("button", { name: "Use this code" }));
      expect(await screen.findByText('Code "FX 45 ?/10-N" (nameplate photo)')).toBeInTheDocument();
      expect(screen.getByText("82%")).toBeInTheDocument();
      expect(pane("Resolving")).not.toBeNull();
      expect(onlySession().evidence).toMatchObject([{ kind: "codeText", source: "ocr", confidence: 0.82, raw: "FX 45 ?/10-N", complete: true }]);
    });

    it("a corrected read is the technician's own reading, at their certainty", async () => {
      const user = userEvent.setup();
      stubProxy({ text: "FX 45 ?/10-N", confidence: 0.4, complete: true, otherLines: [] });
      renderAt("/");
      fireEvent.change(screen.getByLabelText("Nameplate photograph"), { target: { files: [jpeg()] } });

      const read = await screen.findByRole("textbox", { name: /confirm or correct/ });
      await user.clear(read);
      await user.type(read, "FX 45 C1/10-N");
      await user.click(screen.getByRole("button", { name: "Use this code" }));

      expect(onlySession().evidence).toMatchObject([{ kind: "codeText", source: "ocr", confidence: 1, raw: "FX 45 C1/10-N" }]);
    });

    it("a photograph that clipped the code carries that into the evidence, not a claim of absence", async () => {
      const user = userEvent.setup();
      // The model could not see the end of the code — the plate ran off the frame.
      stubProxy({ text: "FX 45 C1/10-N", confidence: 0.7, complete: false, otherLines: [] });
      renderAt("/");
      fireEvent.change(screen.getByLabelText("Nameplate photograph"), { target: { files: [jpeg()] } });

      await screen.findByRole("textbox", { name: /confirm or correct/ });
      expect(screen.getByRole("checkbox")).not.toBeChecked();
      await user.click(screen.getByRole("button", { name: "Use this code" }));

      expect(onlySession().evidence).toMatchObject([{ kind: "codeText", source: "ocr", raw: "FX 45 C1/10-N", complete: false }]);
    });

    it("the technician can overrule the read and say the code does end there", async () => {
      const user = userEvent.setup();
      stubProxy({ text: "FX 45 C1/10-N", confidence: 0.7, complete: false, otherLines: [] });
      renderAt("/");
      fireEvent.change(screen.getByLabelText("Nameplate photograph"), { target: { files: [jpeg()] } });

      await screen.findByRole("textbox", { name: /confirm or correct/ });
      await user.click(screen.getByRole("checkbox"));
      await user.click(screen.getByRole("button", { name: "Use this code" }));

      expect(onlySession().evidence).toMatchObject([{ kind: "codeText", source: "ocr", raw: "FX 45 C1/10-N", complete: true }]);
    });

    it("an unreachable proxy leaves the bench working and says to type the code", async () => {
      stubProxy(new Error("network down"));
      renderAt("/");
      fireEvent.change(screen.getByLabelText("Nameplate photograph"), { target: { files: [jpeg()] } });

      expect(await screen.findByText(/The nameplate reader is unreachable\. Type the code instead/)).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Photograph the nameplate" })).toBeEnabled();
      expect(Object.keys(useSessionStore.getState().sessions)).toHaveLength(0);
      expect(screen.getByLabelText(CODE_FIELD)).toBeInTheDocument();
    });
  });
});
