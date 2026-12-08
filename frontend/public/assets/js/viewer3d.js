import { prefersReducedMotion } from "./utils.js";

/**
 * Lazy-loaded Three.js interactive 3D handbag viewer.
 * - Supports real GLB/GLTF models uploaded via Admin Dashboard.
 * - Respects prefers-reduced-motion, touch drag/pinch orbit, and loading state.
 * - Never invents fake product 3D models: if no modelUrl is supplied, renders a clear
 *   studio fallback with the product's high-resolution photography.
 */
export async function mountProduct3DViewer(container, { modelUrl, fallbackImage, productTitle }) {
  if (!container) return;

  if (!modelUrl) {
    container.innerHTML = `
      <div class="relative w-full h-full min-h-[380px] flex flex-col items-center justify-center bg-[#EFE8DD] p-8 text-center">
        <img src="${fallbackImage || "/assets/images/cat-tote.svg"}" alt="${productTitle || "Product"}" class="max-h-72 object-contain mb-5 opacity-90" />
        <p class="hm-eyebrow mb-2">3D Studio Preview</p>
        <p class="text-sm text-[#29251F]/75 max-w-md">
          No GLB/GLTF 3D model has been uploaded for this handbag yet. Upload a <code>.glb</code> asset in the Admin Product Editor to activate interactive 360° rotation.
        </p>
      </div>
    `;
    return;
  }

  container.innerHTML = `
    <div class="relative w-full h-full min-h-[420px] bg-gradient-to-b from-[#FAF7F2] to-[#EAE0D2] overflow-hidden select-none">
      <div class="hm-3d-loader absolute inset-0 flex flex-col items-center justify-center gap-3 z-10 bg-[#F5F0E8]/90">
        <div class="w-8 h-8 border-2 border-[#9B8065] border-t-transparent rounded-full animate-spin"></div>
        <span class="text-[11px] uppercase tracking-[0.22em] text-[#75523B]">Loading 3D Studio Asset…</span>
      </div>
      <div class="hm-3d-canvas w-full h-[460px] touch-none"></div>
      <div class="absolute bottom-4 left-4 right-4 flex items-center justify-between text-[11px] uppercase tracking-[0.18em] text-[#29251F]/70 pointer-events-none">
        <span class="bg-white/80 backdrop-blur px-3 py-1.5">Drag or Touch to Rotate 360°</span>
        <div class="flex gap-2 pointer-events-auto">
          <button type="button" data-3d-autorotate class="bg-white/85 hover:bg-[#29251F] hover:text-white px-3 py-1.5 transition-colors">Auto-Rotate</button>
          <button type="button" data-3d-reset class="bg-white/85 hover:bg-[#29251F] hover:text-white px-3 py-1.5 transition-colors">Reset</button>
        </div>
      </div>
    </div>
  `;

  const canvasHost = container.querySelector(".hm-3d-canvas");
  const loaderEl = container.querySelector(".hm-3d-loader");

  try {
    const [THREE, { OrbitControls }, { GLTFLoader }] = await Promise.all([
      import("https://unpkg.com/three@0.169.0/build/three.module.js"),
      import("https://unpkg.com/three@0.169.0/examples/jsm/controls/OrbitControls.js"),
      import("https://unpkg.com/three@0.169.0/examples/jsm/loaders/GLTFLoader.js"),
    ]);

    const width = canvasHost.clientWidth || 560;
    const height = canvasHost.clientHeight || 460;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(36, width / height, 0.1, 100);
    camera.position.set(0, 1.0, 3.2);

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    canvasHost.appendChild(renderer.domElement);

    // Warm luxury 3-point studio lighting
    const ambient = new THREE.AmbientLight(0xfff8ee, 1.3);
    scene.add(ambient);

    const keyLight = new THREE.DirectionalLight(0xfff4e0, 2.2);
    keyLight.position.set(3.5, 5, 4);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xd8c7b1, 1.1);
    rimLight.position.set(-4, 3, -3);
    scene.add(rimLight);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;
    controls.enablePan = false;
    controls.minDistance = 1.4;
    controls.maxDistance = 6.5;
    controls.autoRotate = !prefersReducedMotion();
    controls.autoRotateSpeed = 1.4;

    const loader = new GLTFLoader();
    await new Promise((resolve, reject) => {
      loader.load(
        modelUrl,
        (gltf) => {
          const root = gltf.scene;
          const box = new THREE.Box3().setFromObject(root);
          const center = box.getCenter(new THREE.Vector3());
          const size = box.getSize(new THREE.Vector3());
          const maxDim = Math.max(size.x, size.y, size.z) || 1;
          const scale = 1.8 / maxDim;
          root.scale.setScalar(scale);
          root.position.sub(center.multiplyScalar(scale));
          scene.add(root);
          resolve();
        },
        undefined,
        (err) => reject(err)
      );
    });

    loaderEl.remove();

    container.querySelector("[data-3d-autorotate]")?.addEventListener("click", () => {
      controls.autoRotate = !controls.autoRotate;
    });
    container.querySelector("[data-3d-reset]")?.addEventListener("click", () => {
      camera.position.set(0, 1.0, 3.2);
      controls.target.set(0, 0, 0);
      controls.update();
    });

    const onResize = () => {
      const w = canvasHost.clientWidth || 560;
      const h = canvasHost.clientHeight || 460;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener("resize", onResize);

    let rafId = 0;
    const animate = () => {
      rafId = requestAnimationFrame(animate);
      controls.update();
      renderer.render(scene, camera);
    };
    animate();

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener("resize", onResize);
      controls.dispose();
      renderer.dispose();
    };
  } catch (err) {
    container.innerHTML = `
      <div class="relative w-full min-h-[380px] flex flex-col items-center justify-center bg-[#EFE8DD] p-8 text-center">
        <img src="${fallbackImage || "/assets/images/cat-tote.svg"}" alt="${productTitle || "Product"}" class="max-h-72 object-contain mb-4" />
        <p class="text-xs uppercase tracking-[0.2em] text-[#75523B] mb-2">Interactive 3D Unavailable</p>
        <p class="text-xs text-[#29251F]/70 max-w-sm">Showing studio photography fallback because WebGL or the 3D asset could not be loaded on this device.</p>
      </div>
    `;
  }
}
