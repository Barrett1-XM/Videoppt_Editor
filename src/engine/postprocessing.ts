import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';

/** 最后一道：暗角 + 整体淡入淡出（淡向背景色：深色风格是黑，浅色风格是底色） */
const FinishShader = {
  uniforms: { tDiffuse: { value: null }, fade: { value: 1 }, vignette: { value: 0.45 }, fadeColor: { value: new THREE.Vector3(0, 0, 0) } },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform float fade; uniform float vignette; uniform vec3 fadeColor; varying vec2 vUv;
    void main(){
      vec4 c = texture2D(tDiffuse, vUv);
      vec2 d = vUv - 0.5;
      float vig = smoothstep(0.85, 0.25, length(d * vec2(1.0, 0.75)));
      gl_FragColor = vec4(mix(fadeColor, c.rgb * mix(1.0 - vignette, 1.0, vig), fade), 1.0);
    }`,
};

/** 后期管线：场景渲染 → 辉光 → 色彩输出 → 暗角/淡入淡出 */
export function createPipeline(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera, w: number, h: number) {
  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(w, h), 0.55, 0.6, 0.72);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());
  const finish = new ShaderPass(FinishShader);
  composer.addPass(finish);
  return {
    composer,
    setFade(f: number) { finish.uniforms.fade.value = f; },
    /** 画面风格的后期参数。fadeColor 是 sRGB 的 [r, g, b]（这一道在色彩输出之后） */
    setLook(o: { bloom: number; vignette: number; fadeColor: [number, number, number] }) {
      bloom.strength = o.bloom;
      bloom.enabled = o.bloom > 0;
      finish.uniforms.vignette.value = o.vignette;
      finish.uniforms.fadeColor.value.set(...o.fadeColor);
    },
    /** 直接画到屏幕 */
    renderToScreen() {
      composer.renderToScreen = true;
      composer.render();
    },
    /** 画到离屏贴图并返回它（转场时两页各画一张，再由合成器混合） */
    renderToTexture(): THREE.Texture {
      composer.renderToScreen = false;
      composer.render();
      return composer.readBuffer.texture;
    },
  };
}
