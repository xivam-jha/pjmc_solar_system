/**
 * PJMC Student Brand Identity & Configuration
 * Master Brand: PJMC STUDENT
 * Institute: PAWAN JHA MATHEMATICS CLASSES
 * Product: PJMC SPACE EXPLORER
 * Spacecraft: PJMC-01
 * Tagline: LEARN • EXPLORE • DISCOVER
 */

export const BRAND = {
  name: 'PJMC STUDENT',
  institute: 'PAWAN JHA MATHEMATICS CLASSES',
  product: 'PJMC SPACE EXPLORER',
  spacecraft: 'PJMC-01',
  shortBrand: 'PJMC',
  tagline: 'LEARN • EXPLORE • DISCOVER',
  taglineHi: 'सीखें • खोजें • समझें',

  // Educational Mission statement
  aboutTitle: 'PJMC STUDENT',
  aboutSubtitle: 'PAWAN JHA MATHEMATICS CLASSES',
  aboutDesc:
    'PJMC Student is an educational platform designed to support students through interactive learning experiences and digital study resources. This Space Explorer experience introduces students to planets, moons, orbital motion and the Solar System through interactive 3D visualization.',
  aboutDescHi:
    'PJMC Student एक शैक्षणिक मंच है जिसे विद्यार्थियों को संवादात्मक शिक्षण अनुभवों और डिजिटल अध्ययन संसाधनों के माध्यम से सशक्त बनाने के लिए तैयार किया गया है। यह स्पेस एक्सप्लोरर संवादात्मक 3D विज़ुअलाइज़ेशन के माध्यम से सौरमंडल, ग्रहों, चंद्रमाओं और कक्षीय गति का परिचय देता है।',

  // Colors
  colors: {
    bg: '#050B18',
    panel: '#0B1630',
    cyan: '#48D9FF',
    blue: '#397BFF',
    gold: '#FFC36B',
    white: '#F5FAFF',
    dimText: '#8fa7be',
  },
};

// Shared by the DOM, flight decals, photo exports and the certificate canvas.
// Relative to the app document so Pages subpaths and offline builds work.
export const logoUrl = './pjmc-logo.png';
export function getMonogramSvg(size = 36, extraClass = '') {
  return `<img class="pjmc-brand-logo ${extraClass}" width="${size}" height="${size}" src="${logoUrl}" alt="PJMC">`;
}

let image;
export function brandImage() {
  if (!image && typeof Image !== 'undefined') {
    image = new Image();
    image.src = logoUrl;
  }
  return image;
}

export function labHeader() {
  return `<span class="lab-sign">${getMonogramSvg(23)} PJMC SCIENCE LAB</span>`;
}

/**
 * Full Horizontal Brand Header Logo (Monogram + Text block)
 */
export function getFullBrandHeaderSvg(height = 36) {
  return `
    <div class="pjmc-full-brand-badge">
      ${getMonogramSvg(height, 'pjmc-header-monogram')}
      <div class="pjmc-brand-text-block">
        <div class="pjmc-brand-row-top">
          <span class="pjmc-brand-primary">PJMC STUDENT</span>
          <span class="pjmc-brand-pill">SPACE EXPLORER</span>
        </div>
        <div class="pjmc-brand-sub">PAWAN JHA MATHEMATICS CLASSES</div>
      </div>
    </div>
  `.trim();
}

export function getFaviconDataUri() { return logoUrl; }
