import * as React from "react";
import type { DiagramModel, DiagramPrimitive } from "../lib/diagram-model";
import { Button } from "./Button";
import { cn } from "../lib/utils";

type ThreeModule = typeof import("three");
type OrbitControlsCtor = typeof import("three/addons/controls/OrbitControls.js").OrbitControls;
interface ThreeLibs {
  THREE: ThreeModule;
  OrbitControls: OrbitControlsCtor;
}

let libsPromise: Promise<ThreeLibs> | null = null;
/** three.js loads on first mount, so the library bundle and every 2D screen stay free of it. */
function loadThree(): Promise<ThreeLibs> {
  libsPromise ??= Promise.all([import("three"), import("three/addons/controls/OrbitControls.js")]).then(([THREE, { OrbitControls }]) => ({
    THREE,
    OrbitControls,
  }));
  return libsPromise;
}

export interface DiagramThreeViewProps {
  diagram: DiagramModel;
  /** Draw parts at their exploded positions (`ex`) instead of assembled (`x`); the view eases between the two. Default false. */
  exploded?: boolean;
  /** Reports the Explode / Collapse control so the app can keep `exploded` in sync. */
  onExplodedChange?: (exploded: boolean) => void;
  /** Item numbers drawn in the accent material: the part in question, or the selected callout. */
  highlightItems?: string[];
  /** Floating label pinned above the first highlighted part, e.g. `12 · valve plate — selected`. */
  label?: string;
  /** Anchor name, with or without the `anchor-` prefix; the camera eases to that part and zooms in. */
  anchor?: string | null;
  /** Slow turntable until the user drags. Default false. */
  autoRotate?: boolean;
  /** Show the Explode / Collapse control. Default true. */
  showControls?: boolean;
  /** CSS height of the viewport. Default 496. */
  height?: number | string;
  /** Shown when WebGL is unavailable; the 2D `Diagram` is the fallback the app should offer. */
  fallbackText?: string;
  className?: string;
}

interface ViewState {
  exploded: boolean;
  highlight: string[];
  anchor: string | null;
  autoRotate: boolean;
}

interface SceneHandle {
  apply(state: ViewState): void;
  dispose(): void;
}

/** Reads an HSL-channel token (`220 15% 12%`) off the element and returns a CSS color three.js can parse. */
function token(el: Element, name: string, fallback: string): string {
  const v = getComputedStyle(el)
    .getPropertyValue(name)
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .trim();
  return v ? `hsl(${v.split(/\s+/).join(",")})` : fallback;
}

// Ordered (Bayer) dither at three levels: the halftone of a printed parts sheet, in 3D.
const DITHER_FRAG = `
precision mediump float;
uniform sampler2D tDiffuse;
varying vec2 vUv;
float Bayer2(vec2 a){ a = floor(a); return fract(a.x/2. + a.y*a.y*.75); }
void main(){
  vec4 c = texture2D(tDiffuse, vUv);
  vec2 fc = gl_FragCoord.xy;
  float d = Bayer2(.5*(.5*fc))*.0625 + Bayer2(.5*fc)*.25 + Bayer2(fc);
  d = d / 1.3125;
  float L = 3.0;
  gl_FragColor = vec4(floor(c.rgb * L + d) / L, c.a);
}`;
const PASS_VERT = "varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }";

