import { BRAND, brandImage, getMonogramSvg } from '../config/brand.js';
import { brandDialog } from '../ui/brandDialog.js';
import { language, word, flightNames, bodyName } from '../science/language.js';
import { missions } from '../science/catalog.js';

const t = (...words) => word(language(), ...words);
const title = id => t(...(missions[id] || flightNames[id]));
const date = time => new Date(time).toLocaleDateString(language() + '-IN',
  { year:'numeric', month:'short', day:'numeric' });
const medalName = medal => ({
  Gold: t('Gold','स्वर्ण','स्वर्ण'), Silver: t('Silver','रजत','रजत'),
  Bronze: t('Bronze','कांस्य','कांस्य'),
})[medal];
function node(tag, value, className) {
  const el = document.createElement(tag);
  if (value) el.textContent = value;
  if (className) el.className = className;
  return el;
}
function stampLogo(ctx, x, y, size) {
  const image = brandImage();
  if (image?.naturalWidth) ctx.drawImage(image, x, y, size, size);
}

// Only paint onto the detached JPEG canvas, never the game renderer.
export function signPhoto(canvas, progress) {
  const ctx = canvas.getContext('2d');
  const { name, passport } = progress.data;
  const y = canvas.height - 46;
  ctx.save();
  const fade = ctx.createLinearGradient(0,y-12,0,canvas.height);
  fade.addColorStop(0,'#07132500');
  fade.addColorStop(1,'#071325f5');
  ctx.fillStyle = fade;
  ctx.fillRect(0,y-12,canvas.width,58);
  stampLogo(ctx,10,y+5,34);
  ctx.shadowColor = '#04101f';
  ctx.shadowBlur = 4;
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 13px system-ui';
  ctx.fillText(BRAND.product,50,y+21);
  ctx.font = '11px system-ui';
  ctx.fillText(date(Date.now()),50,y+36);
  if (passport.signPhotos) {
    ctx.textAlign = 'right';
    ctx.fillText(name,canvas.width-14,y+28,220);
  }
  ctx.restore();
}

function drawCertificate(canvas, progress, id, card) {
  const c = canvas.getContext('2d');
  const science = Object.hasOwn(missions, id);
  const ink = '#142b4b', blue = '#26569e', gold = '#936118';
  const wash = c.createLinearGradient(0,0,1200,820);
  wash.addColorStop(0,'#eef4ff'); wash.addColorStop(.5,'#fffdf8'); wash.addColorStop(1,'#eaf1ff');
  c.fillStyle = wash; c.fillRect(0,0,1200,820);
  c.strokeStyle = ink; c.lineWidth = 12; c.strokeRect(15,15,1170,790);
  c.strokeStyle = '#bc9852'; c.lineWidth = 2; c.strokeRect(36,36,1128,748);
  // Fine orbital engraving, kept outside the name and award lines.
  for (const x of [190,1010]) {
    c.save(); c.translate(x,157); c.rotate(x < 600 ? -.42 : .42);
    c.strokeStyle = '#91afd780';
    for (let i=0; i<4; i++) {
      c.beginPath(); c.ellipse(0,0,62+23*i,24+10*i,0,0,Math.PI*2); c.stroke();
    }
    c.fillStyle = '#bc9852'; c.beginPath(); c.arc(108,0,8,0,Math.PI*2); c.fill();
    c.restore();
  }
  const line = (str,y,size,color=ink,weight=600) => {
    c.textAlign = 'center'; c.fillStyle = color;
    c.font = weight+' '+size+'px system-ui, sans-serif';
    c.fillText(str,600,y,1040);
  };
  stampLogo(c,546,55,108);
  line('PJMC SPACE ACADEMY',202,30,blue,800);
  line(t('Certificate of Achievement','उपलब्धि प्रमाणपत्र','उपलब्धि प्रमाणपत्र'),292,62,ink,750);
  line(t('Awarded to','प्राप्तकर्ता','प्राप्तकर्ता'),350,26,blue);
  line(progress.data.name,431,66,ink,750);
  c.fillStyle = '#bc9852'; c.fillRect(240,458,720,2);
  line(t('For completing the learning mission','शैक्षणिक मिशन पूरा करने के लिए','शैक्षणिक अभियान पूरा करबाक लेल'),512,28,ink,500);
  line(title(id),580,45,blue,750);
  const award = science ? 'PJMC SCIENCE LAB  ✓' :
    '★  ★  ★' + (card.medal ? '   ·   '+medalName(card.medal) : '');
  line(award,642,32,gold);
  line(date(card.date)+'     •     PJMC-'+card.code,704,23,ink);
  line(BRAND.institute+'    /    '+BRAND.product,751,18,blue,700);
}

