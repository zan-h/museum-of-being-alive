/**
 * Procedurally renders the built-in default specimen photograph:
 * A joyful child riding a tricycle along a sunlit park path in warm dappled
 * golden-hour light, styled like an authentic high-contrast 16mm / archival still.
 */
export function generateDefaultSpecimenCanvas(size = 768): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const w = size;
  const h = size;

  // Deterministic pseudo-random helper so the default specimen is crisp & reproducible
  let seed = 4201998;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  // 1. Base golden-hour park atmosphere (deep forest umber edges -> radiant warm clearing center)
  const bgGrad = ctx.createRadialGradient(
    w * 0.52,
    h * 0.44,
    w * 0.04,
    w * 0.5,
    h * 0.5,
    w * 0.72
  );
  bgGrad.addColorStop(0.0, '#fff7dc');
  bgGrad.addColorStop(0.24, '#f8d794');
  bgGrad.addColorStop(0.5, '#c48642');
  bgGrad.addColorStop(0.76, '#48311e');
  bgGrad.addColorStop(1.0, '#120d0a');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, w, h);

  // 2. Soft sunlit canopy sky glow in upper-center
  const sunGlow = ctx.createRadialGradient(
    w * 0.54,
    h * 0.34,
    0,
    w * 0.54,
    h * 0.34,
    w * 0.42
  );
  sunGlow.addColorStop(0, 'rgba(255, 252, 232, 0.95)');
  sunGlow.addColorStop(0.35, 'rgba(255, 224, 152, 0.65)');
  sunGlow.addColorStop(0.7, 'rgba(218, 146, 68, 0.18)');
  sunGlow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = sunGlow;
  ctx.fillRect(0, 0, w, h);

  // 3. Distant eucalyptus/park tree trunks framing the clearing
  ctx.save();
  const trunks = [
    { x: 0.08, width: 0.065, alpha: 0.78, tilt: 0.02 },
    { x: 0.19, width: 0.036, alpha: 0.52, tilt: -0.015 },
    { x: 0.82, width: 0.042, alpha: 0.55, tilt: 0.018 },
    { x: 0.93, width: 0.075, alpha: 0.82, tilt: -0.025 },
  ];
  for (const t of trunks) {
    ctx.fillStyle = `rgba(28, 20, 15, ${t.alpha})`;
    ctx.beginPath();
    ctx.moveTo(w * (t.x - t.width * 0.5), h * 0.74);
    ctx.lineTo(w * (t.x - t.width * 0.36 + t.tilt), 0);
    ctx.lineTo(w * (t.x + t.width * 0.36 + t.tilt), 0);
    ctx.lineTo(w * (t.x + t.width * 0.56), h * 0.74);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // 4. Sunlit curved park pathway + shaded lawn edges (soft horizon atmosphere, zero hard horizontal seam)
  ctx.save();
  // Ground base with soft atmospheric fade across the horizon
  const groundGrad = ctx.createLinearGradient(0, h * 0.58, 0, h);
  groundGrad.addColorStop(0, 'rgba(90, 65, 40, 0.0)');
  groundGrad.addColorStop(0.22, 'rgba(72, 50, 30, 0.78)');
  groundGrad.addColorStop(0.55, '#352516');
  groundGrad.addColorStop(1, '#120d0a');
  ctx.fillStyle = groundGrad;
  ctx.fillRect(0, h * 0.58, w, h * 0.42);

  // Warm sunlit path receding behind the child
  const pathGrad = ctx.createLinearGradient(0, h * 0.62, 0, h);
  pathGrad.addColorStop(0, 'rgba(255, 232, 176, 0.78)');
  pathGrad.addColorStop(0.45, 'rgba(218, 168, 102, 0.58)');
  pathGrad.addColorStop(0.85, 'rgba(110, 76, 44, 0.45)');
  pathGrad.addColorStop(1, 'rgba(32, 22, 15, 0.6)');
  ctx.fillStyle = pathGrad;
  ctx.beginPath();
  ctx.moveTo(w * 0.34, h * 0.64);
  ctx.quadraticCurveTo(w * 0.5, h * 0.62, w * 0.68, h * 0.64);
  ctx.quadraticCurveTo(w * 0.85, h * 0.82, w * 0.96, h);
  ctx.lineTo(w * 0.04, h);
  ctx.quadraticCurveTo(w * 0.16, h * 0.82, w * 0.34, h * 0.64);
  ctx.closePath();
  ctx.fill();

  // Diagonal dappled sunbeams & light pools across the park path
  ctx.globalCompositeOperation = 'screen';
  for (let i = 0; i < 6; i++) {
    const beamX = w * (0.22 + i * 0.12);
    const beamGrad = ctx.createLinearGradient(beamX - w * 0.1, 0, beamX + w * 0.2, h * 0.88);
    beamGrad.addColorStop(0, 'rgba(255, 235, 175, 0.0)');
    beamGrad.addColorStop(0.35, 'rgba(255, 232, 168, 0.11)');
    beamGrad.addColorStop(0.75, 'rgba(255, 210, 128, 0.06)');
    beamGrad.addColorStop(1, 'rgba(255, 200, 120, 0.0)');
    ctx.fillStyle = beamGrad;
    ctx.beginPath();
    ctx.moveTo(beamX - w * 0.05, 0);
    ctx.lineTo(beamX + w * 0.07, 0);
    ctx.lineTo(beamX + w * 0.24, h * 0.92);
    ctx.lineTo(beamX + w * 0.06, h * 0.92);
    ctx.closePath();
    ctx.fill();
  }

  // Ground dappled light patches
  for (let i = 0; i < 16; i++) {
    const px = w * (0.16 + rand() * 0.68);
    const py = h * (0.67 + rand() * 0.26);
    const rx = w * (0.04 + rand() * 0.09);
    const ry = rx * (0.22 + rand() * 0.14);
    const pg = ctx.createRadialGradient(px, py, 0, px, py, rx);
    pg.addColorStop(0, 'rgba(255, 236, 178, 0.42)');
    pg.addColorStop(0.6, 'rgba(244, 188, 108, 0.14)');
    pg.addColorStop(1, 'rgba(244, 188, 108, 0)');
    ctx.save();
    ctx.translate(px, py);
    ctx.scale(1, ry / rx);
    ctx.fillStyle = pg;
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();

  // 5. Dappled foliage canopy & soft golden bokeh circles in upper background
  ctx.save();
  // Dark leafy canopy silhouette framing top corners
  for (let i = 0; i < 65; i++) {
    const angle = rand() * Math.PI;
    const isCorner = rand() > 0.25;
    const lx = isCorner
      ? rand() > 0.5
        ? rand() * w * 0.36
        : w - rand() * w * 0.36
      : rand() * w;
    const ly = rand() * h * (isCorner ? 0.38 : 0.2);
    const r = w * (0.025 + rand() * 0.055);
    const leafGrad = ctx.createRadialGradient(lx, ly, r * 0.1, lx, ly, r);
    leafGrad.addColorStop(0, 'rgba(24, 18, 12, 0.72)');
    leafGrad.addColorStop(1, 'rgba(24, 18, 12, 0)');
    ctx.fillStyle = leafGrad;
    ctx.beginPath();
    ctx.ellipse(lx, ly, r, r * 0.65, angle, 0, Math.PI * 2);
    ctx.fill();
  }

  // Luminous golden bokeh orbs filtering through the leaves
  ctx.globalCompositeOperation = 'screen';
  for (let i = 0; i < 42; i++) {
    const bx = w * (0.08 + rand() * 0.84);
    const by = h * (0.06 + rand() * 0.56);
    const br = w * (0.012 + rand() * 0.042);
    const intensity = 0.22 + rand() * 0.45;
    const bGrad = ctx.createRadialGradient(bx, by, 0, bx, by, br);
    bGrad.addColorStop(0, `rgba(255, 250, 224, ${intensity})`);
    bGrad.addColorStop(0.7, `rgba(255, 214, 132, ${intensity * 0.55})`);
    bGrad.addColorStop(0.92, `rgba(255, 238, 185, ${intensity * 0.32})`);
    bGrad.addColorStop(1, 'rgba(255, 214, 132, 0)');
    ctx.fillStyle = bGrad;
    ctx.beginPath();
    ctx.arc(bx, by, br, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // 6. Ground shadow cast by tricycle & child
  ctx.save();
  const shadowGrad = ctx.createRadialGradient(
    w * 0.48,
    h * 0.77,
    w * 0.03,
    w * 0.47,
    h * 0.77,
    w * 0.26
  );
  shadowGrad.addColorStop(0, 'rgba(10, 7, 5, 0.82)');
  shadowGrad.addColorStop(0.65, 'rgba(14, 10, 7, 0.45)');
  shadowGrad.addColorStop(1, 'rgba(14, 10, 7, 0)');
  ctx.translate(w * 0.47, h * 0.775);
  ctx.scale(1.18, 0.21);
  ctx.fillStyle = shadowGrad;
  ctx.beginPath();
  ctx.arc(0, 0, w * 0.24, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // 7. SUBJECT: Joyful child riding a classic tricycle (3/4 profile facing right)
  // Helper to draw both crisp silhouette and backlit golden rim highlights
  const drawWheel = (
    cx: number,
    cy: number,
    radius: number,
    squashX: number,
    spokes: number,
    rimLight: boolean
  ) => {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(squashX, 1);

    // Subtle sunlit tire rim glow behind wheel
    if (rimLight) {
      ctx.strokeStyle = 'rgba(255, 232, 168, 0.75)';
      ctx.lineWidth = radius * 0.19;
      ctx.beginPath();
      ctx.arc(-radius * 0.03, -radius * 0.03, radius, -Math.PI * 0.9, Math.PI * 0.15);
      ctx.stroke();
    }

    // Tire
    ctx.strokeStyle = '#120e0b';
    ctx.lineWidth = radius * 0.18;
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.stroke();

    // Inner metallic rim highlight
    ctx.strokeStyle = 'rgba(240, 212, 160, 0.62)';
    ctx.lineWidth = radius * 0.045;
    ctx.beginPath();
    ctx.arc(0, 0, radius * 0.87, 0, Math.PI * 2);
    ctx.stroke();

    // Spokes
    ctx.strokeStyle = 'rgba(42, 32, 24, 0.88)';
    ctx.lineWidth = Math.max(1.5, radius * 0.026);
    for (let i = 0; i < spokes; i++) {
      const a = (i / spokes) * Math.PI * 2 + 0.2;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(a) * radius * 0.86, Math.sin(a) * radius * 0.86);
      ctx.stroke();
    }
    // Bright specular catch on upper spokes
    ctx.strokeStyle = 'rgba(255, 236, 188, 0.5)';
    ctx.lineWidth = Math.max(1, radius * 0.015);
    for (let i = 0; i < spokes; i += 2) {
      const a = (i / spokes) * Math.PI * 2 + 0.2;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(a) * radius * 0.82, Math.sin(a) * radius * 0.82);
      ctx.stroke();
    }

    // Hub
    ctx.fillStyle = '#19130f';
    ctx.beginPath();
    ctx.arc(0, 0, radius * 0.15, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 238, 195, 0.85)';
    ctx.beginPath();
    ctx.arc(-radius * 0.03, -radius * 0.03, radius * 0.055, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  };

  // Coordinates in [0..w, 0..h]
  const frontWheelX = w * 0.615;
  const frontWheelY = h * 0.662;
  const frontR = w * 0.105;

  const rearFarX = w * 0.405;
  const rearFarY = h * 0.692;
  const rearNearX = w * 0.34;
  const rearNearY = h * 0.708;
  const rearR = w * 0.068;

  // Far rear wheel (behind frame)
  drawWheel(rearFarX, rearFarY, rearR * 0.94, 0.86, 8, false);

  // Rear axle & step plate
  ctx.save();
  ctx.strokeStyle = '#15100c';
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.lineWidth = w * 0.016;
  ctx.beginPath();
  ctx.moveTo(rearNearX, rearNearY);
  ctx.lineTo(rearFarX, rearFarY);
  ctx.stroke();

  // Rear step platform
  ctx.fillStyle = '#1b140f';
  ctx.beginPath();
  ctx.moveTo(rearNearX - w * 0.018, rearNearY - h * 0.016);
  ctx.lineTo(rearFarX + w * 0.018, rearFarY - h * 0.016);
  ctx.lineTo(rearFarX + w * 0.008, rearFarY + h * 0.008);
  ctx.lineTo(rearNearX - w * 0.025, rearNearY + h * 0.008);
  ctx.closePath();
  ctx.fill();

  // Main curved steel tricycle frame (neck -> swooping spine -> rear axle)
  const stemTopX = w * 0.562;
  const stemTopY = h * 0.468;
  const seatX = w * 0.415;
  const seatY = h * 0.565;

  // Frame rim-light stroke underneath
  ctx.strokeStyle = 'rgba(255, 224, 152, 0.72)';
  ctx.lineWidth = w * 0.024;
  ctx.beginPath();
  ctx.moveTo(stemTopX + w * 0.01, stemTopY + h * 0.04);
  ctx.quadraticCurveTo(w * 0.48, h * 0.56, rearNearX + w * 0.03, rearNearY - h * 0.015);
  ctx.stroke();

  // Main dark frame tube
  ctx.strokeStyle = '#15100c';
  ctx.lineWidth = w * 0.02;
  ctx.beginPath();
  ctx.moveTo(stemTopX + w * 0.012, stemTopY + h * 0.044);
  ctx.quadraticCurveTo(w * 0.48, h * 0.565, rearNearX + w * 0.03, rearNearY - h * 0.012);
  ctx.stroke();

  // Seat post & contoured saddle
  ctx.lineWidth = w * 0.013;
  ctx.beginPath();
  ctx.moveTo(seatX + w * 0.015, seatY + h * 0.035);
  ctx.lineTo(seatX, seatY);
  ctx.stroke();
  ctx.fillStyle = '#140f0b';
  ctx.beginPath();
  ctx.ellipse(seatX - w * 0.006, seatY, w * 0.048, h * 0.016, -0.1, 0, Math.PI * 2);
  ctx.fill();

  // Front fork + fender
  ctx.strokeStyle = '#140f0b';
  ctx.lineWidth = w * 0.017;
  ctx.beginPath();
  ctx.moveTo(stemTopX, stemTopY);
  ctx.lineTo(frontWheelX, frontWheelY);
  ctx.stroke();

  // Chrome fender over front wheel
  ctx.strokeStyle = '#140f0b';
  ctx.lineWidth = w * 0.015;
  ctx.beginPath();
  ctx.arc(frontWheelX, frontWheelY, frontR * 1.11, -Math.PI * 0.85, -Math.PI * 0.25);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255, 240, 195, 0.85)';
  ctx.lineWidth = w * 0.005;
  ctx.beginPath();
  ctx.arc(frontWheelX, frontWheelY, frontR * 1.14, -Math.PI * 0.82, -Math.PI * 0.28);
  ctx.stroke();

  // Front wheel
  drawWheel(frontWheelX, frontWheelY, frontR, 0.88, 12, true);

  // Near rear wheel
  drawWheel(rearNearX, rearNearY, rearR, 0.88, 9, true);

  // Handlebars (swept back toward child) + fluttering joy ribbons!
  ctx.strokeStyle = 'rgba(255, 236, 185, 0.85)';
  ctx.lineWidth = w * 0.016;
  ctx.beginPath();
  ctx.moveTo(stemTopX - w * 0.002, stemTopY - h * 0.002);
  ctx.quadraticCurveTo(w * 0.56, h * 0.435, w * 0.525, h * 0.442);
  ctx.stroke();

  ctx.strokeStyle = '#16110d';
  ctx.lineWidth = w * 0.013;
  ctx.beginPath();
  ctx.moveTo(stemTopX, stemTopY);
  ctx.quadraticCurveTo(w * 0.562, h * 0.438, w * 0.525, h * 0.444);
  ctx.stroke();
  // Far handlebar grip
  ctx.beginPath();
  ctx.moveTo(stemTopX, stemTopY);
  ctx.quadraticCurveTo(w * 0.605, h * 0.438, w * 0.588, h * 0.452);
  ctx.stroke();

  // Handlebar streamers fluttering backward in the breeze
  const drawStreamer = (sx: number, sy: number, len: number, droop: number, alpha: number) => {
    ctx.strokeStyle = `rgba(255, 224, 148, ${alpha})`;
    ctx.lineWidth = w * 0.0045;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.bezierCurveTo(
      sx - len * 0.35,
      sy - droop * 0.4,
      sx - len * 0.7,
      sy + droop * 0.6,
      sx - len,
      sy + droop * 0.15
    );
    ctx.stroke();
  };
  drawStreamer(w * 0.52, h * 0.446, w * 0.095, h * 0.025, 0.88);
  drawStreamer(w * 0.52, h * 0.449, w * 0.08, h * 0.042, 0.65);
  drawStreamer(w * 0.52, h * 0.443, w * 0.105, -h * 0.012, 0.72);
  ctx.restore();

  // 8. CHILD SILHOUETTE WITH WARM BACKLIT RIM-LIGHT
  // Draw golden backlight halo first (slightly offset toward the sun)
  const drawChildShape = (fillStyle: string | CanvasGradient, ox = 0, oy = 0, scale = 1) => {
    ctx.save();
    ctx.translate(w * 0.46 + ox, h * 0.47 + oy);
    ctx.scale(scale, scale);
    ctx.translate(-w * 0.46, -h * 0.47);
    ctx.fillStyle = fillStyle;
    ctx.strokeStyle = fillStyle;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // Far leg (pushing forward pedal down/out)
    ctx.lineWidth = w * 0.036;
    ctx.beginPath();
    ctx.moveTo(w * 0.43, h * 0.545);
    ctx.quadraticCurveTo(w * 0.525, h * 0.56, w * 0.578, h * 0.648);
    ctx.stroke();
    // Far shoe on pedal
    ctx.beginPath();
    ctx.ellipse(w * 0.592, h * 0.66, w * 0.026, h * 0.013, 0.25, 0, Math.PI * 2);
    ctx.fill();

    // Near leg (knee joyfully raised, foot on upper pedal crank)
    ctx.lineWidth = w * 0.04;
    ctx.beginPath();
    ctx.moveTo(w * 0.415, h * 0.548);
    ctx.quadraticCurveTo(w * 0.515, h * 0.528, w * 0.538, h * 0.595);
    ctx.lineTo(w * 0.585, h * 0.625);
    ctx.stroke();
    // Near shoe
    ctx.beginPath();
    ctx.ellipse(w * 0.602, h * 0.632, w * 0.028, h * 0.014, 0.15, 0, Math.PI * 2);
    ctx.fill();

    // Torso (slightly leaning forward in joyful momentum, wearing a cozy jacket/hoodie)
    ctx.beginPath();
    ctx.moveTo(w * 0.375, h * 0.548); // lower back/hip
    ctx.bezierCurveTo(w * 0.362, h * 0.475, w * 0.392, h * 0.405, w * 0.448, h * 0.382); // curved back to shoulder
    ctx.lineTo(w * 0.495, h * 0.396); // front collar/chest
    ctx.bezierCurveTo(w * 0.502, h * 0.455, w * 0.482, h * 0.518, w * 0.445, h * 0.558); // chest to lap
    ctx.quadraticCurveTo(w * 0.408, h * 0.568, w * 0.375, h * 0.548);
    ctx.closePath();
    ctx.fill();

    // Flowing wind-blown scarf / jacket tail behind shoulders
    ctx.beginPath();
    ctx.moveTo(w * 0.415, h * 0.402);
    ctx.bezierCurveTo(w * 0.355, h * 0.388, w * 0.312, h * 0.422, w * 0.278, h * 0.402);
    ctx.bezierCurveTo(w * 0.308, h * 0.445, w * 0.358, h * 0.428, w * 0.405, h * 0.432);
    ctx.closePath();
    ctx.fill();

    // Far arm reaching forward to far handlebar
    ctx.lineWidth = w * 0.026;
    ctx.beginPath();
    ctx.moveTo(w * 0.475, h * 0.41);
    ctx.quadraticCurveTo(w * 0.532, h * 0.432, w * 0.582, h * 0.45);
    ctx.stroke();

    // Near arm reaching forward to near handlebar
    ctx.lineWidth = w * 0.03;
    ctx.beginPath();
    ctx.moveTo(w * 0.442, h * 0.418);
    ctx.quadraticCurveTo(w * 0.488, h * 0.452, w * 0.526, h * 0.444);
    ctx.stroke();

    // Neck
    ctx.lineWidth = w * 0.032;
    ctx.beginPath();
    ctx.moveTo(w * 0.458, h * 0.395);
    ctx.lineTo(w * 0.472, h * 0.362);
    ctx.stroke();

    // Head (uplifted joyful 3/4 profile facing right/slightly up toward sun)
    ctx.beginPath();
    ctx.ellipse(w * 0.482, h * 0.326, w * 0.049, h * 0.054, -0.14, 0, Math.PI * 2);
    ctx.fill();

    // Delicate nose & uplifted joyful chin profile on right edge of head
    ctx.beginPath();
    ctx.moveTo(w * 0.524, h * 0.315);
    ctx.quadraticCurveTo(w * 0.541, h * 0.325, w * 0.528, h * 0.336);
    ctx.quadraticCurveTo(w * 0.535, h * 0.348, w * 0.515, h * 0.358);
    ctx.lineTo(w * 0.502, h * 0.35);
    ctx.closePath();
    ctx.fill();

    // Wind-swept tousled curls / locks of hair along crown and back of head
    const curls = [
      { x: 0.442, y: 0.296, rx: 0.024, ry: 0.017, a: -0.45 },
      { x: 0.425, y: 0.314, rx: 0.023, ry: 0.014, a: -0.2 },
      { x: 0.458, y: 0.278, rx: 0.026, ry: 0.015, a: -0.3 },
      { x: 0.488, y: 0.276, rx: 0.024, ry: 0.013, a: 0.12 },
      { x: 0.422, y: 0.336, rx: 0.021, ry: 0.013, a: 0.25 },
      { x: 0.408, y: 0.324, rx: 0.016, ry: 0.009, a: -0.35 },
    ];
    for (const c of curls) {
      ctx.beginPath();
      ctx.ellipse(w * c.x, h * c.y, w * c.rx, h * c.ry, c.a, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  };

  // Golden rim-light silhouette bloom right behind the child
  ctx.save();
  ctx.filter = `blur(${Math.round(w * 0.009)}px)`;
  drawChildShape('rgba(255, 240, 185, 0.92)', w * 0.006, -h * 0.005, 1.015);
  ctx.filter = 'none';
  ctx.restore();

  // Sharp sunlit edge rim
  drawChildShape('rgba(255, 232, 162, 0.85)', w * 0.004, -h * 0.003, 1.004);

  // Main rich warm-umber silhouette body (not dead flat black — subtle warm film shadow gradient)
  const childBodyGrad = ctx.createLinearGradient(w * 0.34, h * 0.28, w * 0.58, h * 0.65);
  childBodyGrad.addColorStop(0, '#231811');
  childBodyGrad.addColorStop(0.45, '#17100b');
  childBodyGrad.addColorStop(1, '#100b08');
  drawChildShape(childBodyGrad, 0, 0, 1);

  // Warm rim highlights catching tousled hair strands, shoulder ridge, and cheek contour
  ctx.save();
  ctx.strokeStyle = 'rgba(255, 244, 204, 0.92)';
  ctx.lineCap = 'round';
  ctx.lineWidth = w * 0.0055;
  ctx.beginPath();
  ctx.arc(w * 0.483, h * 0.324, w * 0.049, -Math.PI * 0.82, -Math.PI * 0.08);
  ctx.stroke();

  // Shoulder & back golden rim line
  ctx.strokeStyle = 'rgba(255, 224, 148, 0.72)';
  ctx.lineWidth = w * 0.005;
  ctx.beginPath();
  ctx.moveTo(w * 0.445, h * 0.383);
  ctx.quadraticCurveTo(w * 0.39, h * 0.415, w * 0.376, h * 0.485);
  ctx.stroke();

  // Scarf luminous golden edge
  ctx.strokeStyle = 'rgba(255, 232, 165, 0.78)';
  ctx.lineWidth = w * 0.004;
  ctx.beginPath();
  ctx.moveTo(w * 0.412, h * 0.402);
  ctx.bezierCurveTo(w * 0.355, h * 0.388, w * 0.312, h * 0.422, w * 0.28, h * 0.402);
  ctx.stroke();
  ctx.restore();

  // 9. Foreground sun motes & soft out-of-focus meadow grass framing bottom edges
  ctx.save();
  ctx.strokeStyle = 'rgba(18, 13, 9, 0.78)';
  ctx.lineCap = 'round';
  for (let i = 0; i < 36; i++) {
    const isLeft = i < 18;
    const gx = isLeft ? rand() * w * 0.24 : w - rand() * w * 0.24;
    const gh = h * (0.06 + rand() * 0.14);
    const lean = (rand() - 0.5) * w * 0.06;
    ctx.lineWidth = w * (0.003 + rand() * 0.005);
    ctx.beginPath();
    ctx.moveTo(gx, h);
    ctx.quadraticCurveTo(gx + lean * 0.5, h - gh * 0.55, gx + lean, h - gh);
    ctx.stroke();
  }

  // Floating sunlit dust motes in mid-air
  ctx.globalCompositeOperation = 'screen';
  for (let i = 0; i < 48; i++) {
    const mx = w * (0.12 + rand() * 0.76);
    const my = h * (0.14 + rand() * 0.68);
    const mr = w * (0.002 + rand() * 0.006);
    const mg = ctx.createRadialGradient(mx, my, 0, mx, my, mr * 2.2);
    mg.addColorStop(0, 'rgba(255, 248, 218, 0.85)');
    mg.addColorStop(1, 'rgba(255, 224, 148, 0)');
    ctx.fillStyle = mg;
    ctx.beginPath();
    ctx.arc(mx, my, mr * 2.2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // 10. Subtle photographic vignette + fine 16mm grain
  const vig = ctx.createRadialGradient(w * 0.5, h * 0.5, w * 0.34, w * 0.5, h * 0.5, w * 0.76);
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(0.72, 'rgba(8,5,3,0.22)');
  vig.addColorStop(1, 'rgba(0,0,0,0.68)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, w, h);

  // Subtle luminance grain so textures feel analog & photographic
  const imgData = ctx.getImageData(0, 0, w, h);
  const d = imgData.data;
  for (let i = 0; i < d.length; i += 4) {
    const n = (rand() - 0.5) * 10;
    d[i] = Math.max(0, Math.min(255, d[i] + n));
    d[i + 1] = Math.max(0, Math.min(255, d[i + 1] + n * 0.95));
    d[i + 2] = Math.max(0, Math.min(255, d[i + 2] + n * 0.85));
  }
  ctx.putImageData(imgData, 0, 0);

  return canvas;
}