function buildScene({ THREE, OrbitControls }: ThreeLibs, host: HTMLElement, labelEl: HTMLElement, diagram: DiagramModel): SceneHandle {
  const fg = token(host, "--foreground", "hsl(220,15%,12%)");
  const bodyColor = token(host, "--muted", "hsl(220,14%,95%)");
  const accent = token(host, "--primary", "hsl(220,60%,24%)");
  const safety = token(host, "--safety", "hsl(0,72%,45%)");

  // Throws when the browser has no WebGL; the component shows its fallback.
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  renderer.domElement.style.cssText = "display:block;width:100%;height:100%;touch-action:none";
  host.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 100);
  cam.position.set(4.2, 3, 5.2);
  cam.lookAt(0, 0, 0);
  scene.add(new THREE.AmbientLight(0xffffff, 1.15));
  const key = new THREE.DirectionalLight(0xffffff, 1.5);
  key.position.set(3, 5, 4);
  scene.add(key);

  const matBody = new THREE.MeshStandardMaterial({ color: new THREE.Color(bodyColor), roughness: 0.85, metalness: 0.05 });
  const matAccent = new THREE.MeshStandardMaterial({ color: new THREE.Color(accent), roughness: 0.55, metalness: 0.1 });
  const matSafety = new THREE.MeshBasicMaterial({ color: new THREE.Color(safety) });
  const edgeMat = new THREE.LineBasicMaterial({ color: new THREE.Color(fg), transparent: true, opacity: 0.4 });

  // Post pass: scene -> render target -> full-screen dither quad.
  const rt = new THREE.WebGLRenderTarget(2, 2, { samples: 4 });
  const postScene = new THREE.Scene();
  const postCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const postMat = new THREE.ShaderMaterial({
    uniforms: { tDiffuse: { value: rt.texture } },
    vertexShader: PASS_VERT,
    fragmentShader: DITHER_FRAG,
    depthTest: false,
    transparent: true,
  });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), postMat);
  postScene.add(quad);

  const disposables: { dispose(): void }[] = [matBody, matAccent, matSafety, edgeMat, rt, postMat, quad.geometry];
  const group = new THREE.Group();
  group.name = diagram.familyId;
  scene.add(group);

  const cylinderX = (r: number, len: number) => {
    const g = new THREE.CylinderGeometry(r, r, len, 48);
    g.rotateZ(Math.PI / 2);
    return g;
  };
  const geometryOf = (pr: DiagramPrimitive) => {
    switch (pr.shape) {
      case "ring": {
        const g = new THREE.TorusGeometry(pr.r, pr.tube, 18, 48);
        g.rotateY(Math.PI / 2);
        return g;
      }
      case "box":
        return new THREE.BoxGeometry(pr.w, pr.h, pr.d);
      default:
        return cylinderX(pr.r, pr.len);
    }
  };

  type Mesh = InstanceType<ThreeModule["Mesh"]>;
  const meshes = new Map<string, Mesh>();
  for (const p of diagram.parts) {
    const geom = geometryOf(p.primitive);
    disposables.push(geom);
    const m = new THREE.Mesh(geom, p.safety ? matSafety : matBody);
    m.name = p.id;
    const outlined = p.primitive.shape === "box" || p.primitive.shape === "plate" || (p.primitive.shape === "cylinder" && !p.attachedTo);
    if (outlined) {
      const edges = new THREE.EdgesGeometry(geom, 30);
      disposables.push(edges);
      m.add(new THREE.LineSegments(edges, edgeMat));
    }
    meshes.set(p.id, m);
  }
  const roots: { m: Mesh; x: number; ex: number }[] = [];
  const byItem = new Map<string, Mesh[]>();
  const byAnchor = new Map<string, Mesh>();
  for (const p of diagram.parts) {
    const m = meshes.get(p.id)!;
    const parent = p.attachedTo ? meshes.get(p.attachedTo) : undefined;
    if (parent) {
      parent.add(m);
      m.position.set(p.offset?.[0] ?? 0, p.offset?.[1] ?? 0, p.offset?.[2] ?? 0);
    } else {
      group.add(m);
      roots.push({ m, x: p.x, ex: p.ex });
    }
    if (p.itemNo) byItem.set(p.itemNo, [...(byItem.get(p.itemNo) ?? []), m]);
    if (p.anchor) byAnchor.set(p.anchor, parent ?? m);
  }

  const controls = new OrbitControls(cam, renderer.domElement);
  controls.enablePan = false;
  controls.enableZoom = false;
  let auto = false;
  const stopAuto = () => {
    auto = false;
  };
  controls.addEventListener("start", stopAuto);

  const frame = () => {
    const w = host.clientWidth || 640;
    const h = host.clientHeight || 480;
    renderer.setSize(w, h, false);
    const ratio = renderer.getPixelRatio();
    rt.setSize(Math.round(w * ratio), Math.round(h * ratio));
    const aspect = w / h;
    const s = 2.3;
    cam.left = -s * aspect;
    cam.right = s * aspect;
    cam.top = s;
    cam.bottom = -s;
    cam.updateProjectionMatrix();
  };
  const resize = new ResizeObserver(frame);
  resize.observe(host);
  frame();

  let target = 0;
  let f: number | null = null;
  let labelTarget: Mesh | null = null;
  let anchorTarget: Mesh | null = null;
  const apply = (state: ViewState) => {
    target = state.exploded ? 1 : 0;
    f ??= target; // the first frame lands on the requested state; later changes ease
    auto = state.autoRotate;
    labelTarget = null;
    for (const m of meshes.values()) if (m.material !== matSafety) m.material = matBody;
    for (const item of state.highlight) {
      for (const m of byItem.get(item) ?? []) {
        if (m.material !== matSafety) m.material = matAccent;
        labelTarget ??= m;
      }
    }
    const name = (state.anchor ?? "").replace(/^anchor-/, "");
    anchorTarget = name ? (byAnchor.get(name) ?? null) : null;
  };

  const v3 = new THREE.Vector3();
  const tv = new THREE.Vector3();
  let zoom = 1;
  let raf = 0;
  let alive = true;
  const loop = () => {
    if (!alive) return;
    const cur = f ?? target;
    f = cur + (target - cur) * 0.07;
    for (const r of roots) r.m.position.x = r.x + (r.ex - r.x) * f;
    if (anchorTarget) anchorTarget.getWorldPosition(tv);
    else tv.set(0, 0, 0);
    controls.target.lerp(tv, 0.06);
    zoom += ((anchorTarget ? 1.7 : 1) - zoom) * 0.06;
    cam.zoom = zoom;
    cam.updateProjectionMatrix();
    if (auto) group.rotation.y += 0.0016;
    controls.update();
    renderer.setRenderTarget(rt);
    renderer.render(scene, cam);
    renderer.setRenderTarget(null);
    renderer.render(postScene, postCam);
    if (labelTarget && labelEl.style.display !== "none") {
      labelTarget.getWorldPosition(v3);
      v3.y += 0.52;
      v3.project(cam);
      labelEl.style.left = `${(v3.x * 0.5 + 0.5) * host.clientWidth}px`;
      labelEl.style.top = `${(-v3.y * 0.5 + 0.5) * host.clientHeight}px`;
    }
    raf = requestAnimationFrame(loop);
  };
  raf = requestAnimationFrame(loop);

  return {
    apply,
    dispose() {
      alive = false;
      cancelAnimationFrame(raf);
      resize.disconnect();
      controls.removeEventListener("start", stopAuto);
      controls.dispose();
      for (const d of disposables) d.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    },
  };
}