export function certificateButton(progress, id) {
  const label = t('Certificate','प्रमाणपत्र','प्रमाणपत्र');
  const button = node('button', label, 'certificate-btn');
  button.type = 'button';
  button.onclick = () => {
    const card = progress.certificate(id);
    if (!card) return;
    const dialog = brandDialog(label);
    const preview = node('canvas');
    preview.width = 1200; preview.height = 820;
    preview.setAttribute('role','img');
    preview.ariaLabel = [label,progress.data.name,title(id),date(card.date),'PJMC-'+card.code].join(' · ');
    const actions = node('div',null,'export-actions');
    const download = node('a', t('Download PNG','PNG डाउनलोड करें','PNG डाउनलोड करू'));
    const share = node('button', t('Share','साझा करें','साझा करू'));
    const notice = node('p');
    notice.setAttribute('role','status');
    const filename = 'PJMC-'+card.code+'.png';
    download.download = filename;
    dialog.append(preview,actions,notice);
    dialog.showModal();
    // Prepare the file before the share gesture so mobile browsers retain activation.
    function ready() {
      if (!dialog.open) return;
      drawCertificate(preview,progress,id,card);
      download.href = preview.toDataURL('image/png');
      actions.append(download);
      if (!navigator.share || !navigator.canShare || typeof File === 'undefined') return;
      preview.toBlob(blob => {
        if (!blob || !dialog.open) return;
        const data = {files:[new File([blob], filename, {type:'image/png'})]};
        if (!navigator.canShare(data)) return;
        share.onclick = async () => {
          try { await navigator.share(data); }
          catch (error) {
            if (error.name !== 'AbortError') notice.textContent = t('Download the PNG to share it.','साझा करने के लिए PNG डाउनलोड करें।','साझा करबाक लेल PNG डाउनलोड करू।');
          }
        };
        actions.append(share);
      },'image/png');
    }
    const logo = brandImage();
    if (logo.complete) ready();
    else logo.decode().then(ready,ready);
  };
  return button;
}

const bodies = {
  sun: ['Sun','सूर्य','सूर्य'], moon: ['Moon','चंद्रमा','चान'], pluto: ['Pluto','प्लूटो','प्लूटो'],
  phobos: ['Phobos','फ़ोबोस','फोबोस'], deimos: ['Deimos','डीमोस','डीमोस'],
  europa: ['Europa','यूरोपा','यूरोपा'], io: ['Io','आयो','आयो'], ganymede: ['Ganymede','गैनीमीड','गैनीमीड'],
  callisto: ['Callisto','कैलिस्टो','कैलिस्टो'], titan: ['Titan','टाइटन','टाइटन'],
  triton: ['Triton','ट्राइटन','ट्राइटन'], charon: ['Charon','कैरन','कैरन'],
};

