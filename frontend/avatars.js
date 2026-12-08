/* =========================================================
   Rotan Agents — original anime portraits drawn as SVG
   Manga ink style: white lines on black. Each agent has their own
   hair, eyes, mouth and outfit. All characters are young adults.
   drop a PNG or JPG at /agents/<id>.png|jpg to replace a portrait with real art.
   ========================================================= */
'use strict';
(() => {
  const W = 'stroke="#fff" stroke-linecap="round" stroke-linejoin="round"';
  const F = `fill="#000" ${W} stroke-width="2.2"`; // filled shape (hides what is behind it)
  const L = (w = 2) => `fill="none" ${W} stroke-width="${w}"`; // line

  // ---------- Shared parts ----------
  const face = `<path ${F} d="M60 100 C60 142 78 168 100 176 C122 168 140 142 140 100 C140 64 122 46 100 46 C78 46 60 64 60 100 Z"/>`;
  const neck = `<path ${F} d="M88 166 L86 192 L114 192 L112 166 Z"/>
    <path ${L(1.2)} d="M90 180 l6 -6 M97 182 l8 -8 M106 181 l5 -5"/>`;
  const nose = `<path ${L(1.6)} d="M100 128 L98.5 133"/>`;
  const blush = `<path ${L(1.1)} d="M70 141 l4 -6 M76 141 l4 -6 M82 141 l4 -6 M114 141 l4 -6 M120 141 l4 -6 M126 141 l4 -6"/>`;
  const brows = (y = 94) => `<path ${L(1.8)} d="M68 ${y + 2} Q80 ${y - 3} 92 ${y + 1} M108 ${y + 1} Q120 ${y - 3} 132 ${y + 2}"/>`;

  /** Big anime eye. side = -1 (left) / 1 (right). sharp = narrower, cooler eyes. */
  function eye(cx, side, { sharp = false, lashes = true } = {}) {
    const cy = 114;
    const rx = sharp ? 8 : 9, ry = sharp ? 9.5 : 12;
    const top = sharp ? cy - 12 : cy - 17;
    const outer = cx + side * 14;
    return `
      <ellipse cx="${cx}" cy="${cy + 2}" rx="${rx}" ry="${ry}" fill="#fff"/>
      <ellipse cx="${cx}" cy="${cy + 3}" rx="${rx - 3}" ry="${ry - 3}" fill="none" stroke="#000" stroke-width="1.4"/>
      <ellipse cx="${cx}" cy="${cy + 4}" rx="${sharp ? 3.6 : 4.4}" ry="${sharp ? 5 : 6.4}" fill="#000"/>
      <circle cx="${cx - 3}" cy="${cy - 2}" r="${sharp ? 2.2 : 2.8}" fill="#fff"/>
      <circle cx="${cx + 3}" cy="${cy + 8}" r="1.2" fill="#fff"/>
      <path ${L(sharp ? 3.4 : 4)} d="M${cx - side * 14} ${cy - 5} Q${cx} ${top} ${outer} ${cy - 7}"/>
      ${lashes ? `<path ${L(2.4)} d="M${outer} ${cy - 7} l${side * 5} -3 M${outer - side * 2} ${cy - 9} l${side * 4} -5"/>` : ''}
      <path ${L(1.3)} d="M${cx - 8} ${cy + 15} Q${cx} ${cy + 18} ${cx + 8} ${cy + 15}"/>`;
  }
  const eyes = (opts) => `<g class="eyes">${eye(80, -1, opts)}${eye(120, 1, opts)}</g>`;
  const shoulders = `<path ${F} d="M28 232 C32 198 60 186 100 184 C140 186 168 198 172 232 Z"/>`;

  // ---------- The team ----------
  const AGENTS = {
    // Sage — researcher: soft bob, glasses, shirt and tie
    sage: {
      back: `<path ${F} d="M54 100 C50 140 54 164 70 174 L130 174 C146 164 150 140 146 100 Z"/>`,
      body: `${shoulders}<path ${L(2)} d="M84 186 L100 204 L116 186"/><path ${F} d="M100 204 L95 222 L100 232 L105 222 Z"/>`,
      face: `${brows()}${eyes()}${nose}<path ${L(1.8)} d="M93 149 Q100 153 107 149"/>${blush}`,
      front: `<path ${F} d="M54 108 C48 62 74 38 100 38 C128 38 152 62 146 108 L140 88 L134 96 L128 76 L118 90 L110 70 L100 88 L92 70 L82 90 L74 76 L66 96 L60 86 Z"/>
        <path ${F} d="M60 96 C58 120 60 142 68 158 L74 148 C68 132 66 116 68 100 Z"/><path ${F} d="M140 96 C142 120 140 142 132 158 L126 148 C132 132 134 116 132 100 Z"/>
        <path ${L(1.3)} d="M100 40 C96 56 94 68 92 74 M100 40 C108 54 110 64 110 72 M80 50 C76 62 74 72 74 80 M122 50 C126 62 128 72 128 80"/>
        <path ${L(2)} d="M100 40 C96 28 104 20 113 24 C106 26 104 32 103 40"/>`,
      extra: `<rect ${L(1.8)} x="64" y="101" width="32" height="27" rx="10"/><rect ${L(1.8)} x="104" y="101" width="32" height="27" rx="10"/><path ${L(1.8)} d="M96 112 L104 112"/>`,
    },
    // Vera — fact checker: high ponytail with a ribbon, sharp eyes, jacket
    vera: {
      back: `<path ${F} d="M128 56 C172 58 186 122 162 174 C158 144 148 114 132 92 Z"/><path ${L(1.3)} d="M140 66 C160 84 166 120 160 150 M134 74 C148 94 152 120 150 140"/>`,
      body: `${shoulders}<path ${L(2)} d="M78 186 L92 216 L100 202 L108 216 L122 186"/><path ${L(1.6)} d="M100 202 L100 232"/>`,
      face: `${brows(95)}${eyes({ sharp: true })}${nose}<path ${L(1.8)} d="M92 150 Q100 154 109 147"/>${blush}`,
      front: `<path ${F} d="M56 106 C50 60 76 38 102 38 C128 38 150 60 144 106 L138 84 L130 94 L126 72 L114 90 L106 64 L98 88 L88 68 L80 90 L72 74 L64 96 Z"/>
        <path ${F} d="M58 98 C56 124 58 146 64 160 L70 150 C66 134 64 118 66 100 Z"/>
        <path ${L(1.3)} d="M102 40 C100 54 98 64 98 72 M86 46 C82 58 80 66 80 74 M118 46 C122 58 124 66 124 72"/>`,
      extra: `<path ${F} d="M118 46 L132 56 L118 66 Z M146 46 L132 56 L146 66 Z"/><circle cx="132" cy="56" r="3" fill="#fff"/>`,
    },
    // Sterling — market analyst: spiky hair, cool eyes, hoodie with headphones around the neck
    sterling: {
      back: '',
      body: `${shoulders}<path ${L(2)} d="M62 190 C72 176 128 176 138 190"/><path ${L(1.6)} d="M92 196 L90 222 M108 196 L110 222"/><circle cx="90" cy="224" r="2.2" fill="#fff"/><circle cx="110" cy="224" r="2.2" fill="#fff"/>
        <path ${L(5)} d="M66 190 C72 212 128 212 134 190"/><ellipse ${F} cx="64" cy="188" rx="9" ry="12"/><ellipse ${F} cx="136" cy="188" rx="9" ry="12"/>`,
      face: `${brows(96)}${eyes({ sharp: true, lashes: false })}${nose}<path ${L(1.8)} d="M92 150 Q101 153 108 148"/>`,
      front: `<path ${F} d="M54 108 L46 74 L62 80 L58 48 L76 64 L82 34 L96 56 L108 30 L116 56 L132 38 L132 64 L150 56 L142 82 L154 88 L146 108 L138 88 L130 94 L124 76 L112 90 L104 70 L94 90 L86 74 L76 92 L68 82 Z"/>
        <path ${L(1.3)} d="M82 36 C86 52 90 62 94 70 M108 32 C108 48 106 60 104 70 M132 40 C126 54 120 64 116 72"/>`,
      extra: '',
    },
    // Lyra — writer: long flowing hair with a side-swept fringe, pen behind the ear, cardigan
    lyra: {
      back: `<path ${F} d="M52 100 C44 160 48 204 56 232 L144 232 C152 204 156 160 148 100 Z"/>`,
      body: `<path ${F} d="M40 232 C44 200 66 188 100 186 C134 188 156 200 160 232 Z"/><path ${L(2)} d="M80 188 L100 226 L120 188"/><circle cx="100" cy="212" r="2" fill="#fff"/><circle cx="100" cy="224" r="2" fill="#fff"/>`,
      face: `${brows()}${eyes()}${nose}<path ${L(1.8)} d="M92 148 Q100 155 108 148"/>${blush}`,
      front: `<path ${F} d="M54 110 C48 60 78 36 106 38 C132 40 152 64 146 110 C140 88 130 74 116 70 C104 82 84 88 64 92 C60 98 56 104 54 110 Z"/>
        <path ${F} d="M58 108 C54 150 58 192 70 216 L78 206 C68 182 64 148 66 112 Z"/><path ${F} d="M142 108 C146 150 142 192 130 216 L122 206 C132 182 136 148 134 112 Z"/>
        <path ${L(1.3)} d="M116 70 C112 84 104 94 92 100 M128 76 C126 90 120 100 112 106 M96 42 C88 52 80 62 72 70"/>
        <path ${L(1.2)} d="M64 130 C64 160 68 184 74 200 M136 130 C136 160 132 184 126 200"/>`,
      extra: `<path ${L(4)} d="M140 84 L166 56"/><path ${L(2)} d="M164 58 L170 52"/>`,
    },
    // Clara — tutor: twin tails with bows, star hair clip, big happy smile, sweater
    clara: {
      back: `<path ${F} d="M62 70 C24 80 16 150 34 192 C40 162 48 132 62 104 Z"/><path ${F} d="M138 70 C176 80 184 150 166 192 C160 162 152 132 138 104 Z"/>
        <path ${L(1.3)} d="M50 90 C36 112 32 144 38 170 M150 90 C164 112 168 144 162 170"/>`,
      body: `${shoulders}<path ${L(2)} d="M78 188 Q100 202 122 188"/><path ${L(1.2)} d="M60 214 L140 214 M58 222 L142 222"/>`,
      face: `${brows()}${eyes()}${nose}<path ${F} d="M91 145 Q100 160 109 145 Z"/>${blush}`,
      front: `<path ${F} d="M56 106 C50 60 76 38 100 38 C124 38 150 60 144 106 L136 88 L128 96 L122 76 L110 92 L104 72 L96 92 L88 74 L80 94 L72 82 L64 100 Z"/>
        <path ${L(1.3)} d="M100 40 C98 56 98 68 100 76 M84 46 C80 58 80 68 80 78 M116 46 C120 58 122 68 122 78"/>
        <path ${L(2)} d="M98 40 C92 28 98 18 108 20 C102 24 100 30 101 40"/>`,
      extra: `<path ${F} d="M48 58 L62 68 L48 78 Z M76 58 L62 68 L76 78 Z"/><circle cx="62" cy="68" r="3" fill="#fff"/>
        <path ${F} d="M124 58 L138 68 L124 78 Z M152 58 L138 68 L152 78 Z"/><circle cx="138" cy="68" r="3" fill="#fff"/>
        <path fill="#fff" d="M120 46 l2.4 5.2 5.6 .7 -4.2 3.8 1.1 5.6 -4.9 -2.8 -4.9 2.8 1.1 -5.6 -4.2 -3.8 5.6 -.7 Z"/>`,
    },
  };

  function svg(id, title) {
    const a = AGENTS[id];
    if (!a) return '';
    return `<svg class="avatar-svg" viewBox="0 0 200 232" role="img" aria-label="${title || id}">
      ${a.back}${a.body}${neck}${face}${a.face}${a.front}${a.extra}
    </svg>`;
  }

  /** Fill every [data-avatar] element; swap in /agents/<id>.png when the owner adds real art. */
  function mount(root = document) {
    root.querySelectorAll('[data-avatar]').forEach((el) => {
      const id = el.dataset.avatar;
      el.innerHTML = svg(id, el.dataset.name);
      // Real art wins when present: /agents/<id>.png, then /agents/<id>.jpg
      const tryLoad = (exts) => {
        if (!exts.length) return;
        const img = new Image();
        img.onload = () => { el.innerHTML = ''; img.className = 'avatar-img'; img.alt = el.dataset.name || id; el.append(img); };
        img.onerror = () => tryLoad(exts.slice(1));
        img.src = `/agents/${id}.${exts[0]}`;
      };
      tryLoad(['png', 'jpg']);
    });
  }

  window.RotanAvatars = { svg, mount };
})();
