/*
 * The usual answers and shared boxes of the lab tests.
 *
 * Why: split from a file that had grown past 500 lines (request 363, 2026-12-23),
 *      so one part can change without touching the others.
 * Never: drop "Other": a missing answer must be typeable.
 */
import { type LabField, type LabTest } from './types'

// ===== 2. Words the Laboratory uses on many reports =====
export const POS_NEG = ['Negative', 'Positive']
export const PREGNANCY = ['Negative', 'Positive', 'Faintly positive']
export const HIV = [
  'Non reactive for HIV 1 & 2',
  'Reactive for HIV 1',
  'Reactive for HIV 2',
  'Reactive for HIV 1 & 2',
]
export const REACTIVE = ['Non reactive', 'Reactive']
export const BLOOD_GROUPS = [
  'A Rh D positive',
  'A Rh D negative',
  'B Rh D positive',
  'B Rh D negative',
  'AB Rh D positive',
  'AB Rh D negative',
  'O Rh D positive',
  'O Rh D negative',
]
export const GENOTYPES = ['AA', 'AS', 'AC', 'SS', 'SC', 'CC']
export const MALARIA = [
  'No malaria parasite seen',
  'Trophozoites of P. falciparum seen (+)',
  'Trophozoites of P. falciparum seen (++)',
  'Trophozoites of P. falciparum seen (+++)',
  'Trophozoites of P. falciparum seen (++++)',
]
const DIPSTICK = ['Nil', 'Negative', 'Trace', 'Small', '+', '++', '+++', '++++']
export const PER_HPF = [
  'Nil',
  '0-1/hpf',
  '1-2/hpf',
  '2-3/hpf',
  '3-4/hpf',
  '4-5/hpf',
  '5-10/hpf',
  'Many',
]
const AMOUNT = ['Nil', '+', '++', '+++', 'Many']
export const GROWTH = [
  'No growth after 24 hours of incubation',
  'No growth after 48 hours of incubation',
  'Scanty growth',
  'Moderate growth',
  'Heavy growth',
]
export const ORGANISMS = [
  'Staphylococcus spp',
  'Candida albicans',
  'Proteus spp',
  'E. coli',
  'Klebsiella spp',
  'Pseudomonas spp',
  'Streptococcus spp',
]
const SENSITIVITY = ['3+', '2+', '+', 'R']
// The antibiotics on the Laboratory's sensitivity panel, in its order.
const ANTIBIOTICS = [
  'Ciprofloxacin',
  'Norfloxacin',
  'Gentamicin',
  'Amoxicillin (Amoxil)',
  'Streptomycin',
  'Rifampicin',
  'Erythromycin',
  'Chloramphenicol',
  'Ampiclox',
  'Levofloxacin',
  'Pefloxacin',
]
export const TITRE = ['1/20', '1/40', '1/80', '1/160', '1/320', '1/640']
export const WIDAL_COMMENTS = ['Insignificant titre obtained.', 'Significant titre obtained.']
// The explanation, under its own heading at the top of every Widal result
// (Anthony, 2026-11-16: "add a heading that says significant titre value at
// the top with the explanation followed").
export const WIDAL_NOTE = {
  heading: 'Significant titre value',
  text: 'Titres above 1/160 are considered significant for possible enteric fever and would require stool or blood culture for confirmatory diagnosis.',
}

// The boxes shared by tests.
export const PCV_BOX: LabField = { name: 'PCV', unit: '%', range: 'M 40 to 54, F 36 to 46' }
export const URINALYSIS_BOXES: LabField[] = [
  { name: 'Appearance', choices: ['Clear', 'Slightly turbid', 'Turbid', 'Cloudy'] },
  { name: 'Colour', choices: ['Straw', 'Pale yellow', 'Amber', 'Dark yellow', 'Red', 'Whitish'] },
  { name: 'pH', range: '4.5 to 8.0' },
  { name: 'Specific gravity (S.G)', range: '1.005 to 1.030' },
  { name: 'Protein', choices: DIPSTICK },
  { name: 'Glucose', choices: DIPSTICK },
  { name: 'Ketones', choices: DIPSTICK },
  { name: 'Blood', choices: DIPSTICK },
  { name: 'Bilirubin', choices: DIPSTICK },
  { name: 'Urobilinogen', choices: ['Normal', '+', '++', '+++'] },
  { name: 'Nitrite', choices: POS_NEG },
  { name: 'Leukocytes', choices: DIPSTICK },
  { name: 'Others', choices: ['Nil'] },
]

// The sensitivity panel: one pick per antibiotic, under one heading.
export function sensitivityBoxes(): LabField[] {
  return ANTIBIOTICS.map((name, at) => ({
    name,
    choices: SENSITIVITY,
    heading: at === 0 ? 'Sensitivity' : undefined,
  }))
}

const SEEN = ['Not seen', 'Seen']
const CRYSTALS = ['Nil', 'Calcium oxalate', 'Uric acid', 'Amorphous phosphates', 'Triple phosphate']
const CASTS = ['Nil', 'Hyaline casts', 'Granular casts', 'Red cell casts', 'White cell casts']

// What is looked for under the microscope, by kind of sample.
// vaginal: High vaginal and endocervical swabs. urine: urine. none: blood.
type Microscopy = 'standard' | 'vaginal' | 'urine' | 'none'

function microscopyBoxes(kind: Microscopy): LabField[] {
  if (kind === 'none') return []
  const boxes: LabField[] = [
    { name: 'Pus cells', choices: PER_HPF, heading: 'Microscopy' },
    { name: 'Epithelial cells', choices: PER_HPF },
    { name: 'Red cells', choices: PER_HPF },
    { name: 'Yeast cells', choices: AMOUNT },
  ]
  if (kind === 'vaginal') {
    boxes.push({ name: 'Trichomonas vaginalis', choices: SEEN })
    boxes.push({ name: 'Clue cells', choices: SEEN })
  }
  if (kind === 'urine') {
    boxes.push({ name: 'Casts', choices: CASTS })
    boxes.push({ name: 'Crystals', choices: CRYSTALS })
  }
  return boxes
}

// A culture (M/C/S): microscopy, what grew, and the sensitivity panel.
export function culture(name: string, also: string[] = [], kind: Microscopy = 'standard'): LabTest {
  const growthHeading: LabField = { name: 'Growth', choices: GROWTH, heading: 'Isolation' }
  return {
    name,
    also,
    fields: [
      ...microscopyBoxes(kind),
      growthHeading,
      { name: 'Organism', choices: ORGANISMS },
      { name: 'Second organism', choices: ORGANISMS },
      ...sensitivityBoxes(),
    ],
  }
}

// One value with its unit.
export function single(name: string, unit: string, range?: string, also: string[] = []): LabTest {
  return { name, also, fields: [{ name: 'Result', unit, range }] }
}

// One pick, such as Negative or Positive.
export function screen(name: string, choices: string[], also: string[] = []): LabTest {
  return { name, also, fields: [{ name: 'Result', choices }] }
}

// A scan or a tracing: what was found, and what it means.
export function report(name: string, also: string[] = []): LabTest {
  return { name, also, fields: [{ name: 'Findings' }, { name: 'Conclusion' }] }
}
