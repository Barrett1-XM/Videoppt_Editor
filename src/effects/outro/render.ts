import * as THREE from 'three';
import type { EffectRenderer } from '../../engine/types';
import { seg, lerp, easeOutCubic, easeInOutCubic, disposeTree, canvasTexture, seeded } from '../../engine/kit';

/**
 * Logo 收尾：四散的光点汇聚到中心，闪光后出现。版式：
 * - center 居中 Logo：Logo（或品牌名）是主角，标语在下方淡入
 * - slogan 大标语：一句大字标语是主角，Logo 小小地落在下方
 */
export const render: EffectRenderer = {
  type: 'outro',
  create(ctx, props) {
    const root = new THREE.Group();
    const { style, variant } = ctx;
    const big = variant === 'slogan';

    // 汇聚粒子：起点散布在球壳上，终点是一个小光环
    const N = 900;
    const rnd = seeded(99);
    const from = new Float32Array(N * 3), to = new Float32Array(N * 3), delay = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      const th = rnd() * Math.PI * 2, ph = Math.acos(2 * rnd() - 1), r = 7 + rnd() * 6;
      from[i * 3] = r * Math.sin(ph) * Math.cos(th);
      from[i * 3 + 1] = r * Math.sin(ph) * Math.sin(th) * 0.6;
      from[i * 3 + 2] = r * Math.cos(ph) - 2;
      const a = rnd() * Math.PI * 2, rr = 1.9 + (rnd() - 0.5) * 0.5;
      to[i * 3] = Math.cos(a) * rr * 1.5;
      to[i * 3 + 1] = Math.sin(a) * rr * 0.55 + 0.2;
      to[i * 3 + 2] = (rnd() - 0.5) * 0.6;
      delay[i] = rnd();
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(from, 3));
    geo.setAttribute('target', new THREE.BufferAttribute(to, 3));
    geo.setAttribute('delay', new THREE.BufferAttribute(delay, 1));
    const pMat = new THREE.ShaderMaterial({
      uniforms: { time: { value: 0 }, color: { value: style.additive ? ctx.accent.clone().lerp(new THREE.Color(1, 1, 1), 0.35) : ctx.accent.clone() }, opacity: { value: 1 } },
      vertexShader: /* glsl */ `
        uniform float time; attribute vec3 target; attribute float delay; varying float vA;
        void main() {
          float k = clamp((time - 0.1 - delay * 0.6) / 1.4, 0.0, 1.0);
          k = 1.0 - pow(1.0 - k, 3.0);
          vec3 p = mix(position, target, k);
          float ang = time * 0.15 * k;
          p.xz = mat2(cos(ang), -sin(ang), sin(ang), cos(ang)) * p.xz;
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = 0.05 * 900.0 / -mv.z;
          vA = 0.3 + 0.7 * fract(delay * 13.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 color; uniform float opacity; varying float vA;
        void main() {
          float a = smoothstep(0.5, 0.0, length(gl_PointCoord - 0.5)) * vA * opacity;
          #ifdef ADDITIVE
          gl_FragColor = vec4(color * a, 1.0);
          #else
          gl_FragColor = vec4(color, a);
          #endif
        }`,
      defines: style.additive ? { ADDITIVE: '' } : {},
      blending: style.blending, transparent: true, depthWrite: false,
    });
    root.add(new THREE.Points(geo, pMat));

    const flash = style.glow(style.additive ? new THREE.Color(1, 1, 1) : ctx.accent, 6);
    flash.mesh.position.z = 0.5;
    root.add(flash.mesh);
    const halo = style.glow(ctx.accent, 9);
    halo.mesh.position.z = -1;
    root.add(halo.mesh);

    // Logo：有图用图，没图用品牌名
    let logo: THREE.Object3D;
    let setLogoOpacity: (a: number) => void;
    const img = ctx.images.logo;
    if (img) {
      const c = document.createElement('canvas');
      c.width = img.naturalWidth; c.height = img.naturalHeight;
      c.getContext('2d')!.drawImage(img, 0, 0);
      const aspect = c.width / c.height;
      const maxW = big ? 1.8 : 3.2, maxH = big ? 0.75 : 1.8;
      let w = maxW, h = w / aspect;
      if (h > maxH) { h = maxH; w = h * aspect; }
      const mat = new THREE.MeshBasicMaterial({ map: canvasTexture(c), transparent: true, depthWrite: false });
      logo = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
      setLogoOpacity = (a) => { mat.opacity = a; };
    } else {
      const brand = style.heading(String(props.brand || ' '), big ? 0.42 : 1.2, { spacing: 0.3 });
      brand.group.scale.setScalar(Math.min(1, (big ? 4 : 8) / brand.width));
      logo = brand.group;
      setLogoOpacity = (a) => brand.setOpacity(a);
    }
    const baseScale = logo.scale.x;
    const logoEl = ctx.element('logo', { y: big ? -1.7 : 0.25 });
    logoEl.add(logo);
    root.add(logoEl);

    // 标语：居中 Logo 版式是一行小字；大标语版式是最多两行的大标题
    const slogan = big
      ? style.headingBlock(String(props.slogan), 0.95, 9.6, { maxLines: 2, align: 'center' })
      : style.textBlock(String(props.slogan), 0.32, 9, { role: 'muted', spacing: 0.35, maxLines: 1 });
    const sloganEl = ctx.element('slogan', { y: big ? 0.45 : -1.35 });
    sloganEl.add(slogan.group);
    root.add(sloganEl);
    // 两个元素各自什么时候出现：大标语版式先出标语，再出 Logo
    const logoAt = big ? 2.8 : 1.6, sloganAt = big ? 1.5 : 2.6;

    return {
      root,
      update(t) {
        const cam = ctx.camera;
        cam.position.set(0, lerp(0.6, 0, easeInOutCubic(seg(t, 0, 3))), lerp(12, 10, easeOutCubic(seg(t, 0, 4))));
        cam.lookAt(0, 0, 0);
        pMat.uniforms.time.value = t;
        pMat.uniforms.opacity.value = lerp(1, 0.35, easeOutCubic(seg(t, 1.8, 1.5)));

        const fk = seg(t, 1.5, 0.9);
        flash.mat.opacity = fk > 0 && fk < 1 ? Math.sin(fk * Math.PI) * 0.9 : 0;
        flash.mesh.scale.setScalar(lerp(0.4, 2.2, fk));
        halo.mat.opacity = 0.2 * easeOutCubic(seg(t, 1.6, 1.5));
        halo.mesh.scale.set(1.5, 0.6, 1);

        const lk = easeOutCubic(seg(ctx.entranceTime('logo', t), logoAt, 1.2));
        setLogoOpacity(lk);
        const s = lerp(0.88, 1, lk) + 0.01 * Math.sin(t * 0.7) * lk;
        logo.scale.setScalar(baseScale * s);

        const ts = ctx.entranceTime('slogan', t);
        if (big) {
          slogan.revealRise(ts, sloganAt, 0.07, 0.9, 0.3);
          const sw = seg(ts, sloganAt + 1.3, 1.4);
          slogan.sweep(-7 + 14 * easeInOutCubic(sw), sw > 0 && sw < 1 ? 0.9 : 0);
        } else {
          const sk = easeOutCubic(seg(ts, sloganAt, 1.2));
          slogan.setOpacity(sk);
          slogan.group.position.y = -(1 - sk) * 0.12;
        }
      },
      dispose: () => disposeTree(root),
    };
  },
};