export function renderPassport(root, progress, onLunarBase) {
  // Persist a new pilot ID even if the first visit is only to view the passport.
  if (!progress.passportSaved) progress.save();
  const {passport, name, badges, flights, science, photos} = progress.data;
  const page = root.querySelector('.passport-page');
  const heading = t('Space Passport','अंतरिक्ष पासपोर्ट','अन्तरिक्ष पासपोर्ट');
  const close = root.querySelector('.passport-close');
  close.ariaLabel = t('Close','बंद करें','बन्द करू');
  root.querySelector('h2').textContent = heading;
  const pilot = node('section',null,'pilot-card');
  pilot.innerHTML = getMonogramSvg(56);
  const person = node('div');
  person.append(node('strong',name),node('small','PJMC · '+passport.pilot.slice(0,10)));
  pilot.append(person,node('b',progress.stars+' ★'));
  const stamps = node('section',null,'passport-stamps');
  const completed = [...Object.keys(badges), ...Object.keys(science)];
  for (const id of completed) {
    const stamp = node('article');
    const record = flights[id];
    const detail = [science[id] ? 'PJMC SCIENCE LAB ✓' : '★ ★ ★'];
    if (record?.last) detail.push(medalName(record.last.medal));
    if (record?.best) detail.push(t('Best','सर्वश्रेष्ठ','सर्वश्रेष्ठ')+' '+record.best.seconds+' s');
    stamp.append(node('strong',title(id)), node('small',detail.join(' · ')),certificateButton(progress,id));
    if (id === 'mission_01' && onLunarBase) {
      const base = node('button',t('My lunar base · 3D','मेरा चंद्र बेस · 3D','हमर चन्द्र बेस · 3D'),'visit-base pjmc-btn-secondary');
      base.type = 'button';
      base.onclick = onLunarBase;
      stamp.append(base);
    }
    stamps.append(stamp);
  }
  if (!completed.length) stamps.append(node('p',t('Complete a mission to earn your first stamp.','पहली मुहर के लिए एक मिशन पूरा करें।','पहिल मुहर लेल एकटा अभियान पूरा करू।')));
  const log = node('section',null,'passport-log');
  for (const [id, time] of Object.entries(passport.visits).sort((a,b)=>b[1]-a[1])) {
    const label = bodyName(language(),id) || (Object.hasOwn(bodies,id) && t(...bodies[id]));
    if (label) log.append(node('span',label+' · '+date(time)));
  }
  if (!log.childElementCount) log.append(node('p',t('Select a planet to record a visit.','ग्रह चुनने पर उसकी यात्रा यहाँ दर्ज होगी।','ग्रह चुनलापर यात्रा एतय दर्ज होयत।')));
  const opt = node('label'), checkbox = node('input');
  checkbox.type = 'checkbox'; checkbox.checked = passport.signPhotos;
  opt.append(checkbox,t('Add my name to new photos','नई फ़ोटो पर मेरा नाम लिखें','नव फोटो पर हमर नाम लिखू'));
  const notice = node('small');
  notice.setAttribute('role','status');
  checkbox.onchange = () => {
    passport.signPhotos = checkbox.checked;
    notice.textContent = progress.save() ? '' : t('This session only','केवल इस सत्र के लिए','एहि सत्र धरि');
  };
  const gallery = node('section',null,'student-photos');
  for (const photo of [...photos].reverse()) {
    const figure = node('figure'), image = node('img'), link = node('a');
    image.src = link.href = photo.image; image.alt = photo.title;
    link.download = 'PJMC-space-'+(gallery.childElementCount+1)+'.jpg';
    link.append(image,node('figcaption','↓ '+photo.title));
    figure.append(link); gallery.append(figure);
  }
  const guide = node('details');
  guide.append(node('summary',t('Medal rules','पदक के नियम','पदकक नियम')),
    node('p',t('Gold for a clean flight. Silver for up to 40 damage and two mistakes. A checkpoint retry earns Bronze and does not count toward your best time.',
      'बिना नुकसान और गलती के स्वर्ण, 40 तक नुकसान और दो तक गलतियों पर रजत। चेकपॉइंट से दोबारा शुरू करने पर कांस्य मिलता है और समय रिकॉर्ड में नहीं जुड़ता।',
      'बिना क्षति आ गलतीक स्वर्ण, 40 धरि क्षति आ दू धरि गलती पर रजत। चेकपॉइंट सँ फेर शुरू कएलापर कांस्य भेटैत अछि आ समय रिकॉर्डमे नहि जुड़ैत अछि।')));
  page.replaceChildren(pilot,node('h3', t('Mission stamps','मिशन की मुहरें','अभियानक मुहर')),stamps,guide,
    node('h3',t('First visits','पहली यात्राएँ','पहिल यात्रा')),log,
    node('h3',t('Photos · Last 8 on this device','फ़ोटो · इस डिवाइस की पिछली 8','फोटो · एहि डिवाइसक पछिला 8')),opt,notice,gallery,
    node('h3',t('Jet colours','जेट के रंग','जेटक रंग')));
}
