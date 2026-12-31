// Every agent and helper gets a random first name the first time it is seen, and keeps it. A name set in Settings wins over this one.
import fs from 'node:fs';
import path from 'node:path';
import { HOME, writeJson } from './config.js';

export const FILE = path.join(HOME, 'names.json'), KEEP = 4000;
export const POOL = [...new Set(
  `Ada Adil Aiko Akira Alba Alma Amara Amina Amir Anika Anton Anya Arash Ari Arlo Arun Asha Astrid Aurora Ayla Aziz Bao Basil Bea Bianca Bilal Björn Bodhi Bruno Callum Carmen Cato Celia Chidi Chiara Cleo Clara Cyrus Dalia Damla Dante Daria Davi Deniz Dev Dina Diya Dmitri Dora Edda Eero Eleni Elif Elio Elsa Emeka Emil Enzo Esme Ewa Ezra Fadi Farah Faye Felix Fen Fergus Finn Fiona Flora Freya Gael Gaia Gita Greta Gus Hana Hanna Haru Hedda Hugo Ibra Ida Idris Ife Ilya Imani Ines Ingrid Iris Isla Ivan Ivy Jaya Jin Joana Jonas Juno Kaan Kai Kaito Kamal Kavya Keiko Kenji Khalid Kian Kira Kofi Laila Lars Leila Lena Leo Lina Linh Livia Lola Lucia Luka Luna Mads Maeve Magnus Mai Malik Manu Mara Marek Marta Mateo Maya Mei Mila Milo Mina Mira Nadia Naomi Nia Nico Nila Nina Noor Nora Nuno Odin Olga Olive Omar Orla Oscar Otis Otto Pablo Paloma Petra Pia Pilar Priya Quinn Rafa Rania Ravi Remy Rhea Rio Rohan Rosa Rumi Sade Sami Sana Selma Sena Siri Sofia Soren Stella Suki Tao Tariq Tara Tessa Theo Tilda Tomas Tove Uma Vera Vikram Viola Wanda Wei Wren Yara Yuki Yusuf Zain Zara Zeno Zoya Zuri`.split(
    ' '
  )
)];
const hash = (s) => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  h ^= h >>> 15;
  return Math.imul(h, 2246822519) >>> 0;
};
const load = (file) => {
  try {
    const j = JSON.parse(fs.readFileSync(file, 'utf8'));
    return j
      && typeof j === 'object'
      && !Array.isArray(j)
      ? Object.entries(j).filter(([, v]) => typeof v === 'string' && v && v.length <= 40)
      : [];
  } catch { return []; }
};

export class Names {
  constructor(file = FILE) {
    this.file = file;
    this.map = new Map(load(file));
    this.used = new Set(this.map.values());
    this.fresh = 0;
  }
  of(id) {
    let n = this.map.get(id);
    if (n) return n;
    const h = hash(id), N = POOL.length;
    for (let round = 0; !n; round++) {
      const tail = round ? ` ${String.fromCharCode(65 + (h + round - 1) % 26)}.${round > 26 ? round : ''}` : '';
      for (let k = 0; k < N && !n; k++) { const t = POOL[(h + k) % N] + tail; if (!this.used.has(t)) n = t; }
    } // every first name taken: start adding a last initial
    this.map.set(id, n);
    this.used.add(n);
    this.fresh++;
    return n;
  }
  // The page and the typed commands can both be running, so whatever is already in the file wins.
  save() {
    if (!this.fresh) return;
    const saved = load(this.file),
      theirs = new Set(saved.map(([, v]) => v)),
      all = new Map(saved),
      mine = [...this.map].filter(([id]) => !all.has(id));
    this.map = all;
    this.used = theirs;
    this.fresh = 0;
    for (const [id, n] of mine) if (!this.used.has(n)) { this.map.set(id, n); this.used.add(n); } else this.of(id);
    if (this.map.size > KEEP) {
      this.map = new Map([...this.map].slice(-KEEP));
      this.used = new Set(this.map.values());
    }
    this.fresh = 0;
    try { writeJson(this.file, Object.fromEntries(this.map)); } catch {}
  }
}