/**
 * The exploded view in three.js (Diagram Treatments 1c): an orthographic camera at the same
 * isometric angle as the SVG, one-finger drag to rotate, one 56px control to explode along the
 * shaft axis. The highlighted part wears the accent material, the rotation arc the safety token,
 * and an ordered-dither pass keeps it looking like the printed sheet. Callout taps and failed-part
 * marking stay in the 2D `Diagram`; this view is instructional.
 */
export function DiagramThreeView({
  diagram,
  exploded = false,
  onExplodedChange,
  highlightItems = [],
  label,
  anchor = null,
  autoRotate = false,
  showControls = true,
  height = 496,
  fallbackText = "3D view unavailable — this browser has no WebGL. Use the 2D diagram.",
  className,
}: DiagramThreeViewProps) {
  const canvasHost = React.useRef<HTMLDivElement>(null);
  const labelRef = React.useRef<HTMLDivElement>(null);
  const handle = React.useRef<SceneHandle | null>(null);
  const [libs, setLibs] = React.useState<ThreeLibs | null>(null);
  const [status, setStatus] = React.useState<"loading" | "ready" | "unavailable">("loading");
  const [isExploded, setIsExploded] = React.useState(exploded);

  React.useEffect(() => {
    setIsExploded(exploded);
  }, [exploded]);

  React.useEffect(() => {
    let alive = true;
    loadThree().then(
      (l) => alive && setLibs(l),
      () => alive && setStatus("unavailable"),
    );
    return () => {
      alive = false;
    };
  }, []);

  React.useEffect(() => {
    const host = canvasHost.current;
    const labelEl = labelRef.current;
    if (!libs || !host || !labelEl) return;
    let scene: SceneHandle;
    try {
      scene = buildScene(libs, host, labelEl, diagram);
    } catch {
      setStatus("unavailable");
      return;
    }
    handle.current = scene;
    setStatus("ready");
    return () => {
      scene.dispose();
      handle.current = null;
    };
  }, [libs, diagram]);

  const highlightKey = highlightItems.join(" ");
  React.useEffect(() => {
    handle.current?.apply({ exploded: isExploded, highlight: highlightKey ? highlightKey.split(" ") : [], anchor, autoRotate });
  }, [status, isExploded, highlightKey, anchor, autoRotate]);

  const labelVisible = status === "ready" && !!label && highlightItems.some((item) => diagram.parts.some((p) => p.itemNo === item));
  const toggle = () => {
    const next = !isExploded;
    setIsExploded(next);
    onExplodedChange?.(next);
  };

  return (
    <div
      role="group"
      aria-label={`${diagram.familyId} exploded view — 3D`}
      className={cn("relative overflow-hidden rounded-lg border bg-card", className)}
      style={{ height, touchAction: "none" }}
    >
      {status === "unavailable" ? (
        <div className="flex h-full items-center justify-center p-4 text-center text-sm text-muted-foreground">{fallbackText}</div>
      ) : (
        <div ref={canvasHost} className="absolute inset-0" />
      )}
      <div ref={labelRef} className="rs-three-label" style={{ display: labelVisible ? "block" : "none" }}>
        {label}
      </div>
      {status === "ready" && showControls && (
        <Button variant="outline" size="lg" className="absolute bottom-3 left-3 min-h-14 min-w-[140px] font-mono text-[15px] font-semibold" onClick={toggle}>
          {isExploded ? "Collapse" : "Explode"}
        </Button>
      )}
      {status === "ready" && <div className="pointer-events-none absolute bottom-4 right-3.5 font-mono text-[11px] text-muted-foreground">drag to rotate</div>}
    </div>
  );
}
