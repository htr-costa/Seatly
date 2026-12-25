import {
  BloomEffect,
  Effect,
  EffectAttribute,
  EffectComposer,
  EffectPass,
  RenderPass,
  ToneMappingEffect,
  ToneMappingMode,
} from "postprocessing";
import {
  HalfFloatType,
  Matrix4,
  Uniform,
  WebGLRenderTarget,
  type PerspectiveCamera,
  type Scene,
  type WebGLRenderer,
} from "three";
import type { QualitySettings } from "../quality";

/** Only lamps, signs and lit edges are brighter than this; seats and grass stay crisp. */
const BLOOM_THRESHOLD = 1.05;
const BLOOM_SMOOTHING = 0.35;

/** Seconds of motion each frame of a flight smears: a wide shutter. */
const SHUTTER = 0.014;

/**
 * Blurs along the path each pixel travelled since the last frame. The path comes from the camera
 * motion at the distance of the subject, so no depth texture has to be kept and copied.
 */
class CameraBlurEffect extends Effect {
  constructor() {
    super(
      "CameraBlur",
      /* glsl */ `
uniform mat4 uReproject;
uniform float uAmount;
uniform float uDepth;
void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
  vec4 before = uReproject * vec4(uv * 2.0 - 1.0, uDepth, 1.0);
  vec2 path = (uv - (before.xy / before.w * 0.5 + 0.5)) * uAmount;
  float l = length(path);
  path *= min(l, 0.045) / max(l, 1e-6);
  // A different offset per pixel turns the copies of a few samples into fine grain.
  float grain = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  vec4 sum = vec4(0.0);
  for (int i = 0; i < 10; i++) {
    float along = (float(i) + grain) / 10.0 - 0.5;
    sum += texture2D(inputBuffer, clamp(uv - path * along, 0.001, 0.999));
  }
  outputColor = sum / 10.0;
}`,
      {
        attributes: EffectAttribute.CONVOLUTION,
        uniforms: new Map<string, Uniform<unknown>>([
          ["uReproject", new Uniform(new Matrix4())],
          ["uAmount", new Uniform(0)],
          ["uDepth", new Uniform(1)],
        ]),
      },
    );
  }
  set amount(value: number) {
    this.uniforms.get("uAmount")!.value = value;
  }
  /** Depth of the subject in clip space, -1 to 1. */
  set depth(value: number) {
    this.uniforms.get("uDepth")!.value = value;
  }
  get reproject(): Matrix4 {
    return this.uniforms.get("uReproject")!.value as Matrix4;
  }
}

/**
 * Draws a frame: one direct pass, or a composer with bloom and, during flights, camera blur.
 * Both end with the same ACES curve, so presets differ in glow and detail, never in grading.
 */
export class Pipeline {
  private composer: EffectComposer | null = null;
  private blur: CameraBlurEffect | null = null;
  private blurPass: EffectPass | null = null;
  private readonly viewProjection = new Matrix4();
  private readonly previous = new Matrix4();
  private hasPrevious = false;
  private size: [number, number] = [1, 1];
  /** Stands for the composer while compiling: any target makes the shaders write linear colors. */
  private readonly offscreen = new WebGLRenderTarget(1, 1);

  constructor(
    private readonly gl: WebGLRenderer,
    private readonly scene: Scene,
    private readonly camera: PerspectiveCamera,
  ) {}

  /** Whether the next frame with these settings would use the shaders of the last one. */
  drawsLike(settings: QualitySettings): boolean {
    return settings.effects === (this.composer !== null);
  }

  /**
   * Compiles all shaders the scene needs with these settings, side by side and without blocking
   * the page. A frame drawn before that waits for them one after the other.
   */
  compile(settings: QualitySettings): Promise<unknown> {
    this.gl.setRenderTarget(settings.effects ? this.offscreen : null);
    const compiled = this.gl.compileAsync(this.scene, this.camera);
    this.gl.setRenderTarget(null);
    return compiled;
  }

  configure(settings: QualitySettings): void {
    this.composer?.dispose();
    this.composer = null;
    this.blur = null;
    this.blurPass = null;
    this.gl.autoClear = true;
    if (!settings.effects) return;
    const composer = new EffectComposer(this.gl, {
      frameBufferType: HalfFloatType,
      multisampling: Math.min(settings.samples, this.gl.capabilities.maxSamples),
    });
    // Only the first buffer receives geometry: the other one needs neither samples nor depth.
    composer.outputBuffer.samples = 0;
    composer.outputBuffer.depthBuffer = false;
    composer.addPass(new RenderPass(this.scene, this.camera));
    this.blur = new CameraBlurEffect();
    this.blurPass = new EffectPass(this.camera, this.blur);
    this.blurPass.enabled = false;
    composer.addPass(this.blurPass);
    const last = new EffectPass(
      this.camera,
      new BloomEffect({
        mipmapBlur: true,
        intensity: settings.bloomIntensity,
        luminanceThreshold: BLOOM_THRESHOLD,
        luminanceSmoothing: BLOOM_SMOOTHING,
        levels: settings.bloomLevels,
        radius: 0.78,
      }),
      new ToneMappingEffect({ mode: ToneMappingMode.ACES_FILMIC }),
    );
    last.dithering = true;
    composer.addPass(last);
    this.composer = composer;
    this.setSize(...this.size);
  }

  /** CSS pixels; the renderer's own pixel ratio applies. Call after the ratio changes, too. */
  setSize(width: number, height: number): void {
    this.size = [width, height];
    this.composer?.setSize(width, height, false);
  }

  /**
   * `blur` is 0 to 1 and follows what is `focus` meters away; `dt` keeps the trail length
   * independent of the frame rate.
   */
  render(dt: number, blur: number, focus: number): void {
    const { camera } = this;
    if (!this.composer) {
      this.gl.setRenderTarget(null);
      this.gl.render(this.scene, camera);
      return;
    }
    camera.updateMatrixWorld();
    this.viewProjection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    if (this.blur && this.blurPass) {
      this.blurPass.enabled = blur > 0.02 && this.hasPrevious;
      this.blur.reproject.copy(this.viewProjection).invert().premultiply(this.previous);
      const p = camera.projectionMatrix.elements;
      this.blur.depth = (p[14]! - p[10]! * focus) / focus;
      this.blur.amount = (blur * SHUTTER) / Math.max(dt, 1e-5);
    }
    this.composer.render(dt);
    this.previous.copy(this.viewProjection);
    this.hasPrevious = true;
  }

  dispose(): void {
    this.composer?.dispose();
    this.composer = null;
    this.offscreen.dispose();
  }
}
