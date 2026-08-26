import { describe, expect, it } from "vitest";
import { codeEvidence, evaluate, holes, isDetermined, loadFamily, parse, print, resolve } from "@resolver/core";
import type { Evidence } from "@resolver/schemas";

/**
 * Vickers by Danfoss VQ, design 20 — the third real paradigm (plan Sprint 5.2b): `cartridgeKit`
 * on real data, from Service and Parts Manual I-3165-S. `fixture-vx-1` states the paradigm rule in
 * isolation; this file states it against a manual, where the same rule has to survive an optional
 * box that means "right hand", a kit number that takes a rotation suffix, and seal kits chosen by
 * an attr rather than a token.
 *
 * The manual prints no complete model code — only patterns with `*` wildcards — so `examples` is
 * empty and the codes below are legal compositions over its boxes, not goldens.
 */
const vq = loadFamily("data/families/vickers-vq-20");
const frag = (id: string, pid: string, value: string): Evidence => ({ id, kind: "codeFragment", source: "manual", confidence: 1, implies: { eq: [pid, value] } });
const kitsOf = (log: Evidence[]) => resolve(vq, log).selection.kits.map((k) => k.partNo);

describe("vickers-vq-20: the code shape", () => {
  it("round-trips, including the F3 prefix that carries its own hyphen", () => {
    for (const code of ["25VQ21A-11C-20", "F3-26VQ17BS-1A-20L", "31VQ28D-86D-20L", "30VQ24AF-3B-20", "25VQ12A-11A-20"]) {
      const r = parse(vq.grammar, code);
      expect(r.diagnostics, code).toEqual([]);
      expect(print(vq.grammar, r.ast), code).toEqual({ code });
    }
  });

  it("absence is a value in both optional boxes: no F3 means no prefix, no L means right hand", () => {
    const packet = resolve(vq, [codeEvidence("e1", "25VQ21A-11C-20")]);
    expect(packet.candidateCount).toBe(1); // nothing is left open by a code with two omitted boxes
    expect(isDetermined(packet.ast.rot)).toBe(true);
    expect(packet.ast.rot).toMatchObject({ token: { value: "", attrs: { rotation: "right" } } });
    expect(packet.ast.viton).toMatchObject({ token: { value: "" } });
  });
});

describe("vickers-vq-20: cartridgeKit on a real manual", () => {
  it("names one cartridge kit and one shaft seal kit for a complete code", () => {
    expect(kitsOf([codeEvidence("e1", "25VQ21A-11C-20")])).toEqual(["416442", "920021"]);
  });

  it("adds the L suffix for left-hand rotation — the kit is assembled for a hand (p. 4)", () => {
    // Same pump, opposite rotation: the cartridge kit number gains "-L" and nothing else changes.
    expect(kitsOf([codeEvidence("e1", "25VQ21A-11C-20")])[0]).toBe("416442");
    expect(kitsOf([codeEvidence("e1", "25VQ21A-11C-20L")])[0]).toBe("416442-L");
  });

  it("picks the Viton kit and the double seal kit from the code's own boxes", () => {
    // F3 → the F3 cartridge kit; S mounting → double shaft seals → the double kit, F3 equivalent.
    expect(kitsOf([codeEvidence("e1", "F3-26VQ17BS-1A-20L")])).toEqual(["421572-L", "920024"]);
    // Flange with a single seal is the omitted mounting box, and takes the single kit.
    expect(kitsOf([codeEvidence("e1", "26VQ17B-1A-20")])).toEqual(["416441", "920021"]);
  });

  it("requires exactly what the kit predicates read, and leaves the piece-part boxes open", () => {
    const packet = resolve(vq, [frag("e1", "series", "25"), frag("e2", "capacity", "21")]);
    expect(packet.status).toBe("partial");
    // rot, viton and mounting are what the cartridge and seal kits hang on.
    expect([...packet.requiredOpen].sort()).toEqual(["mounting", "rot", "viton"]);
    // ports, shaft and port position are piece-part only: still holes, and not required.
    expect(holes(packet.ast)).toEqual(expect.arrayContaining(["ports", "shaft", "portPosition"]));
    for (const pid of ["ports", "shaft", "portPosition"]) expect(packet.requiredOpen).not.toContain(pid);
  });

  it("never issues a packet while the rotation is a hole, and asks about it first", () => {
    const packet = resolve(vq, [frag("e1", "series", "25"), frag("e2", "capacity", "21"), frag("e3", "viton", ""), frag("e4", "mounting", "")]);
    expect(packet.status).toBe("partial");
    expect(packet.requiredOpen).toEqual(["rot"]);
    expect(packet.next?.id).toBe("vq-rotation");
    // The seal kit hangs on the mounting and the seal material, so it is already known; the
    // cartridge kit is the one waiting on the hand, and it is what holds the packet open.
    expect(packet.selection.kits.map((k) => k.partNo)).toEqual(["920021"]);
    expect(packet.selection.undetermined.kits.map((k) => k.partNo)).toEqual(["416442", "416442-L"]);
  });

  it("emits no BOM line or kit whose predicate is unknown", () => {
    for (const log of [[], [frag("e1", "series", "25")], [codeEvidence("e1", "25VQ21A-11C-20")]]) {
      const packet = resolve(vq, log);
      for (const l of packet.selection.bom) expect(evaluate(l.appliesWhen, packet.ast)).toBe(true);
      for (const k of packet.selection.kits) expect(evaluate(k.appliesWhen, packet.ast)).toBe(true);
    }
  });

  it("carries no placeholder: every part number in this family is printed on the manufacturer's page", () => {
    expect(vq.bom.filter((l) => l.provenance.status === "placeholder")).toEqual([]);
    expect(vq.kits.filter((k) => k.provenance.status === "placeholder")).toEqual([]);
  });

  it("the vane kit is one kit of ten vanes, not ten kits", () => {
    // The manual's "(n REQ'D)" is a quantity; "(10 VANES & 10 INSERTS)" describes what one kit holds.
    for (const l of vq.bom.filter((x) => /^VANE KIT/i.test(x.desc))) expect(l.qty).toBe(1);
  });
});
