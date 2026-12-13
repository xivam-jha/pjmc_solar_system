import { getAuthenticatedStudent, requestStudentRecords } from './StudentAuth.js';
import { CHALLENGE_LESSONS } from './ChallengeCatalog.js';
import { MISSIONS } from './Missions.js';
import { FLIGHT_SKINS, cleanFlightRecord } from './FlightRewards.js';
import { missions as scienceMissions } from '../science/catalog.js';
const STORAGE_KEY = 'pjmc_space_pilot_v1';
export const LESSONS = {
  mission_01: {
    fact: 'चाँद पृथ्वी का प्राकृतिक उपग्रह है। वह पृथ्वी की परिक्रमा करता है।',
    question: 'चाँद किसकी परिक्रमा करता है?', answers: ['पृथ्वी', 'मंगल', 'शनि'], correct: 0,
    source: 'https://science.nasa.gov/moon/facts/',
  },
  mission_02: {
    fact: 'मंगल की मिट्टी में लोहे वाले खनिजों पर जंग लगने से वह लाल दिखाई देता है।',
    question: 'मंगल के लाल रंग की वजह क्या है?', answers: ['लाल पानी', 'लोहे के खनिजों पर जंग', 'पेड़'], correct: 1,
    source: 'https://science.nasa.gov/mars/facts/',
  },
  mission_03: {
    fact: 'शनि के छल्ले मुख्यतः बर्फ के टुकड़ों, चट्टानों और धूल से बने हैं।',
    question: 'शनि के छल्लों में मुख्यतः क्या है?', answers: ['आग', 'बर्फ के टुकड़े', 'बादल'], correct: 1,
    source: 'https://science.nasa.gov/saturn/facts/',
  },
  mission_04: {
    fact: 'बृहस्पति का Great Red Spot एक विशाल तूफ़ान है।',
    question: 'Great Red Spot क्या है?', answers: ['पहाड़', 'झील', 'विशाल तूफ़ान'], correct: 2,
    source: 'https://science.nasa.gov/jupiter/facts/',
  },
  ...CHALLENGE_LESSONS,
};

// The passport is a device-local souvenir. Never use an account ID on a card.
function serial() {
  const bytes = new Uint8Array(8);
  if (globalThis.crypto?.getRandomValues) globalThis.crypto.getRandomValues(bytes);
  else for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
  return Array.from(bytes, n => n.toString(16).padStart(2, '0')).join('').toUpperCase();
}

const validSerial = value => typeof value === 'string' && /^[0-9A-F]{16}$/.test(value);
const validDate = value => Number.isSafeInteger(value) && value > 0 && value <= 8640000000000000;
function restorePassport(saved) {
  const visits = {};
  for (const [id, when] of Object.entries(saved?.visits || {}).slice(0, 40)) {
    if (/^[a-z]{2,16}$/.test(id) && validDate(when)) visits[id] = when;
  }
  const issued = {};
  for (const id of [...Object.keys(LESSONS), ...Object.keys(scienceMissions)]) {
    const card = saved?.issued?.[id];
    if (validSerial(card?.code) && validDate(card.date)) {
      issued[id] = { code: card.code, date: card.date,
        medal: ['Gold','Silver','Bronze'].includes(card.medal) ? card.medal : null };
    }
  }
  return { pilot: validSerial(saved?.pilot) ? saved.pilot : serial(),
    signPhotos: saved?.signPhotos === true, visits, issued };
}

export class StudentProgress {
  constructor() {
    this.student = getAuthenticatedStudent();
    this.storageKey = this.student ? `${STORAGE_KEY}:student:${this.student.id}` : STORAGE_KEY;
    this.data = { name: 'Pilot', badges: {}, pending: {}, photos: [], color: '#e8ecf1', skin: null, trainingSeen: false, trainingDone: false, flights: {}, science: {}, passport: restorePassport() };
    try {
      const saved = JSON.parse(localStorage.getItem(this.storageKey));
      if (saved && typeof saved === 'object') {
        this.data.passport = restorePassport(saved.passport);
        this.passportSaved = validSerial(saved.passport?.pilot);
        this.data.name = typeof saved.name === 'string' ? saved.name.slice(0, 24) : 'Pilot';
        this.data.badges = Object.fromEntries(Object.keys(LESSONS).filter(id => saved.badges?.[id]).map(id => [id, true]));
        this.data.pending = Object.fromEntries(Object.keys(LESSONS).filter(id => saved.pending?.[id]).map(id => [id, true]));
        this.data.photos = Array.isArray(saved.photos) ? saved.photos.filter(p => typeof p?.image === 'string' && p.image.startsWith('data:image/jpeg;base64,') && typeof p.title === 'string').slice(-8) : [];
        if (['#e8ecf1', '#f4b942', '#ad8cff'].includes(saved.color)) this.data.color = saved.color;
        for (const id of Object.keys(scienceMissions)) {
          if (saved.science?.[id] === true) this.data.science[id] = true;
        }
        this.data.trainingSeen = saved.trainingSeen === true;
        this.data.trainingDone = saved.trainingDone === true;
        if (FLIGHT_SKINS.some(s => s.id === saved.skin && this.data.badges[s.mission])) this.data.skin = saved.skin;
        for (const id of Object.keys(LESSONS)) {
          const last = cleanFlightRecord(saved.flights?.[id]?.last);
          const best = cleanFlightRecord(saved.flights?.[id]?.best);
          if (last || best) this.data.flights[id] = { last, best: best?.retries === 0 ? best : null };
        }
      }
    } catch { /* A fresh profile also works when storage is unavailable. */ }
    if (this.student) {
      if (this.data.name !== this.student.name) this.data.passport.signPhotos = false;
      this.data.name = this.student.name;
      this.syncOnline();
    }
  }
  visit(id) {
    if (!/^[a-z]{2,16}$/.test(id)) return;
    const visits = this.data.passport.visits;
    if (Object.hasOwn(visits, id)) return;
    visits[id] = Date.now();
    this.save();
  }

