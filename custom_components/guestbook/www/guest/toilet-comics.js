(function () {
  'use strict';

  var TOILET_BASE =
    '<rect x="72" y="102" width="44" height="58" rx="8" fill="#ffffff" stroke="#2d2926" stroke-width="4"/>' +
    '<rect x="68" y="96" width="52" height="10" rx="4" fill="#f2efe9" stroke="#2d2926" stroke-width="3.5"/>' +
    '<path d="M84 152 h78 c0 30 -16 48 -39 48 s-39 -18 -39 -48 z" fill="#ffffff" stroke="#2d2926" stroke-width="4"/>' +
    '<rect x="104" y="196" width="38" height="16" rx="4" fill="#f2efe9" stroke="#2d2926" stroke-width="3.5"/>' +
    '<ellipse cx="123" cy="152" rx="42" ry="9" fill="#e8e2d5" stroke="#2d2926" stroke-width="3.5"/>';

  function wrap(name, body) {
    return {
      name: name,
      svg:
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240" role="img" aria-label="' +
        name +
        '">' +
        TOILET_BASE +
        body +
        '</svg>'
    };
  }

  window.TOILET_COMICS = [
    wrap(
      'Katze mit Zeitung',
      '<ellipse cx="124" cy="126" rx="22" ry="24" fill="#f4a261" stroke="#2d2926" stroke-width="3.5"/>' +
        '<polygon points="106,88 112,64 124,80" fill="#f4a261" stroke="#2d2926" stroke-width="3.5"/>' +
        '<polygon points="142,88 136,64 124,80" fill="#f4a261" stroke="#2d2926" stroke-width="3.5"/>' +
        '<circle cx="124" cy="92" r="20" fill="#f4a261" stroke="#2d2926" stroke-width="3.5"/>' +
        '<circle cx="117" cy="90" r="3" fill="#2d2926"/>' +
        '<circle cx="131" cy="90" r="3" fill="#2d2926"/>' +
        '<polygon points="122,95 126,95 124,98" fill="#e76f51"/>' +
        '<rect x="132" y="108" width="38" height="28" rx="3" transform="rotate(-8 132 108)" fill="#fff8e7" stroke="#2d2926" stroke-width="3"/>' +
        '<line x1="138" y1="116" x2="162" y2="113" stroke="#2d2926" stroke-width="2.5"/>' +
        '<line x1="139" y1="123" x2="163" y2="120" stroke="#2d2926" stroke-width="2.5"/>'
    ),
    wrap(
      'Hund mit Handy',
      '<ellipse cx="124" cy="126" rx="23" ry="24" fill="#c68b59" stroke="#2d2926" stroke-width="3.5"/>' +
        '<ellipse cx="101" cy="92" rx="8" ry="16" transform="rotate(14 101 92)" fill="#8c5a32" stroke="#2d2926" stroke-width="3.5"/>' +
        '<ellipse cx="147" cy="92" rx="8" ry="16" transform="rotate(-14 147 92)" fill="#8c5a32" stroke="#2d2926" stroke-width="3.5"/>' +
        '<circle cx="124" cy="90" r="20" fill="#c68b59" stroke="#2d2926" stroke-width="3.5"/>' +
        '<ellipse cx="124" cy="96" rx="9" ry="7" fill="#f3d5b5"/>' +
        '<ellipse cx="124" cy="93" rx="4" ry="3" fill="#2d2926"/>' +
        '<circle cx="116" cy="85" r="3" fill="#2d2926"/>' +
        '<circle cx="132" cy="85" r="3" fill="#2d2926"/>' +
        '<rect x="142" y="106" width="18" height="28" rx="4" fill="#38bdf8" stroke="#2d2926" stroke-width="3"/>' +
        '<rect x="146" y="111" width="10" height="15" rx="1" fill="#e0f2fe"/>'
    ),
    wrap(
      'Frosch auf dem Thron',
      '<ellipse cx="124" cy="124" rx="26" ry="23" fill="#6ab04c" stroke="#2d2926" stroke-width="3.5"/>' +
        '<ellipse cx="124" cy="96" rx="22" ry="16" fill="#6ab04c" stroke="#2d2926" stroke-width="3.5"/>' +
        '<circle cx="112" cy="80" r="8" fill="#6ab04c" stroke="#2d2926" stroke-width="3.5"/>' +
        '<circle cx="136" cy="80" r="8" fill="#6ab04c" stroke="#2d2926" stroke-width="3.5"/>' +
        '<circle cx="112" cy="80" r="4" fill="#ffffff"/>' +
        '<circle cx="136" cy="80" r="4" fill="#ffffff"/>' +
        '<circle cx="113" cy="80" r="2" fill="#2d2926"/>' +
        '<circle cx="137" cy="80" r="2" fill="#2d2926"/>' +
        '<path d="M110 100 Q124 110 138 100" fill="none" stroke="#2d2926" stroke-width="3" stroke-linecap="round"/>' +
        '<polygon points="116,71 120,62 124,69 128,62 132,71" fill="#fbbf24" stroke="#2d2926" stroke-width="2.5"/>'
    ),
    wrap(
      'Pinguin mit Kaffee',
      '<ellipse cx="124" cy="120" rx="24" ry="30" fill="#2b2d42" stroke="#2d2926" stroke-width="3.5"/>' +
        '<ellipse cx="124" cy="126" rx="15" ry="22" fill="#ffffff"/>' +
        '<circle cx="124" cy="86" r="18" fill="#2b2d42" stroke="#2d2926" stroke-width="3.5"/>' +
        '<circle cx="117" cy="84" r="3" fill="#ffffff"/>' +
        '<circle cx="131" cy="84" r="3" fill="#ffffff"/>' +
        '<polygon points="118,90 130,90 124,97" fill="#f59e0b" stroke="#2d2926" stroke-width="2.5"/>' +
        '<rect x="142" y="114" width="18" height="18" rx="4" fill="#ef4444" stroke="#2d2926" stroke-width="3"/>' +
        '<path d="M160 118 q6 0 6 5 t-6 5" fill="none" stroke="#2d2926" stroke-width="3"/>'
    ),
    wrap(
      'Bär mit Buch',
      '<ellipse cx="124" cy="124" rx="25" ry="25" fill="#8d5b4c" stroke="#2d2926" stroke-width="3.5"/>' +
        '<circle cx="107" cy="74" r="7" fill="#8d5b4c" stroke="#2d2926" stroke-width="3.5"/>' +
        '<circle cx="141" cy="74" r="7" fill="#8d5b4c" stroke="#2d2926" stroke-width="3.5"/>' +
        '<circle cx="124" cy="90" r="20" fill="#8d5b4c" stroke="#2d2926" stroke-width="3.5"/>' +
        '<ellipse cx="124" cy="96" rx="9" ry="7" fill="#d7b49e"/>' +
        '<ellipse cx="124" cy="93" rx="3.5" ry="2.5" fill="#2d2926"/>' +
        '<circle cx="116" cy="85" r="2.8" fill="#2d2926"/>' +
        '<circle cx="132" cy="85" r="2.8" fill="#2d2926"/>' +
        '<rect x="134" y="110" width="26" height="22" rx="3" fill="#60a5fa" stroke="#2d2926" stroke-width="3"/>'
    ),
    wrap(
      'Ente in Gedanken',
      '<ellipse cx="124" cy="125" rx="23" ry="24" fill="#fde047" stroke="#2d2926" stroke-width="3.5"/>' +
        '<circle cx="124" cy="88" r="19" fill="#fde047" stroke="#2d2926" stroke-width="3.5"/>' +
        '<circle cx="117" cy="84" r="3" fill="#2d2926"/>' +
        '<circle cx="131" cy="84" r="3" fill="#2d2926"/>' +
        '<ellipse cx="124" cy="94" rx="10" ry="5" fill="#fb923c" stroke="#2d2926" stroke-width="3"/>' +
        '<circle cx="160" cy="70" r="6" fill="#ffffff" stroke="#2d2926" stroke-width="2.5"/>' +
        '<circle cx="170" cy="54" r="10" fill="#ffffff" stroke="#2d2926" stroke-width="2.5"/>'
    ),
    wrap(
      'Fuchs auf Pause',
      '<path d="M96 138 q-22 -10 -16 -28 q10 6 20 18 z" fill="#ea580c" stroke="#2d2926" stroke-width="3.5"/>' +
        '<ellipse cx="124" cy="125" rx="22" ry="24" fill="#ea580c" stroke="#2d2926" stroke-width="3.5"/>' +
        '<polygon points="105,86 110,62 122,78" fill="#ea580c" stroke="#2d2926" stroke-width="3.5"/>' +
        '<polygon points="143,86 138,62 126,78" fill="#ea580c" stroke="#2d2926" stroke-width="3.5"/>' +
        '<circle cx="124" cy="90" r="19" fill="#ea580c" stroke="#2d2926" stroke-width="3.5"/>' +
        '<ellipse cx="116" cy="95" rx="8" ry="6" fill="#ffffff"/>' +
        '<ellipse cx="132" cy="95" rx="8" ry="6" fill="#ffffff"/>' +
        '<circle cx="117" cy="87" r="2.8" fill="#2d2926"/>' +
        '<circle cx="131" cy="87" r="2.8" fill="#2d2926"/>' +
        '<circle cx="124" cy="94" r="3" fill="#2d2926"/>'
    ),
    wrap(
      'Eule bei Nacht',
      '<ellipse cx="124" cy="120" rx="24" ry="28" fill="#7c6a58" stroke="#2d2926" stroke-width="3.5"/>' +
        '<ellipse cx="124" cy="126" rx="14" ry="18" fill="#e5d5c3"/>' +
        '<circle cx="115" cy="86" r="10" fill="#fef3c7" stroke="#2d2926" stroke-width="3"/>' +
        '<circle cx="133" cy="86" r="10" fill="#fef3c7" stroke="#2d2926" stroke-width="3"/>' +
        '<circle cx="115" cy="86" r="3.5" fill="#2d2926"/>' +
        '<circle cx="133" cy="86" r="3.5" fill="#2d2926"/>' +
        '<polygon points="120,92 128,92 124,99" fill="#f59e0b" stroke="#2d2926" stroke-width="2.5"/>'
    ),
    wrap(
      'Panda mit Bambus',
      '<ellipse cx="124" cy="125" rx="24" ry="24" fill="#ffffff" stroke="#2d2926" stroke-width="3.5"/>' +
        '<circle cx="106" cy="74" r="7" fill="#2d2926"/>' +
        '<circle cx="142" cy="74" r="7" fill="#2d2926"/>' +
        '<circle cx="124" cy="90" r="20" fill="#ffffff" stroke="#2d2926" stroke-width="3.5"/>' +
        '<ellipse cx="115" cy="88" rx="6" ry="7" fill="#2d2926"/>' +
        '<ellipse cx="133" cy="88" rx="6" ry="7" fill="#2d2926"/>' +
        '<circle cx="115" cy="87" r="2" fill="#ffffff"/>' +
        '<circle cx="133" cy="87" r="2" fill="#ffffff"/>' +
        '<ellipse cx="124" cy="95" rx="3.5" ry="2.5" fill="#2d2926"/>' +
        '<line x1="154" y1="84" x2="150" y2="142" stroke="#16a34a" stroke-width="5" stroke-linecap="round"/>'
    ),
    wrap(
      'Waschbär mit Klopapier',
      '<ellipse cx="124" cy="125" rx="23" ry="24" fill="#9ca3af" stroke="#2d2926" stroke-width="3.5"/>' +
        '<polygon points="106,86 112,66 122,78" fill="#6b7280" stroke="#2d2926" stroke-width="3.5"/>' +
        '<polygon points="142,86 136,66 126,78" fill="#6b7280" stroke="#2d2926" stroke-width="3.5"/>' +
        '<circle cx="124" cy="90" r="19" fill="#d1d5db" stroke="#2d2926" stroke-width="3.5"/>' +
        '<ellipse cx="116" cy="88" rx="6" ry="5" fill="#374151"/>' +
        '<ellipse cx="132" cy="88" rx="6" ry="5" fill="#374151"/>' +
        '<circle cx="116" cy="88" r="2" fill="#ffffff"/>' +
        '<circle cx="132" cy="88" r="2" fill="#ffffff"/>' +
        '<rect x="144" y="112" width="20" height="22" rx="4" fill="#ffffff" stroke="#2d2926" stroke-width="3"/>' +
        '<ellipse cx="154" cy="112" rx="10" ry="3.5" fill="#e5e7eb" stroke="#2d2926" stroke-width="2.5"/>'
    )
  ];
})();