  // Unlock only after a verified lesson answer or a science success. Profiles
  // predating the passport get their issue date when the card is first opened.
  certificate(id, persist = true) {
    const flight = Object.hasOwn(LESSONS, id) && this.data.badges[id] === true;
    if (!flight && !(Object.hasOwn(scienceMissions, id) && this.data.science[id] === true)) return null;
    const { issued } = this.data.passport;
    if (!issued[id]) {
      issued[id] = { code: serial(), date: Date.now(),
        medal: flight ? this.data.flights[id]?.last?.medal || null : null };
      if (persist) this.save();
    }
    return issued[id];
  }
  get stars() { return Object.keys(this.data.badges).length * 3; }
  get skin() { return FLIGHT_SKINS.find(s => s.id === this.data.skin && this.data.badges[s.mission]) || null; }
  selectSkin(id) {
    const skin = FLIGHT_SKINS.find(s => s.id === id);
    if (!skin || !this.data.badges[skin.mission]) return false;
    this.data.skin = id; this.save(); return true;
  }
  recordFlight(id, value) {
    const last = cleanFlightRecord(value);
    if (!LESSONS[id] || !last) return null;
    const previous = this.data.flights[id]?.best || null;
    const personalBest = last.retries === 0 && (!previous || last.seconds < previous.seconds);
    this.data.flights[id] = { last, best: personalBest ? last : previous };
    const saved = this.save();
    return { ...last, personalBest, saved };
  }
  completeScience(id) {
    if (!Object.hasOwn(scienceMissions,id)) return false;
    this.data.science[id] = true;
    this.certificate(id, false);
    return this.save();
  }
  finishTraining(completed = true) {
    this.data.trainingSeen = true;
    this.data.trainingDone ||= completed;
    this.save();
  }
  save() {
    try {
      localStorage.setItem(this.storageKey, JSON.stringify(this.data));
      this.passportSaved = true;
      return true;
    }
    catch { return false; }
  }
  award(id) {
    if (Object.hasOwn(LESSONS, id)) {
      this.data.badges[id] = true;
      this.certificate(id, false);
      if (this.student) this.data.pending[id] = true;
    }
    const saved = this.save();
    if (this.student) this.syncOnline();
    return saved;
  }
  syncOnline() {
    if (!this.student) return Promise.resolve(false);
    if (this.syncing) { this.syncAgain = true; return this.syncing; }
    this.syncing = (async () => {
      let success = false;
      do {
        this.syncAgain = false;
        try {
          const result = await requestStudentRecords('load');
          for (const id of result.badges || []) if (LESSONS[id]) {
            this.data.badges[id] = true;
            delete this.data.pending[id];
          }
          for (const id of Object.keys(LESSONS)) {
            if (!this.data.pending[id]) continue;
            await requestStudentRecords('award', { mission: id, answer: LESSONS[id].correct });
            delete this.data.pending[id];
            this.save();
          }
          this.save();
          success = true;
        } catch { success = false; } // Preserve pending awards for retry/reload.
      } while (this.syncAgain);
      return success;
    })().finally(() => { this.syncing = null; });
    return this.syncing;
  }
  unlocked(idOrIndex) {
    const mission = typeof idOrIndex === 'number' ? MISSIONS[idOrIndex] : MISSIONS.find(m => m.id === idOrIndex);
    return Boolean(mission && (!mission.requires || this.data.badges[mission.requires]));
  }
  addPhoto(image, title) {
    const previous = this.data.photos;
    this.data.photos = [...previous, { image, title, date: new Date().toISOString() }].slice(-8);
    if (this.save()) return true;
    this.data.photos = previous;
    return false;
  }
}
