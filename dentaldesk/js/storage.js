import {
  addDays,
  addMonths,
  generateUID,
  isValidEmail,
  isValidPhone,
  normalizeFlexibleDate,
  setFormattingPreferences,
  timeToMinutes,
  todayISO
} from './utils.js';
import { calculateNextRecallDate, evaluatePatientRecall, RECALL_STATUS } from './recall-engine.js';

const STORAGE_KEY = 'shrikantai_dentaldesk_v2';
const LEGACY_STORAGE_KEY = 'shrikantai_recall_radar_v1';
const PATIENT_DRAFT_KEY = 'shrikantai_recall_radar_patient_draft_v1';
const SCHEMA_VERSION = 2;

export const TREATMENT_TYPES = [
  'Dental cleaning',
  'Scaling & Polishing',
  'Routine Exam & X-Ray',
  'Root canal',
  'Tooth extraction',
  'Dental filling',
  'Crown',
  'Bridge',
  'Implant',
  'Orthodontics',
  'Whitening',
  'Periodontal Maintenance',
  'Pediatric Check-up'
];

export const APPOINTMENT_STATUSES = [
  'Scheduled',
  'Confirmed',
  'Checked in',
  'Completed',
  'Cancelled',
  'No-show'
];

export const PAYMENT_METHODS = ['UPI', 'Cash', 'Card', 'Bank Transfer', 'Insurance / Other'];

export const CONTACT_METHODS = ['WhatsApp', 'Phone Call', 'SMS', 'Email'];
export const PATIENT_STATUSES = ['Active', 'VIP', 'Needs Special Care', 'Inactive'];

export const DEFAULT_TREATMENTS_CATALOGUE = [
  { id: 'TRT-101', name: 'Dental cleaning', category: 'Preventive', defaultFee: 1200, durationMins: 30, description: 'Ultrasonic scaling, stain removal, and polishing.' },
  { id: 'TRT-102', name: 'Routine Exam & X-Ray', category: 'Diagnostic', defaultFee: 800, durationMins: 25, description: 'Comprehensive oral check-up with digital intraoral radiograph.' },
  { id: 'TRT-103', name: 'Dental filling', category: 'Restorative', defaultFee: 1800, durationMins: 40, description: 'Tooth-colored composite restoration.' },
  { id: 'TRT-104', name: 'Root canal', category: 'Endodontics', defaultFee: 5500, durationMins: 60, description: 'Single/multi-visit rotary endodontic therapy and obturation.' },
  { id: 'TRT-105', name: 'Tooth extraction', category: 'Oral Surgery', defaultFee: 1500, durationMins: 30, description: 'Simple or surgical tooth extraction with post-op review.' },
  { id: 'TRT-106', name: 'Crown', category: 'Prosthodontics', defaultFee: 7500, durationMins: 45, description: 'Zirconia or PFM full-coverage dental crown.' },
  { id: 'TRT-107', name: 'Bridge', category: 'Prosthodontics', defaultFee: 18000, durationMins: 60, description: '3-unit fixed dental prosthesis.' },
  { id: 'TRT-108', name: 'Implant', category: 'Implantology', defaultFee: 28000, durationMins: 75, description: 'Titanium dental implant fixture and prosthetic abutment.' },
  { id: 'TRT-109', name: 'Orthodontics', category: 'Orthodontics', defaultFee: 35000, durationMins: 45, description: 'Braces or clear aligner orthodontic adjustment.' },
  { id: 'TRT-110', name: 'Whitening', category: 'Cosmetic', defaultFee: 6500, durationMins: 45, description: 'In-office clinical teeth whitening session.' }
];

export const DEFAULT_TEMPLATES = [
  {
    id: 'tpl-routine',
    language: 'en',
    name: 'English — Standard Dental Recall',
    body: `Hello {patient_name},\n\nIt's time for your {treatment_type} follow-up at {clinic_name}.\n\nRegular dental check-ups help maintain your oral health. Please contact us at {clinic_phone} to schedule your visit with {dentist_name}.\n\nThank you,\n{clinic_name}`
  },
  {
    id: 'tpl-overdue',
    language: 'en',
    name: 'English — Overdue Recall Reminder',
    body: `Hello {patient_name},\n\nWe noticed your {treatment_type} recall was due on {recall_date} at {clinic_name}.\n\nStaying on schedule prevents bigger dental issues later. Reply here or call us at {clinic_phone} to book a convenient slot with {dentist_name}.\n\nWarm regards,\n{clinic_name}`
  },
  {
    id: 'tpl-hindi',
    language: 'hi',
    name: 'Hindi (हिन्दी) — दंत जांच अनुस्मारक',
    body: `नमस्ते {patient_name} जी,\n\n{clinic_name} की ओर से यह आपकी {treatment_type} की नियमित जांच (तारीख: {recall_date}) के लिए याद दिलाने हेतु संदेश है।\n\nसमय पर जांच कराने से दांतों की बड़ी समस्याओं से बचा जा सकता है। {dentist_name} के साथ अपॉइंटमेंट बुक करने के लिए कृपया {clinic_phone} पर कॉल करें या यहाँ उत्तर दें।\n\nधन्यवाद,\n{clinic_name}`
  },
  {
    id: 'tpl-marathi',
    language: 'mr',
    name: 'Marathi (मराठी) — दंत तपासणी स्मरणपत्र',
    body: `नमस्कार {patient_name},\n\n{clinic_name} तर्फे तुमच्या {treatment_type} नियमित दंत तपासणीची (दिनांक: {recall_date}) आठवण करून देत आहोत.\n\nवेळेवर तपासणी केल्यास पुढील त्रास टाळता येतो. {dentist_name} यांच्यासोबत अपॉइंटमेंट घेण्यासाठी कृपया {clinic_phone} वर संपर्क साधा.\n\nधन्यवाद,\n{clinic_name}`
  },
  {
    id: 'tpl-implant',
    language: 'en',
    name: 'English — Implant & Perio Maintenance',
    body: `Hello {patient_name},\n\nThis is a reminder from {clinic_name} for your scheduled {treatment_type} review with {dentist_name}.\n\nRoutine maintenance keeps your restoration healthy long-term. Please call {clinic_phone} to reserve your visit.\n\nThank you,\n{clinic_name}`
  }
];

export function getDefaultSettings() {
  return {
    clinicName: 'ShrikantAI Dental Clinic',
    clinicPhone: '+91 98200 11223',
    clinicEmail: 'care@shrikantaidental.example',
    clinicAddress: 'Suite 304, Pearl Medical Plaza, Pune 411004',
    clinicLogoDataUrl: '',
    defaultCurrency: 'INR',
    dateFormat: 'MMM D, YYYY',
    language: 'en',
    avgRecallTreatmentValue: 1500,
    dentists: [
      { id: 'doc-1', name: 'Dr. Shrikant Deshmukh', specialty: 'Prosthodontics & Implants', phone: '+91 98200 11223' },
      { id: 'doc-2', name: 'Dr. Ananya Kulkarni', specialty: 'Endodontics & Restorative', phone: '+91 98200 44556' },
      { id: 'doc-3', name: 'Dr. Rohan Mehta', specialty: 'Orthodontics & Preventive', phone: '+91 98200 77889' }
    ],
    defaultRecallInterval: '6m',
    theme: 'light',
    activeTemplateId: 'tpl-routine',
    templates: structuredClone(DEFAULT_TEMPLATES)
  };
}

/**
 * Generates realistic demo dataset across all 10 DentalDesk modules.
 * @returns {Record<string, any>}
 */
export function buildDemoDataset() {
  const today = todayISO();
  const settings = getDefaultSettings();

  const demoProfiles = [
    { name: 'Aarav Sharma', phone: '+91 98201 34011', email: 'aarav.sharma@example.com', dob: '1989-04-12', gender: 'Male', address: 'Kothrud, Pune 411038', alerts: '', allergies: 'None reported', treatment: 'Dental cleaning', offsetDays: -19, interval: '6m', dentist: 'Dr. Shrikant Deshmukh', method: 'WhatsApp', status: 'Active', cycle: 'Pending', notes: 'Mild plaque buildup on lower lingual incisors; prefers morning slots.' },
    { name: 'Priya Nair', phone: '+91 98201 34012', email: 'priya.nair@example.com', dob: '1993-08-23', gender: 'Female', address: 'Baner Road, Pune 411045', alerts: '', allergies: 'Penicillin', treatment: 'Root canal', offsetDays: -12, interval: '3m', dentist: 'Dr. Ananya Kulkarni', method: 'Phone Call', status: 'Active', cycle: 'Pending', notes: 'Tooth #36 post-RCT crown assessment needed.' },
    { name: 'Vikram Joshi', phone: '+91 98201 34013', email: 'vikram.joshi@example.com', dob: '1978-11-05', gender: 'Male', address: 'Shivajinagar, Pune 411005', alerts: 'Mild hypertension (controlled)', allergies: 'None reported', treatment: 'Implant', offsetDays: -8, interval: '6m', dentist: 'Dr. Shrikant Deshmukh', method: 'WhatsApp', status: 'VIP', cycle: 'Pending', notes: 'Lower right molar implant torque & peri-implant tissue check.' },
    { name: 'Sneha Patil', phone: '+91 98201 34014', email: 'sneha.patil@example.com', dob: '1996-02-18', gender: 'Female', address: 'Viman Nagar, Pune 411014', alerts: '', allergies: 'Latex sensitivity', treatment: 'Orthodontics', offsetDays: -5, interval: '1m', dentist: 'Dr. Rohan Mehta', method: 'WhatsApp', status: 'Active', cycle: 'Pending', notes: 'Clear aligner refinement check stage 9.' },
    { name: 'Rajesh Verma', phone: '+91 98201 34015', email: 'rajesh.verma@example.com', dob: '1969-07-30', gender: 'Male', address: 'Aundh, Pune 411007', alerts: 'Type 2 Diabetes (monitor healing)', allergies: 'Sulfa drugs', treatment: 'Periodontal Maintenance', offsetDays: -3, interval: '3m', dentist: 'Dr. Shrikant Deshmukh', method: 'Phone Call', status: 'Needs Special Care', cycle: 'Pending', notes: 'Controlled diabetic; deep pocket monitoring quadrant 2.' },
    { name: 'Meera Iyer', phone: '+91 98201 34016', email: 'meera.iyer@example.com', dob: '1984-09-14', gender: 'Female', address: 'Deccan Gymkhana, Pune 411004', alerts: '', allergies: 'None reported', treatment: 'Bridge', offsetDays: -2, interval: '6m', dentist: 'Dr. Shrikant Deshmukh', method: 'WhatsApp', status: 'Active', cycle: 'Pending', notes: 'Zirconia bridge occlusion review.' },
    { name: 'Kabir Malhotra', phone: '+91 98201 34017', email: 'kabir.malhotra@example.com', dob: '2014-05-20', gender: 'Male', address: 'Kalyani Nagar, Pune 411006', alerts: '', allergies: 'None reported', treatment: 'Pediatric Check-up', offsetDays: -1, interval: '6m', dentist: 'Dr. Rohan Mehta', method: 'Phone Call', status: 'Active', cycle: 'Pending', notes: 'Fluoride varnish & molar sealant check; parent prefers Saturday.' },
    { name: 'Neha Deshpande', phone: '+91 98201 34018', email: 'neha.d@example.com', dob: '1991-12-03', gender: 'Female', address: 'Karve Nagar, Pune 411052', alerts: '', allergies: 'None reported', treatment: 'Dental cleaning', offsetDays: 0, interval: '6m', dentist: 'Dr. Ananya Kulkarni', method: 'WhatsApp', status: 'Active', cycle: 'Pending', notes: 'Routine 6-month prophylaxis.' },
    { name: 'Siddharth Rao', phone: '+91 98201 34019', email: 'siddharth.rao@example.com', dob: '1986-06-11', gender: 'Male', address: 'Bavdhan, Pune 411021', alerts: '', allergies: 'None reported', treatment: 'Routine Exam & X-Ray', offsetDays: 0, interval: '12m', dentist: 'Dr. Shrikant Deshmukh', method: 'Email', status: 'Active', cycle: 'Pending', notes: 'Annual bitewing radiographs due.' },
    { name: 'Anjali Kulkarni', phone: '+91 98201 34020', email: 'anjali.k@example.com', dob: '1990-01-27', gender: 'Female', address: 'Erandwane, Pune 411004', alerts: '', allergies: 'Ibuprofen intolerance', treatment: 'Orthodontics', offsetDays: 0, interval: '1m', dentist: 'Dr. Rohan Mehta', method: 'WhatsApp', status: 'Active', cycle: 'Pending', notes: 'Monthly archwire activation.' },
    { name: 'Rohan Banerjee', phone: '+91 98201 34021', email: 'rohan.b@example.com', dob: '1982-03-09', gender: 'Male', address: 'Wakad, Pune 411057', alerts: '', allergies: 'None reported', treatment: 'Dental cleaning', offsetDays: 2, interval: '6m', dentist: 'Dr. Ananya Kulkarni', method: 'WhatsApp', status: 'Active', cycle: 'Pending', notes: 'Sensitivity on upper premolar noted last visit.' },
    { name: 'Kavita Choudhary', phone: '+91 98201 34022', email: 'kavita.c@example.com', dob: '1975-10-16', gender: 'Female', address: 'Pashan, Pune 411008', alerts: '', allergies: 'None reported', treatment: 'Periodontal Maintenance', offsetDays: 3, interval: '3m', dentist: 'Dr. Shrikant Deshmukh', method: 'Phone Call', status: 'Active', cycle: 'Pending', notes: 'Quarterly periodontal maintenance.' },
    { name: 'Aditya Kapoor', phone: '+91 98201 34023', email: 'aditya.kapoor@example.com', dob: '1995-07-07', gender: 'Male', address: 'Magarpatta, Pune 411028', alerts: '', allergies: 'None reported', treatment: 'Root canal', offsetDays: 5, interval: '3m', dentist: 'Dr. Ananya Kulkarni', method: 'WhatsApp', status: 'Active', cycle: 'Pending', notes: 'Periapical healing check radiograph.' },
    { name: 'Divya Menon', phone: '+91 98201 34024', email: 'divya.menon@example.com', dob: '1988-02-28', gender: 'Female', address: 'Koregaon Park, Pune 411001', alerts: '', allergies: 'None reported', treatment: 'Implant', offsetDays: 6, interval: '6m', dentist: 'Dr. Shrikant Deshmukh', method: 'WhatsApp', status: 'VIP', cycle: 'Pending', notes: 'Annual implant hygiene check.' },
    { name: 'Suresh Gowda', phone: '+91 98201 34025', email: 'suresh.gowda@example.com', dob: '1972-09-02', gender: 'Male', address: 'Hadapsar, Pune 411028', alerts: '', allergies: 'None reported', treatment: 'Crown', offsetDays: 7, interval: '6m', dentist: 'Dr. Shrikant Deshmukh', method: 'Phone Call', status: 'Active', cycle: 'Pending', notes: 'Margin integrity review on #46.' },
    { name: 'Tanvi Gokhale', phone: '+91 98201 34026', email: 'tanvi.g@example.com', dob: '1998-11-19', gender: 'Female', address: 'Sadashiv Peth, Pune 411030', alerts: '', allergies: 'None reported', treatment: 'Dental cleaning', offsetDays: -4, interval: '6m', dentist: 'Dr. Ananya Kulkarni', method: 'WhatsApp', status: 'Active', cycle: 'Contacted', notes: 'Spoke on WhatsApp; asked to call back Friday.' },
    { name: 'Nikhil Sinha', phone: '+91 98201 34027', email: 'nikhil.sinha@example.com', dob: '1985-05-15', gender: 'Male', address: 'Hinjewadi, Pune 411057', alerts: '', allergies: 'None reported', treatment: 'Routine Exam & X-Ray', offsetDays: 1, interval: '12m', dentist: 'Dr. Shrikant Deshmukh', method: 'SMS', status: 'Active', cycle: 'Contacted', notes: 'Sent reminder; awaiting confirmation of afternoon slot.' },
    { name: 'Pooja Bhatia', phone: '+91 98201 34028', email: 'pooja.bhatia@example.com', dob: '1992-08-04', gender: 'Female', address: 'Boat Club Road, Pune 411001', alerts: '', allergies: 'None reported', treatment: 'Orthodontics', offsetDays: -6, interval: '1m', dentist: 'Dr. Rohan Mehta', method: 'WhatsApp', status: 'Active', cycle: 'Contacted', notes: 'Travelling out of town until next week.' },
    { name: 'Harish Nambiar', phone: '+91 98201 34029', email: 'harish.n@example.com', dob: '1980-01-12', gender: 'Male', address: 'Model Colony, Pune 411016', alerts: '', allergies: 'None reported', treatment: 'Dental cleaning', offsetDays: 14, interval: '6m', dentist: 'Dr. Ananya Kulkarni', method: 'WhatsApp', status: 'Active', cycle: 'Pending', notes: 'Regular recall patient.' },
    { name: 'Ritu Saxena', phone: '+91 98201 34030', email: 'ritu.saxena@example.com', dob: '1987-03-25', gender: 'Female', address: 'Kharadi, Pune 411014', alerts: '', allergies: 'None reported', treatment: 'Pediatric Check-up', offsetDays: 18, interval: '6m', dentist: 'Dr. Rohan Mehta', method: 'WhatsApp', status: 'Active', cycle: 'Pending', notes: 'Accompanied by daughter Myra.' },
    { name: 'Manish Tiwari', phone: '+91 98201 34031', email: 'manish.t@example.com', dob: '1976-12-21', gender: 'Male', address: 'Sinhagad Road, Pune 411051', alerts: '', allergies: 'None reported', treatment: 'Periodontal Maintenance', offsetDays: 22, interval: '3m', dentist: 'Dr. Shrikant Deshmukh', method: 'Phone Call', status: 'Active', cycle: 'Pending', notes: 'Responsive to quarterly maintenance.' },
    { name: 'Shreya Chatterjee', phone: '+91 98201 34032', email: 'shreya.c@example.com', dob: '1994-06-08', gender: 'Female', address: 'Pimple Saudagar, Pune 411027', alerts: '', allergies: 'None reported', treatment: 'Dental filling', offsetDays: 27, interval: '12m', dentist: 'Dr. Ananya Kulkarni', method: 'Email', status: 'Active', cycle: 'Pending', notes: 'Composite margin check.' },
    { name: 'Deepak Hegde', phone: '+91 98201 34033', email: 'deepak.hegde@example.com', dob: '1983-10-03', gender: 'Male', address: 'Prabhat Road, Pune 411004', alerts: '', allergies: 'None reported', treatment: 'Implant', offsetDays: 35, interval: '6m', dentist: 'Dr. Shrikant Deshmukh', method: 'WhatsApp', status: 'VIP', cycle: 'Pending', notes: 'Two implants upper left; healthy gingiva.' },
    { name: 'Aishwarya Reddy', phone: '+91 98201 34034', email: 'aishwarya.r@example.com', dob: '1997-04-29', gender: 'Female', address: 'NIBM Road, Pune 411048', alerts: '', allergies: 'None reported', treatment: 'Whitening', offsetDays: 42, interval: '6m', dentist: 'Dr. Ananya Kulkarni', method: 'WhatsApp', status: 'Active', cycle: 'Pending', notes: 'Prefers evening appointments after 5 PM.' },
    { name: 'Karan Bedi', phone: '+91 98201 34035', email: 'karan.bedi@example.com', dob: '1981-07-17', gender: 'Male', address: 'Camp, Pune 411001', alerts: '', allergies: 'None reported', treatment: 'Crown', offsetDays: 55, interval: '6m', dentist: 'Dr. Shrikant Deshmukh', method: 'Phone Call', status: 'Active', cycle: 'Pending', notes: 'PFM crown #25 check.' },
    { name: 'Nandini Rao', phone: '+91 98201 34036', email: 'nandini.rao@example.com', dob: '1965-09-29', gender: 'Female', address: 'Law College Road, Pune 411004', alerts: 'Hypertensive — morning appointments preferred', allergies: 'Aspirin sensitivity', treatment: 'Periodontal Maintenance', offsetDays: 64, interval: '3m', dentist: 'Dr. Shrikant Deshmukh', method: 'Phone Call', status: 'Needs Special Care', cycle: 'Pending', notes: 'Hypertensive; morning appointments recommended.' },
    { name: 'Varun Agarwal', phone: '+91 98201 34037', email: 'varun.a@example.com', dob: '1990-11-11', gender: 'Male', address: 'Balewadi, Pune 411045', alerts: '', allergies: 'None reported', treatment: 'Dental cleaning', offsetDays: 150, interval: '6m', dentist: 'Dr. Ananya Kulkarni', method: 'WhatsApp', status: 'Active', cycle: 'Completed', completedDaysAgo: 2, notes: 'Completed recall scaling & polishing cleanly.' },
    { name: 'Ishita Bose', phone: '+91 98201 34038', email: 'ishita.bose@example.com', dob: '1993-02-06', gender: 'Female', address: 'Wanowrie, Pune 411040', alerts: '', allergies: 'None reported', treatment: 'Routine Exam & X-Ray', offsetDays: 170, interval: '6m', dentist: 'Dr. Shrikant Deshmukh', method: 'WhatsApp', status: 'Active', cycle: 'Completed', completedDaysAgo: 4, notes: 'No caries detected; next recall in 6 months.' },
    { name: 'Pranav Sawant', phone: '+91 98201 34039', email: 'pranav.s@example.com', dob: '1987-08-19', gender: 'Male', address: 'Kothrud, Pune 411038', alerts: '', allergies: 'None reported', treatment: 'Root canal', offsetDays: 82, interval: '3m', dentist: 'Dr. Ananya Kulkarni', method: 'Phone Call', status: 'Active', cycle: 'Completed', completedDaysAgo: 7, notes: 'Radiograph shows complete healing.' },
    { name: 'Swati Sengupta', phone: '+91 98201 34040', email: 'swati.s@example.com', dob: '1979-05-01', gender: 'Female', address: 'Koregaon Park, Pune 411001', alerts: '', allergies: 'None reported', treatment: 'Implant', offsetDays: 165, interval: '6m', dentist: 'Dr. Shrikant Deshmukh', method: 'WhatsApp', status: 'VIP', cycle: 'Completed', completedDaysAgo: 10, notes: 'Implant check & hygiene completed.' },
    { name: 'Gaurav Khanna', phone: '+91 98201 34041', email: 'gaurav.k@example.com', dob: '1991-03-14', gender: 'Male', address: 'Baner, Pune 411045', alerts: '', allergies: 'None reported', treatment: 'Orthodontics', offsetDays: 25, interval: '1m', dentist: 'Dr. Rohan Mehta', method: 'WhatsApp', status: 'Active', cycle: 'Completed', completedDaysAgo: 5, notes: 'Aligner tray #11 dispensed.' },
    { name: 'Lakshmi Subramanian', phone: '+91 98201 34042', email: 'lakshmi.s@example.com', dob: '1974-01-22', gender: 'Female', address: 'Aundh, Pune 411007', alerts: '', allergies: 'None reported', treatment: 'Crown', offsetDays: 160, interval: '6m', dentist: 'Dr. Shrikant Deshmukh', method: 'Phone Call', status: 'Active', cycle: 'Completed', completedDaysAgo: 12, notes: 'Occlusion balanced.' },
    { name: 'Yashwant Pawar', phone: '+91 98201 34043', email: 'yashwant.p@example.com', dob: '1986-10-09', gender: 'Male', address: 'Warje, Pune 411058', alerts: '', allergies: 'None reported', treatment: 'Tooth extraction', offsetDays: 155, interval: '6m', dentist: 'Dr. Ananya Kulkarni', method: 'SMS', status: 'Active', cycle: 'Completed', completedDaysAgo: 15, notes: 'Socket healed cleanly.' },
    { name: 'Maya Fernandes', phone: '+91 98201 34044', email: 'maya.f@example.com', dob: '2012-07-24', gender: 'Female', address: 'Camp, Pune 411001', alerts: '', allergies: 'None reported', treatment: 'Pediatric Check-up', offsetDays: 162, interval: '6m', dentist: 'Dr. Rohan Mehta', method: 'WhatsApp', status: 'Active', cycle: 'Completed', completedDaysAgo: 8, notes: 'Sealants intact.' }
  ];

  const patients = demoProfiles.map((p, index) => {
    const id = `PAT-${1001 + index}`;
    const nextRecallDate = addDays(today, p.offsetDays);
    const monthsBack = p.interval === '1m' ? -1 : p.interval === '3m' ? -3 : p.interval === '12m' ? -12 : -6;
    const lastVisitDate = p.cycle === 'Completed'
      ? addDays(today, -(p.completedDaysAgo || 3))
      : addMonths(nextRecallDate, monthsBack);

    const history = [];
    if (p.cycle === 'Contacted') {
      history.push({
        id: `HIST-${100 + index}`,
        date: addDays(today, -1),
        action: 'Contacted',
        channel: p.method,
        outcome: 'Callback Requested',
        note: p.notes
      });
    } else if (p.cycle === 'Completed') {
      history.push({
        id: `HIST-${200 + index}`,
        date: lastVisitDate,
        action: 'Completed',
        channel: 'In Clinic',
        outcome: 'Visit Completed',
        note: p.notes
      });
    }

    return {
      id,
      fullName: p.name,
      mobile: p.phone,
      email: p.email,
      dob: p.dob,
      gender: p.gender,
      address: p.address,
      medicalAlerts: p.alerts,
      allergies: p.allergies,
      treatmentType: p.treatment,
      lastVisitDate,
      nextVisitDate: '',
      nextRecallDate,
      dentistName: p.dentist,
      assignedDentist: p.dentist,
      clinicalNotes: p.notes,
      preferredContactMethod: p.method,
      recallInterval: p.interval,
      customIntervalDays: 90,
      patientStatus: p.status,
      recallCycleState: p.cycle,
      lastContactedAt: p.cycle === 'Contacted' ? addDays(today, -1) : null,
      lastCompletedAt: p.cycle === 'Completed' ? lastVisitDate : null,
      recallHistory: history,
      registrationDate: addDays(today, -(34 - index)),
      createdAt: addDays(today, -(34 - index)),
      isDemo: true
    };
  });

  const appointments = [
    {
      id: 'APT-5001',
      patientId: 'PAT-1008',
      dentistName: 'Dr. Ananya Kulkarni',
      date: today,
      time: '10:00',
      durationMins: 30,
      treatmentType: 'Dental cleaning',
      status: 'Confirmed',
      notes: 'Patient confirmed via WhatsApp yesterday.',
      createdAt: addDays(today, -2)
    },
    {
      id: 'APT-5002',
      patientId: 'PAT-1009',
      dentistName: 'Dr. Shrikant Deshmukh',
      date: today,
      time: '11:30',
      durationMins: 30,
      treatmentType: 'Routine Exam & X-Ray',
      status: 'Checked in',
      notes: 'Annual bitewing X-ray ready.',
      createdAt: addDays(today, -3)
    },
    {
      id: 'APT-5003',
      patientId: 'PAT-1010',
      dentistName: 'Dr. Rohan Mehta',
      date: today,
      time: '16:00',
      durationMins: 45,
      treatmentType: 'Orthodontics',
      status: 'Scheduled',
      notes: 'Archwire change & ligatures.',
      createdAt: addDays(today, -1)
    },
    {
      id: 'APT-5004',
      patientId: 'PAT-1027',
      dentistName: 'Dr. Ananya Kulkarni',
      date: addDays(today, -2),
      time: '11:00',
      durationMins: 30,
      treatmentType: 'Dental cleaning',
      status: 'Completed',
      notes: 'Completed cleanly.',
      createdAt: addDays(today, -5)
    },
    {
      id: 'APT-5005',
      patientId: 'PAT-1011',
      dentistName: 'Dr. Ananya Kulkarni',
      date: addDays(today, 1),
      time: '10:30',
      durationMins: 40,
      treatmentType: 'Dental filling',
      status: 'Confirmed',
      notes: 'Check upper premolar sensitivity.',
      createdAt: today
    },
    {
      id: 'APT-5006',
      patientId: 'PAT-1014',
      dentistName: 'Dr. Shrikant Deshmukh',
      date: addDays(today, 2),
      time: '17:00',
      durationMins: 45,
      treatmentType: 'Implant',
      status: 'Scheduled',
      notes: 'Annual implant review.',
      createdAt: today
    },
    {
      id: 'APT-5007',
      patientId: 'PAT-1004',
      dentistName: 'Dr. Rohan Mehta',
      date: addDays(today, -4),
      time: '15:00',
      durationMins: 30,
      treatmentType: 'Orthodontics',
      status: 'No-show',
      notes: 'Patient got delayed at work; reschedule needed.',
      createdAt: addDays(today, -8)
    }
  ];

  // Mirror confirmed upcoming appointments to patient nextVisitDate
  const p8 = patients.find((p) => p.id === 'PAT-1008');
  if (p8) p8.nextVisitDate = today;
  const p11 = patients.find((p) => p.id === 'PAT-1011');
  if (p11) p11.nextVisitDate = addDays(today, 1);

  const treatmentsCatalogue = structuredClone(DEFAULT_TREATMENTS_CATALOGUE);

  const patientTreatments = [
    { id: 'PT-6001', patientId: 'PAT-1002', toothNumber: '36', treatmentId: 'TRT-104', treatmentName: 'Root canal', dentistName: 'Dr. Ananya Kulkarni', date: addDays(today, -14), fee: 5500, status: 'In Progress', notes: 'Tooth #36 obturated; crown prep pending.' },
    { id: 'PT-6007', patientId: 'PAT-1002', toothNumber: '36', treatmentId: 'TRT-105', treatmentName: 'Crown', dentistName: 'Dr. Ananya Kulkarni', date: addDays(today, 5), fee: 6500, status: 'Planned', notes: 'Proposed full-coverage zirconia crown on #36 post-RCT.' },
    { id: 'PT-6008', patientId: 'PAT-1002', toothNumber: '16', treatmentId: 'TRT-103', treatmentName: 'Filling', dentistName: 'Dr. Ananya Kulkarni', date: addDays(today, -190), fee: 1200, status: 'Completed', notes: 'Existing occlusal composite restoration intact.' },
    { id: 'PT-6009', patientId: 'PAT-1001', toothNumber: '26', treatmentId: 'TRT-105', treatmentName: 'Crown', dentistName: 'Dr. Shrikant Deshmukh', date: addDays(today, -210), fee: 6500, status: 'Completed', notes: 'Existing PFM crown seated with good marginal seal.' },
    { id: 'PT-6010', patientId: 'PAT-1001', toothNumber: '14', treatmentId: 'TRT-103', treatmentName: 'Filling', dentistName: 'Dr. Shrikant Deshmukh', date: addDays(today, 4), fee: 1500, status: 'Planned', notes: 'Proposed composite restoration for mesial caries on #14.' },
    { id: 'PT-6002', patientId: 'PAT-1027', toothNumber: '', treatmentId: 'TRT-101', treatmentName: 'Dental cleaning', dentistName: 'Dr. Ananya Kulkarni', date: addDays(today, -2), fee: 1200, status: 'Completed', notes: 'Full-mouth ultrasonic scaling & polishing.' },
    { id: 'PT-6003', patientId: 'PAT-1028', toothNumber: '', treatmentId: 'TRT-102', treatmentName: 'Routine Exam & X-Ray', dentistName: 'Dr. Shrikant Deshmukh', date: addDays(today, -4), fee: 800, status: 'Completed', notes: 'Bitewings normal.' },
    { id: 'PT-6004', patientId: 'PAT-1030', toothNumber: '46', treatmentId: 'TRT-108', treatmentName: 'Implant', dentistName: 'Dr. Shrikant Deshmukh', date: addDays(today, -10), fee: 28000, status: 'Completed', notes: 'Tooth #46 implant prosthesis review completed.' },
    { id: 'PT-6005', patientId: 'PAT-1006', toothNumber: '24, 25, 26', treatmentId: 'TRT-107', treatmentName: 'Bridge', dentistName: 'Dr. Shrikant Deshmukh', date: addDays(today, -6), fee: 18000, status: 'Completed', notes: '3-unit zirconia bridge cemented on #24-#26.' },
    { id: 'PT-6006', patientId: 'PAT-1024', toothNumber: '', treatmentId: 'TRT-110', treatmentName: 'Whitening', dentistName: 'Dr. Ananya Kulkarni', date: addDays(today, 3), fee: 6500, status: 'Planned', notes: 'Pre-wedding shade enhancement.' }
  ];

  const clinicalRecords = [
    {
      id: 'RX-7001',
      patientId: 'PAT-1002',
      visitDate: addDays(today, -14),
      dentistName: 'Dr. Ananya Kulkarni',
      diagnosis: 'Symptomatic irreversible pulpitis — Tooth #36',
      treatmentNotes: 'Access opening, BMP, and single-visit rotary obturation completed under rubber dam isolation.',
      prescriptionDetails: '1. Tab. Amoxicillin 500mg + Clavulanic Acid 125mg — 1 tab twice daily x 5 days\n2. Tab. Aceclofenac 100mg + Paracetamol 325mg — SOS for pain\n3. Chlorhexidine 0.2% Mouthwash — rinse twice daily',
      followUpRecommendation: 'Review after 14 days for crown preparation.',
      finalized: true,
      finalizedAt: addDays(today, -14),
      confirmedBy: 'Dr. Ananya Kulkarni',
      createdAt: addDays(today, -14)
    },
    {
      id: 'RX-7002',
      patientId: 'PAT-1033',
      visitDate: addDays(today, -15),
      dentistName: 'Dr. Ananya Kulkarni',
      diagnosis: 'Grossly decayed non-restorable molar — Tooth #47',
      treatmentNotes: 'Atraumatic extraction under local anesthesia (2% lignocaine with adrenaline 1:80,000). Hemostasis achieved.',
      prescriptionDetails: '1. Tab. Paracetamol 500mg — 1 tab every 8 hours x 3 days\n2. Warm saline rinses starting 24 hours post-extraction',
      followUpRecommendation: 'Socket healing check after 7 days.',
      finalized: true,
      finalizedAt: addDays(today, -15),
      confirmedBy: 'Dr. Ananya Kulkarni',
      createdAt: addDays(today, -15)
    },
    {
      id: 'RX-7003',
      patientId: 'PAT-1009',
      visitDate: today,
      dentistName: 'Dr. Shrikant Deshmukh',
      diagnosis: 'Mild generalized marginal gingivitis; rule out interproximal caries #15',
      treatmentNotes: 'Annual exam & bitewings scheduled today.',
      prescriptionDetails: 'Pending clinical exam completion — Desensitizing toothpaste advice.',
      followUpRecommendation: '6-month scaling & polishing recall.',
      finalized: false,
      finalizedAt: null,
      confirmedBy: '',
      createdAt: today
    }
  ];

  const invoices = [
    {
      id: 'INV-8001',
      invoiceNumber: 'INV-1001',
      patientId: 'PAT-1027',
      date: addDays(today, -2),
      items: [
        { treatmentId: 'TRT-101', description: 'Dental cleaning (Scaling & Polishing)', qty: 1, unitPrice: 1200 }
      ],
      discount: 0,
      taxRate: 0,
      subtotal: 1200,
      taxAmount: 0,
      total: 1200,
      paidAmount: 1200,
      balance: 0,
      paymentMethod: 'UPI',
      paymentStatus: 'Paid',
      notes: 'Thank you for visiting ShrikantAI Dental Clinic.',
      payments: [{ id: 'PAY-1', date: addDays(today, -2), amount: 1200, method: 'UPI' }]
    },
    {
      id: 'INV-8002',
      invoiceNumber: 'INV-1002',
      patientId: 'PAT-1002',
      date: addDays(today, -14),
      items: [
        { treatmentId: 'TRT-104', description: 'Root canal (#36)', qty: 1, unitPrice: 5500 },
        { treatmentId: 'TRT-102', description: 'Digital X-Ray', qty: 1, unitPrice: 400 }
      ],
      discount: 400,
      taxRate: 0,
      subtotal: 5900,
      taxAmount: 0,
      total: 5500,
      paidAmount: 3000,
      balance: 2500,
      paymentMethod: 'UPI',
      paymentStatus: 'Partial',
      notes: 'Balance ₹2,500 due at crown impression visit.',
      payments: [{ id: 'PAY-2', date: addDays(today, -14), amount: 3000, method: 'UPI' }]
    },
    {
      id: 'INV-8003',
      invoiceNumber: 'INV-1003',
      patientId: 'PAT-1030',
      date: addDays(today, -10),
      items: [
        { treatmentId: 'TRT-108', description: 'Implant maintenance & torque check', qty: 1, unitPrice: 28000 }
      ],
      discount: 1000,
      taxRate: 0,
      subtotal: 28000,
      taxAmount: 0,
      total: 27000,
      paidAmount: 27000,
      balance: 0,
      paymentMethod: 'Card',
      paymentStatus: 'Paid',
      notes: 'Full settlement received.',
      payments: [{ id: 'PAY-3', date: addDays(today, -10), amount: 27000, method: 'Card' }]
    },
    {
      id: 'INV-8004',
      invoiceNumber: 'INV-1004',
      patientId: 'PAT-1006',
      date: addDays(today, -6),
      items: [
        { treatmentId: 'TRT-107', description: '3-unit Zirconia Bridge', qty: 1, unitPrice: 18000 }
      ],
      discount: 0,
      taxRate: 0,
      subtotal: 18000,
      taxAmount: 0,
      total: 18000,
      paidAmount: 0,
      balance: 18000,
      paymentMethod: 'Bank Transfer',
      paymentStatus: 'Pending',
      notes: 'Invoice shared; awaiting NEFT transfer.',
      payments: []
    },
    {
      id: 'INV-8005',
      invoiceNumber: 'INV-1005',
      patientId: 'PAT-1028',
      date: addDays(today, -4),
      items: [
        { treatmentId: 'TRT-102', description: 'Routine Exam & X-Ray', qty: 1, unitPrice: 800 }
      ],
      discount: 0,
      taxRate: 0,
      subtotal: 800,
      taxAmount: 0,
      total: 800,
      paidAmount: 800,
      balance: 0,
      paymentMethod: 'Cash',
      paymentStatus: 'Paid',
      notes: '',
      payments: [{ id: 'PAY-4', date: addDays(today, -4), amount: 800, method: 'Cash' }]
    }
  ];

  const followups = [
    {
      id: 'FU-2001',
      patientId: 'PAT-1001',
      dueDate: addDays(today, -2),
      reason: 'Confirm scaling & polishing slot after missed recall',
      priority: 'High',
      status: 'Pending',
      notes: 'Try calling between 10 AM and 12 PM.',
      createdAt: addDays(today, -5)
    },
    {
      id: 'FU-2002',
      patientId: 'PAT-1002',
      dueDate: addDays(today, -1),
      reason: 'Post-RCT crown radiograph follow-up & balance settlement',
      priority: 'High',
      status: 'Pending',
      notes: 'Remind patient to bring previous X-ray if handy.',
      createdAt: addDays(today, -4)
    },
    {
      id: 'FU-2003',
      patientId: 'PAT-1008',
      dueDate: today,
      reason: 'Send WhatsApp recall reminder for due-today checkup',
      priority: 'Medium',
      status: 'Pending',
      notes: 'Preferred method is WhatsApp.',
      createdAt: addDays(today, -2)
    },
    {
      id: 'FU-2004',
      patientId: 'PAT-1016',
      dueDate: today,
      reason: 'Follow-up call as requested on Friday',
      priority: 'High',
      status: 'Pending',
      notes: 'Patient asked for Saturday morning availability.',
      createdAt: addDays(today, -1)
    },
    {
      id: 'FU-2005',
      patientId: 'PAT-1005',
      dueDate: today,
      reason: 'Check diabetic clearance before deep periodontal cleaning',
      priority: 'High',
      status: 'Pending',
      notes: 'Verify recent HbA1c reading.',
      createdAt: addDays(today, -3)
    },
    {
      id: 'FU-2006',
      patientId: 'PAT-1011',
      dueDate: addDays(today, 2),
      reason: 'Pre-recall reminder for tooth sensitivity check',
      priority: 'Medium',
      status: 'Pending',
      notes: 'Offer desensitizing paste consultation.',
      createdAt: addDays(today, -1)
    },
    {
      id: 'FU-2007',
      patientId: 'PAT-1013',
      dueDate: addDays(today, 4),
      reason: 'Schedule 3-month periapical healing review',
      priority: 'Low',
      status: 'Pending',
      notes: 'Send afternoon slots.',
      createdAt: today
    },
    {
      id: 'FU-2008',
      patientId: 'PAT-1027',
      dueDate: addDays(today, -2),
      reason: 'Post-scaling sensitivity check-in',
      priority: 'Low',
      status: 'Completed',
      notes: 'Patient reported zero discomfort.',
      completedAt: addDays(today, -1),
      createdAt: addDays(today, -4)
    },
    {
      id: 'FU-2009',
      patientId: 'PAT-1028',
      dueDate: addDays(today, -4),
      reason: 'Share digital X-ray summary on email',
      priority: 'Medium',
      status: 'Completed',
      notes: 'Emailed summary and scheduled 6-month recall.',
      completedAt: addDays(today, -3),
      createdAt: addDays(today, -6)
    }
  ];

  const calendarEvents = [
    {
      id: 'EVT-3001',
      title: 'Call back Tanvi Gokhale for Saturday slot',
      date: today,
      time: '11:00',
      type: 'Appointment Reminder',
      patientId: 'PAT-1016',
      notes: 'Confirm 10:30 AM prophylaxis preference.'
    },
    {
      id: 'EVT-3002',
      title: 'Implant review reminder call — Vikram Joshi',
      date: addDays(today, 1),
      time: '15:30',
      type: 'Appointment Reminder',
      patientId: 'PAT-1003',
      notes: 'Check if weekday evening works.'
    }
  ];

  const overdueIds = patients
    .filter((p) => evaluatePatientRecall(p, today).status === RECALL_STATUS.OVERDUE)
    .map((p) => p.id);

  const dueWeekIds = patients
    .filter((p) => {
      const s = evaluatePatientRecall(p, today).status;
      return s === RECALL_STATUS.DUE_TODAY || s === RECALL_STATUS.DUE_SOON;
    })
    .map((p) => p.id);

  const campaigns = [
    {
      id: 'CMP-4001',
      name: 'Overdue Recall Recovery Drive',
      type: 'WhatsApp Outreach',
      segment: 'Overdue patients',
      treatmentFilter: '',
      startDate: addDays(today, -7),
      endDate: addDays(today, 7),
      status: 'Active',
      templateId: 'tpl-overdue',
      patientIds: overdueIds,
      patientStatuses: Object.fromEntries(overdueIds.map((id) => [id, 'Pending'])),
      createdAt: addDays(today, -7)
    },
    {
      id: 'CMP-4002',
      name: 'Weekly Check-up & Hygiene Reminders',
      type: 'WhatsApp & Call Mix',
      segment: 'Due this week',
      treatmentFilter: '',
      startDate: today,
      endDate: addDays(today, 7),
      status: 'Active',
      templateId: 'tpl-routine',
      patientIds: dueWeekIds,
      patientStatuses: Object.fromEntries(
        dueWeekIds.map((id, i) => [id, i === 0 ? 'Contacted' : 'Pending'])
      ),
      createdAt: today
    }
  ];

  return {
    version: SCHEMA_VERSION,
    isDemoActive: true,
    nextPatientSeq: 1001 + patients.length,
    nextInvoiceSeq: 1006,
    patients,
    appointments,
    treatmentsCatalogue,
    patientTreatments,
    clinicalRecords,
    invoices,
    followups,
    calendarEvents,
    campaigns,
    settings
  };
}

export function buildEmptyDataset() {
  return {
    version: SCHEMA_VERSION,
    isDemoActive: false,
    nextPatientSeq: 1001,
    nextInvoiceSeq: 1001,
    patients: [],
    appointments: [],
    treatmentsCatalogue: structuredClone(DEFAULT_TREATMENTS_CATALOGUE),
    patientTreatments: [],
    clinicalRecords: [],
    invoices: [],
    followups: [],
    calendarEvents: [],
    campaigns: [],
    settings: getDefaultSettings()
  };
}

let state = null;
const listeners = new Set();

function syncFormattingPrefs() {
  const s = state?.settings;
  if (s) {
    setFormattingPreferences({
      dateFormat: s.dateFormat || 'MMM D, YYYY',
      currency: s.defaultCurrency || 'INR'
    });
  }
}

function persist() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Handle storage quota gracefully
  }
}

export function subscribe(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function notify() {
  syncFormattingPrefs();
  persist();
  for (const fn of listeners) {
    try {
      fn(state);
    } catch {
      // Keep subscribers isolated
    }
  }
}

function migrateLegacyOrParsed(parsed) {
  const base = buildEmptyDataset();
  const mergedSettings = {
    ...getDefaultSettings(),
    ...(parsed.settings || {})
  };
  // Ensure multilingual templates exist if migrating from v1
  const existingTemplates = Array.isArray(mergedSettings.templates) ? mergedSettings.templates : [];
  const existingIds = new Set(existingTemplates.map((t) => t.id));
  for (const defTpl of DEFAULT_TEMPLATES) {
    if (!existingIds.has(defTpl.id)) {
      existingTemplates.push(structuredClone(defTpl));
    }
  }
  mergedSettings.templates = existingTemplates;

  const patients = (Array.isArray(parsed.patients) ? parsed.patients : []).map((p) => ({
    address: '',
    medicalAlerts: '',
    allergies: '',
    nextVisitDate: '',
    assignedDentist: p.dentistName || '',
    registrationDate: p.createdAt || todayISO(),
    ...p
  }));

  const maxInvNum = (Array.isArray(parsed.invoices) ? parsed.invoices : []).reduce((acc, inv) => {
    const n = parseInt(String(inv.invoiceNumber || '').replace(/\D/g, ''), 10);
    return !Number.isNaN(n) && n >= acc ? n + 1 : acc;
  }, 1001);

  return {
    ...base,
    ...parsed,
    version: SCHEMA_VERSION,
    patients,
    appointments: Array.isArray(parsed.appointments) ? parsed.appointments : [],
    treatmentsCatalogue:
      Array.isArray(parsed.treatmentsCatalogue) && parsed.treatmentsCatalogue.length
        ? parsed.treatmentsCatalogue
        : structuredClone(DEFAULT_TREATMENTS_CATALOGUE),
    patientTreatments: Array.isArray(parsed.patientTreatments) ? parsed.patientTreatments : [],
    clinicalRecords: Array.isArray(parsed.clinicalRecords) ? parsed.clinicalRecords : [],
    invoices: Array.isArray(parsed.invoices) ? parsed.invoices : [],
    followups: Array.isArray(parsed.followups) ? parsed.followups : [],
    calendarEvents: Array.isArray(parsed.calendarEvents) ? parsed.calendarEvents : [],
    campaigns: Array.isArray(parsed.campaigns) ? parsed.campaigns : [],
    nextInvoiceSeq: Math.max(Number(parsed.nextInvoiceSeq) || 1001, maxInvNum),
    settings: mergedSettings
  };
}

export function initStorage() {
  try {
    const rawV2 = localStorage.getItem(STORAGE_KEY);
    if (rawV2) {
      const parsed = JSON.parse(rawV2);
      if (parsed && typeof parsed === 'object' && Array.isArray(parsed.patients)) {
        state = migrateLegacyOrParsed(parsed);
        syncFormattingPrefs();
        return state;
      }
    }
    const rawV1 = localStorage.getItem(LEGACY_STORAGE_KEY);
    if (rawV1) {
      const parsedV1 = JSON.parse(rawV1);
      if (parsedV1 && typeof parsedV1 === 'object' && Array.isArray(parsedV1.patients)) {
        state = migrateLegacyOrParsed(parsedV1);
        syncFormattingPrefs();
        persist();
        return state;
      }
    }
  } catch {
    // Corrupted JSON fallback
  }
  state = buildDemoDataset();
  syncFormattingPrefs();
  persist();
  return state;
}

export function getState() {
  if (!state) return initStorage();
  return state;
}

export function getPatients() { return getState().patients; }
export function getPatientById(id) { return getPatients().find((p) => p.id === id) || null; }
export function getAppointments() { return getState().appointments || []; }
export function getTreatmentsCatalogue() { return getState().treatmentsCatalogue || []; }
export function getPatientTreatments() { return getState().patientTreatments || []; }
export function getClinicalRecords() { return getState().clinicalRecords || []; }
export function getInvoices() { return getState().invoices || []; }
export function getFollowups() { return getState().followups; }
export function getCalendarEvents() { return getState().calendarEvents; }
export function getCampaigns() { return getState().campaigns; }
export function getSettings() { return getState().settings; }

/**
 * Generates a guaranteed unique Patient ID (PAT-XXXX).
 * @returns {string}
 */
export function allocatePatientId() {
  const s = getState();
  let seq = Number(s.nextPatientSeq) || 1001;
  const existing = new Set(s.patients.map((p) => p.id));
  while (existing.has(`PAT-${seq}`)) {
    seq++;
  }
  return `PAT-${seq}`;
}

export function allocateInvoiceNumber() {
  const s = getState();
  let seq = Number(s.nextInvoiceSeq) || 1001;
  const existing = new Set((s.invoices || []).map((i) => i.invoiceNumber));
  while (existing.has(`INV-${seq}`)) {
    seq++;
  }
  return `INV-${seq}`;
}

/**
 * Validates patient form input.
 */
export function validatePatientData(data, editingId = null) {
  if (!data.fullName || !String(data.fullName).trim()) {
    return 'Patient full name is required.';
  }
  if (!isValidPhone(data.mobile)) {
    return 'Please enter a valid mobile number (at least 7 digits).';
  }
  if (!isValidEmail(data.email)) {
    return 'Please enter a valid email address.';
  }
  if (!data.nextRecallDate) {
    return 'Next recall date is required.';
  }
  const existing = getPatients();
  if (!editingId && data.id && existing.some((p) => p.id === data.id)) {
    return `Duplicate Patient ID (${data.id}) is not allowed.`;
  }
  return null;
}

export function savePatient(data, editingId = null) {
  const s = getState();
  const err = validatePatientData(data, editingId);
  if (err) return { ok: false, error: err };

  const dentist = String(data.dentistName || data.assignedDentist || '').trim();

  if (editingId) {
    const idx = s.patients.findIndex((p) => p.id === editingId);
    if (idx === -1) return { ok: false, error: 'Patient record not found.' };

    const prev = s.patients[idx];
    const nextRecallChanged = prev.nextRecallDate !== data.nextRecallDate;
    const updated = {
      ...prev,
      fullName: String(data.fullName).trim(),
      mobile: String(data.mobile).trim(),
      email: String(data.email || '').trim(),
      dob: data.dob || '',
      gender: data.gender || '',
      address: String(data.address || '').trim(),
      medicalAlerts: String(data.medicalAlerts || '').trim(),
      allergies: String(data.allergies || '').trim(),
      treatmentType: data.treatmentType || TREATMENT_TYPES[0],
      lastVisitDate: data.lastVisitDate || prev.lastVisitDate,
      nextVisitDate: data.nextVisitDate || prev.nextVisitDate || '',
      nextRecallDate: data.nextRecallDate,
      dentistName: dentist,
      assignedDentist: dentist,
      clinicalNotes: String(data.clinicalNotes || '').trim(),
      preferredContactMethod: data.preferredContactMethod || 'WhatsApp',
      recallInterval: data.recallInterval || '6m',
      customIntervalDays: Number(data.customIntervalDays) || 90,
      patientStatus: data.patientStatus || 'Active',
      recallCycleState: nextRecallChanged && prev.recallCycleState === RECALL_STATUS.COMPLETED ? 'Pending' : prev.recallCycleState,
      isDemo: Boolean(prev.isDemo && !data.markAsReal)
    };
    s.patients[idx] = updated;
    notify();
    return { ok: true, patient: updated };
  }

  const newId = data.id && !s.patients.some((p) => p.id === data.id) ? data.id : allocatePatientId();
  const numericSeq = parseInt(newId.replace(/\D/g, ''), 10);
  if (!Number.isNaN(numericSeq) && numericSeq >= s.nextPatientSeq) {
    s.nextPatientSeq = numericSeq + 1;
  }

  const resolvedDentist = dentist || s.settings.dentists?.[0]?.name || '';
  const today = todayISO();

  const created = {
    id: newId,
    fullName: String(data.fullName).trim(),
    mobile: String(data.mobile).trim(),
    email: String(data.email || '').trim(),
    dob: data.dob || '',
    gender: data.gender || '',
    address: String(data.address || '').trim(),
    medicalAlerts: String(data.medicalAlerts || '').trim(),
    allergies: String(data.allergies || '').trim(),
    treatmentType: data.treatmentType || TREATMENT_TYPES[0],
    lastVisitDate: data.lastVisitDate || today,
    nextVisitDate: data.nextVisitDate || '',
    nextRecallDate: data.nextRecallDate,
    dentistName: resolvedDentist,
    assignedDentist: resolvedDentist,
    clinicalNotes: String(data.clinicalNotes || '').trim(),
    preferredContactMethod: data.preferredContactMethod || 'WhatsApp',
    recallInterval: data.recallInterval || s.settings.defaultRecallInterval || '6m',
    customIntervalDays: Number(data.customIntervalDays) || 90,
    patientStatus: data.patientStatus || 'Active',
    recallCycleState: 'Pending',
    lastContactedAt: null,
    lastCompletedAt: null,
    recallHistory: [],
    registrationDate: today,
    createdAt: today,
    isDemo: false
  };

  s.patients.unshift(created);
  notify();
  return { ok: true, patient: created };
}

function parseCsvIntervalValue(rawInterval, defaultInterval = '6m') {
  const s = String(rawInterval || '').trim();
  if (!s) return { recallInterval: defaultInterval, customIntervalDays: 90 };
  const lower = s.toLowerCase();
  if (lower === '3m' || lower.includes('3 month')) return { recallInterval: '3m', customIntervalDays: 90 };
  if (lower === '6m' || lower.includes('6 month')) return { recallInterval: '6m', customIntervalDays: 180 };
  if (lower === '12m' || lower.includes('12 month') || lower.includes('1 year')) {
    return { recallInterval: '12m', customIntervalDays: 365 };
  }
  const customDaysMatch = /(\d+)\s*d/i.exec(s);
  if (lower.includes('custom') || customDaysMatch) {
    const days = customDaysMatch ? Math.max(1, Math.min(730, Number(customDaysMatch[1]) || 90)) : 90;
    return { recallInterval: 'custom', customIntervalDays: days };
  }
  return { recallInterval: defaultInterval, customIntervalDays: 90 };
}

function normalizeCsvEnum(raw, allowed, fallback) {
  const s = String(raw || '').trim();
  if (!s) return fallback;
  const hit = allowed.find((opt) => opt.toLowerCase() === s.toLowerCase());
  return hit || fallback;
}

/**
 * Validates and normalizes mapped CSV patient rows against existing clinic fields and duplicate IDs.
 * @param {Array<Record<string, string>>} mappedRows
 * @returns {{
 *   results: Array<{ rowNumber: number, ok: boolean, errors: string[], data: Record<string, any> }>,
 *   validCount: number,
 *   invalidCount: number
 * }}
 */
export function validateAndNormalizeCsvPatientRows(mappedRows) {
  const s = getState();
  const existingIds = new Set(s.patients.map((p) => String(p.id).trim().toUpperCase()));
  const seenBatchIds = new Set();
  const defaultInterval = s.settings.defaultRecallInterval || '6m';
  const defaultDentist = s.settings.dentists?.[0]?.name || '';
  const today = todayISO();

  const results = (mappedRows || []).map((raw, idx) => {
    const rowNumber = idx + 2; // 1-indexed header + row
    const errors = [];

    const rawId = String(raw.id || '').trim();
    const idUpper = rawId.toUpperCase();
    if (rawId) {
      if (existingIds.has(idUpper)) {
        errors.push(`Duplicate Patient ID (${rawId}) already exists`);
      } else if (seenBatchIds.has(idUpper)) {
        errors.push(`Duplicate Patient ID (${rawId}) repeated in CSV`);
      } else {
        seenBatchIds.add(idUpper);
      }
    }

    const fullName = String(raw.fullName || '').trim();
    if (!fullName) {
      errors.push('Full Name is required');
    }

    // Undo formula-injection apostrophe prefix added by DentalDesk CSV export on +phone numbers
    let mobile = String(raw.mobile || '').trim();
    if (/^'\+\d/.test(mobile)) {
      mobile = mobile.slice(1);
    }
    if (!isValidPhone(mobile)) {
      errors.push('Valid Mobile number (7+ digits) is required');
    }

    const email = String(raw.email || '').trim();
    if (!isValidEmail(email)) {
      errors.push('Invalid email address');
    }

    let dob = '';
    const rawDob = String(raw.dob || '').trim();
    if (rawDob) {
      dob = normalizeFlexibleDate(rawDob);
      if (!dob) errors.push(`Invalid DOB (${rawDob})`);
    }

    let lastVisitDate = today;
    const rawLastVisit = String(raw.lastVisitDate || '').trim();
    if (rawLastVisit) {
      const normLast = normalizeFlexibleDate(rawLastVisit);
      if (!normLast) errors.push(`Invalid Last Visit Date (${rawLastVisit})`);
      else lastVisitDate = normLast;
    }

    const { recallInterval, customIntervalDays } = parseCsvIntervalValue(raw.recallInterval, defaultInterval);

    let nextRecallDate = '';
    const rawNextRecall = String(raw.nextRecallDate || '').trim();
    if (rawNextRecall) {
      nextRecallDate = normalizeFlexibleDate(rawNextRecall);
      if (!nextRecallDate) errors.push(`Invalid Next Recall Date (${rawNextRecall})`);
    } else {
      nextRecallDate = calculateNextRecallDate(lastVisitDate, recallInterval, customIntervalDays);
    }

    const rawTreatment = String(raw.treatmentType || '').trim();
    const matchedTreatment = rawTreatment
      ? TREATMENT_TYPES.find((t) => t.toLowerCase() === rawTreatment.toLowerCase()) || rawTreatment
      : TREATMENT_TYPES[0];

    const dentistName = String(raw.dentistName || '').trim() || defaultDentist;
    const preferredContactMethod = normalizeCsvEnum(raw.preferredContactMethod, CONTACT_METHODS, 'WhatsApp');
    const patientStatus = normalizeCsvEnum(raw.patientStatus, PATIENT_STATUSES, 'Active');

    const data = {
      id: rawId,
      fullName,
      mobile,
      email,
      dob,
      gender: String(raw.gender || '').trim(),
      address: String(raw.address || '').trim(),
      allergies: String(raw.allergies || '').trim(),
      medicalAlerts: String(raw.medicalAlerts || '').trim(),
      treatmentType: matchedTreatment,
      lastVisitDate,
      nextRecallDate,
      dentistName,
      preferredContactMethod,
      recallInterval,
      customIntervalDays,
      patientStatus,
      clinicalNotes: String(raw.clinicalNotes || '').trim()
    };

    return { rowNumber, ok: errors.length === 0, errors, data };
  });

  const validCount = results.filter((r) => r.ok).length;
  return {
    results,
    validCount,
    invalidCount: results.length - validCount
  };
}

/**
 * Bulk-inserts validated CSV patient records while strictly preventing duplicate IDs.
 * @param {Array<Record<string, any>>} validRows
 * @returns {{ ok: boolean, importedCount: number, skippedDuplicates: number, error?: string }}
 */
export function importPatientsBulk(validRows) {
  if (!Array.isArray(validRows) || !validRows.length) {
    return { ok: false, importedCount: 0, skippedDuplicates: 0, error: 'No valid patient rows to import.' };
  }

  const s = getState();
  const existingIds = new Set(s.patients.map((p) => String(p.id).trim().toUpperCase()));
  let seq = Number(s.nextPatientSeq) || 1001;
  const today = todayISO();
  const createdRecords = [];
  let skippedDuplicates = 0;

  for (const row of validRows) {
    let resolvedId = String(row.id || '').trim();
    if (resolvedId) {
      const upper = resolvedId.toUpperCase();
      if (existingIds.has(upper)) {
        skippedDuplicates++;
        continue;
      }
      existingIds.add(upper);
    } else {
      while (existingIds.has(`PAT-${seq}`)) {
        seq++;
      }
      resolvedId = `PAT-${seq}`;
      existingIds.add(resolvedId.toUpperCase());
      seq++;
    }

    const numericSeq = parseInt(resolvedId.replace(/\D/g, ''), 10);
    if (!Number.isNaN(numericSeq) && numericSeq >= seq) {
      seq = numericSeq + 1;
    }

    const dentist = String(row.dentistName || s.settings.dentists?.[0]?.name || '').trim();

    createdRecords.push({
      id: resolvedId,
      fullName: String(row.fullName || '').trim(),
      mobile: String(row.mobile || '').trim(),
      email: String(row.email || '').trim(),
      dob: row.dob || '',
      gender: row.gender || '',
      address: String(row.address || '').trim(),
      medicalAlerts: String(row.medicalAlerts || '').trim(),
      allergies: String(row.allergies || '').trim(),
      treatmentType: row.treatmentType || TREATMENT_TYPES[0],
      lastVisitDate: row.lastVisitDate || today,
      nextVisitDate: '',
      nextRecallDate: row.nextRecallDate,
      dentistName: dentist,
      assignedDentist: dentist,
      clinicalNotes: String(row.clinicalNotes || '').trim(),
      preferredContactMethod: row.preferredContactMethod || 'WhatsApp',
      recallInterval: row.recallInterval || s.settings.defaultRecallInterval || '6m',
      customIntervalDays: Number(row.customIntervalDays) || 90,
      patientStatus: row.patientStatus || 'Active',
      recallCycleState: 'Pending',
      lastContactedAt: null,
      lastCompletedAt: null,
      recallHistory: [],
      registrationDate: today,
      createdAt: today,
      isDemo: false
    });
  }

  s.nextPatientSeq = seq;
  if (createdRecords.length) {
    s.patients.unshift(...createdRecords);
    notify();
  }

  return {
    ok: createdRecords.length > 0,
    importedCount: createdRecords.length,
    skippedDuplicates
  };
}

export function deletePatient(id) {
  const s = getState();
  const before = s.patients.length;
  s.patients = s.patients.filter((p) => p.id !== id);
  if (s.patients.length === before) return false;
  s.followups = s.followups.filter((f) => f.patientId !== id);
  s.calendarEvents = s.calendarEvents.filter((e) => e.patientId !== id);
  s.appointments = (s.appointments || []).filter((a) => a.patientId !== id);
  s.patientTreatments = (s.patientTreatments || []).filter((t) => t.patientId !== id);
  s.clinicalRecords = (s.clinicalRecords || []).filter((r) => r.patientId !== id);
  s.invoices = (s.invoices || []).filter((inv) => inv.patientId !== id);
  for (const camp of s.campaigns) {
    camp.patientIds = (camp.patientIds || []).filter((pid) => pid !== id);
    if (camp.patientStatuses) delete camp.patientStatuses[id];
  }
  notify();
  return true;
}

/**
 * Marks a patient as contacted in Recall Radar or Campaigns.
 * Strictly NEVER marks recall Completed.
 */
export function markPatientContacted(patientId, { channel = 'WhatsApp', outcome = 'Message Sent / Contacted', note = '' } = {}) {
  const s = getState();
  const p = s.patients.find((item) => item.id === patientId);
  if (!p) return null;

  const date = todayISO();
  p.recallCycleState = RECALL_STATUS.CONTACTED;
  p.lastContactedAt = date;
  p.recallHistory = p.recallHistory || [];
  p.recallHistory.unshift({
    id: generateUID('HIST'),
    date,
    action: 'Contacted',
    channel,
    outcome,
    note: note || `Outreach logged via ${channel} (${outcome}).`
  });

  for (const camp of s.campaigns) {
    if (Array.isArray(camp.patientIds) && camp.patientIds.includes(patientId)) {
      camp.patientStatuses = camp.patientStatuses || {};
      if (camp.patientStatuses[patientId] !== 'Completed') {
        camp.patientStatuses[patientId] = 'Contacted';
      }
    }
  }

  notify();
  return p;
}

export function markPatientRecallCompleted(patientId, { completionDate = todayISO(), note = '', nextRecallDate = '' } = {}) {
  const s = getState();
  const p = s.patients.find((item) => item.id === patientId);
  if (!p) return null;

  const computedNext = nextRecallDate || calculateNextRecallDate(completionDate, p.recallInterval, p.customIntervalDays);
  p.lastVisitDate = completionDate;
  p.nextRecallDate = computedNext;
  p.recallCycleState = RECALL_STATUS.COMPLETED;
  p.lastCompletedAt = completionDate;
  p.recallHistory = p.recallHistory || [];
  p.recallHistory.unshift({
    id: generateUID('HIST'),
    date: completionDate,
    action: 'Completed',
    channel: 'In Clinic',
    outcome: 'Visit Completed',
    note: note || `Recall completed. Next cycle set for ${computedNext}.`
  });

  for (const camp of s.campaigns) {
    if (Array.isArray(camp.patientIds) && camp.patientIds.includes(patientId)) {
      camp.patientStatuses = camp.patientStatuses || {};
      camp.patientStatuses[patientId] = 'Completed';
    }
  }

  notify();
  return p;
}

export function reschedulePatientRecall(patientId, newDate, note = '') {
  const s = getState();
  const p = s.patients.find((item) => item.id === patientId);
  if (!p || !newDate) return null;

  p.nextRecallDate = newDate;
  p.recallCycleState = 'Pending';
  p.recallHistory = p.recallHistory || [];
  p.recallHistory.unshift({
    id: generateUID('HIST'),
    date: todayISO(),
    action: 'Rescheduled',
    channel: 'Staff Update',
    outcome: 'Rescheduled',
    note: note || `Recall date moved to ${newDate}.`
  });

  notify();
  return p;
}

export function addPatientRecallNote(patientId, note, channel = 'Staff Note', outcome = 'Note') {
  const s = getState();
  const p = s.patients.find((item) => item.id === patientId);
  if (!p || !note.trim()) return null;

  p.recallHistory = p.recallHistory || [];
  p.recallHistory.unshift({
    id: generateUID('HIST'),
    date: todayISO(),
    action: 'Note',
    channel,
    outcome,
    note: note.trim()
  });

  notify();
  return p;
}

/* ==========================================================================
   Appointments CRUD + Dentist Time-Slot Conflict Prevention
   ========================================================================== */

export function checkAppointmentConflict({ dentistName, date, time, durationMins = 30 }, ignoreId = null) {
  if (!dentistName || !date || !time) return null;
  const start = timeToMinutes(time);
  if (start < 0) return null;
  const end = start + Math.max(10, Number(durationMins) || 30);

  const list = getAppointments();
  for (const apt of list) {
    if (ignoreId && apt.id === ignoreId) continue;
    if (apt.status === 'Cancelled' || apt.status === 'No-show') continue;
    if (apt.dentistName !== dentistName || apt.date !== date) continue;

    const aStart = timeToMinutes(apt.time);
    const aEnd = aStart + Math.max(10, Number(apt.durationMins) || 30);
    if (start < aEnd && end > aStart) {
      return apt;
    }
  }
  return null;
}

export function saveAppointment(data, editingId = null) {
  const s = getState();
  if (!data.patientId) return { ok: false, error: 'Please select a patient.' };
  if (!data.dentistName) return { ok: false, error: 'Please select a dentist.' };
  if (!data.date) return { ok: false, error: 'Appointment date is required.' };
  if (!data.time) return { ok: false, error: 'Appointment time is required.' };

  const durationMins = Math.max(10, Math.min(240, Number(data.durationMins) || 30));
  const status = data.status || 'Scheduled';

  if (status !== 'Cancelled' && status !== 'No-show') {
    const conflict = checkAppointmentConflict(
      { dentistName: data.dentistName, date: data.date, time: data.time, durationMins },
      editingId
    );
    if (conflict) {
      const conflictPat = getPatientById(conflict.patientId);
      return {
        ok: false,
        error: `Slot conflict: ${data.dentistName} already has an appointment with ${conflictPat?.fullName || conflict.patientId} at ${conflict.time} (${conflict.durationMins} min).`
      };
    }
  }

  const p = s.patients.find((pat) => pat.id === data.patientId);

  if (editingId) {
    const idx = s.appointments.findIndex((a) => a.id === editingId);
    if (idx === -1) return { ok: false, error: 'Appointment not found.' };
    s.appointments[idx] = {
      ...s.appointments[idx],
      patientId: data.patientId,
      dentistName: data.dentistName,
      date: data.date,
      time: data.time,
      durationMins,
      treatmentType: data.treatmentType || TREATMENT_TYPES[0],
      status,
      notes: String(data.notes || '').trim()
    };
    if (p) {
      if (status === 'Completed') p.lastVisitDate = data.date;
      else if (status === 'Scheduled' || status === 'Confirmed') p.nextVisitDate = data.date;
    }
    notify();
    return { ok: true, appointment: s.appointments[idx] };
  }

  const created = {
    id: generateUID('APT'),
    patientId: data.patientId,
    dentistName: data.dentistName,
    date: data.date,
    time: data.time,
    durationMins,
    treatmentType: data.treatmentType || TREATMENT_TYPES[0],
    status,
    notes: String(data.notes || '').trim(),
    createdAt: todayISO()
  };

  s.appointments.unshift(created);
  if (p && (status === 'Scheduled' || status === 'Confirmed')) {
    p.nextVisitDate = data.date;
  }
  notify();
  return { ok: true, appointment: created };
}

export function updateAppointmentStatus(id, nextStatus) {
  const s = getState();
  const apt = (s.appointments || []).find((a) => a.id === id);
  if (!apt) return null;
  apt.status = nextStatus;
  const p = s.patients.find((pat) => pat.id === apt.patientId);
  if (p && nextStatus === 'Completed') {
    p.lastVisitDate = apt.date;
  }
  notify();
  return apt;
}

export function deleteAppointment(id) {
  const s = getState();
  s.appointments = (s.appointments || []).filter((a) => a.id !== id);
  notify();
}

/* ==========================================================================
   Treatments Catalogue & Patient Treatments CRUD
   ========================================================================== */

export function saveTreatmentCatalogueItem(data, editingId = null) {
  const s = getState();
  if (!data.name || !String(data.name).trim()) return { ok: false, error: 'Treatment name is required.' };
  const fee = Math.max(0, Number(data.defaultFee) || 0);
  const durationMins = Math.max(5, Number(data.durationMins) || 30);

  if (editingId) {
    const idx = s.treatmentsCatalogue.findIndex((t) => t.id === editingId);
    if (idx === -1) return { ok: false, error: 'Treatment not found.' };
    s.treatmentsCatalogue[idx] = {
      ...s.treatmentsCatalogue[idx],
      name: String(data.name).trim(),
      category: String(data.category || 'General').trim(),
      defaultFee: fee,
      durationMins,
      description: String(data.description || '').trim()
    };
    notify();
    return { ok: true, item: s.treatmentsCatalogue[idx] };
  }

  const created = {
    id: generateUID('TRT'),
    name: String(data.name).trim(),
    category: String(data.category || 'General').trim(),
    defaultFee: fee,
    durationMins,
    description: String(data.description || '').trim()
  };
  s.treatmentsCatalogue.unshift(created);
  notify();
  return { ok: true, item: created };
}

export function deleteTreatmentCatalogueItem(id) {
  const s = getState();
  s.treatmentsCatalogue = (s.treatmentsCatalogue || []).filter((t) => t.id !== id);
  notify();
}

export function savePatientTreatment(data, editingId = null) {
  const s = getState();
  if (!data.patientId) return { ok: false, error: 'Please select a patient.' };
  if (!data.treatmentName) return { ok: false, error: 'Please select a treatment.' };

  const fee = Math.max(0, Number(data.fee) || 0);
  const toothNumber = String(data.toothNumber || '').trim();
  if (editingId) {
    const idx = s.patientTreatments.findIndex((t) => t.id === editingId);
    if (idx === -1) return { ok: false, error: 'Record not found.' };
    s.patientTreatments[idx] = {
      ...s.patientTreatments[idx],
      patientId: data.patientId,
      toothNumber,
      treatmentId: data.treatmentId || s.patientTreatments[idx].treatmentId || '',
      treatmentName: String(data.treatmentName).trim(),
      dentistName: data.dentistName || '',
      date: data.date || todayISO(),
      fee,
      status: data.status || 'Planned',
      notes: String(data.notes || '').trim()
    };
    notify();
    return { ok: true, record: s.patientTreatments[idx] };
  }

  const created = {
    id: generateUID('PT'),
    patientId: data.patientId,
    toothNumber,
    treatmentId: data.treatmentId || '',
    treatmentName: String(data.treatmentName).trim(),
    dentistName: data.dentistName || '',
    date: data.date || todayISO(),
    fee,
    status: data.status || 'Planned',
    notes: String(data.notes || '').trim()
  };
  s.patientTreatments.unshift(created);
  notify();
  return { ok: true, record: created };
}

export function deletePatientTreatment(id) {
  const s = getState();
  s.patientTreatments = (s.patientTreatments || []).filter((t) => t.id !== id);
  notify();
}

/* ==========================================================================
   Prescriptions & Clinical Records CRUD
   ========================================================================== */

export function saveClinicalRecord(data, editingId = null) {
  const s = getState();
  if (!data.patientId) return { ok: false, error: 'Please select a patient.' };
  if (!data.visitDate) return { ok: false, error: 'Visit date is required.' };
  if (!data.diagnosis || !String(data.diagnosis).trim()) return { ok: false, error: 'Clinical diagnosis / chief complaint is required.' };
  if (!data.prescriptionDetails || !String(data.prescriptionDetails).trim()) {
    return { ok: false, error: 'Prescription or advice details are required.' };
  }

  const finalizeRequested = Boolean(data.finalized);
  if (finalizeRequested && !data.clinicianConfirmed) {
    return { ok: false, error: 'Please confirm clinician review before finalizing this clinical record.' };
  }

  if (editingId) {
    const idx = s.clinicalRecords.findIndex((r) => r.id === editingId);
    if (idx === -1) return { ok: false, error: 'Clinical record not found.' };
    const prev = s.clinicalRecords[idx];
    s.clinicalRecords[idx] = {
      ...prev,
      patientId: data.patientId,
      visitDate: data.visitDate,
      dentistName: data.dentistName || prev.dentistName,
      diagnosis: String(data.diagnosis).trim(),
      treatmentNotes: String(data.treatmentNotes || '').trim(),
      prescriptionDetails: String(data.prescriptionDetails).trim(),
      followUpRecommendation: String(data.followUpRecommendation || '').trim(),
      finalized: finalizeRequested || prev.finalized,
      finalizedAt: finalizeRequested && !prev.finalized ? todayISO() : prev.finalizedAt,
      confirmedBy: finalizeRequested ? (data.dentistName || prev.dentistName || 'Clinician') : prev.confirmedBy
    };
    notify();
    return { ok: true, record: s.clinicalRecords[idx] };
  }

  const created = {
    id: generateUID('RX'),
    patientId: data.patientId,
    visitDate: data.visitDate,
    dentistName: data.dentistName || s.settings.dentists?.[0]?.name || '',
    diagnosis: String(data.diagnosis).trim(),
    treatmentNotes: String(data.treatmentNotes || '').trim(),
    prescriptionDetails: String(data.prescriptionDetails).trim(),
    followUpRecommendation: String(data.followUpRecommendation || '').trim(),
    finalized: finalizeRequested,
    finalizedAt: finalizeRequested ? todayISO() : null,
    confirmedBy: finalizeRequested ? (data.dentistName || 'Clinician') : '',
    createdAt: todayISO()
  };
  s.clinicalRecords.unshift(created);
  notify();
  return { ok: true, record: created };
}

export function deleteClinicalRecord(id) {
  const s = getState();
  s.clinicalRecords = (s.clinicalRecords || []).filter((r) => r.id !== id);
  notify();
}

/* ==========================================================================
   Billing, Invoices & Payments CRUD
   ========================================================================== */

export function computeInvoiceTotals(items = [], discount = 0, taxRate = 0, paidAmount = 0) {
  const subtotal = items.reduce((sum, item) => {
    const qty = Math.max(1, Number(item.qty) || 1);
    const unitPrice = Math.max(0, Number(item.unitPrice) || 0);
    return sum + qty * unitPrice;
  }, 0);
  const safeDiscount = Math.min(subtotal, Math.max(0, Number(discount) || 0));
  const taxable = Math.max(0, subtotal - safeDiscount);
  const safeTaxRate = Math.max(0, Math.min(100, Number(taxRate) || 0));
  const taxAmount = Math.round((taxable * safeTaxRate) / 100);
  const total = Math.max(0, taxable + taxAmount);
  const safePaid = Math.min(total, Math.max(0, Number(paidAmount) || 0));
  const balance = Math.max(0, total - safePaid);
  let paymentStatus = 'Pending';
  if (total === 0 || balance === 0) paymentStatus = 'Paid';
  else if (safePaid > 0) paymentStatus = 'Partial';

  return { subtotal, discount: safeDiscount, taxRate: safeTaxRate, taxAmount, total, paidAmount: safePaid, balance, paymentStatus };
}

export function saveInvoice(data, editingId = null) {
  const s = getState();
  if (!data.patientId) return { ok: false, error: 'Please select a patient.' };
  const cleanItems = (data.items || [])
    .filter((i) => i && String(i.description || '').trim())
    .map((i) => ({
      treatmentId: i.treatmentId || '',
      description: String(i.description).trim(),
      qty: Math.max(1, Number(i.qty) || 1),
      unitPrice: Math.max(0, Number(i.unitPrice) || 0)
    }));

  if (!cleanItems.length) return { ok: false, error: 'Add at least one treatment or service line item.' };

  const totals = computeInvoiceTotals(cleanItems, data.discount, data.taxRate, data.paidAmount);

  if (editingId) {
    const idx = s.invoices.findIndex((i) => i.id === editingId);
    if (idx === -1) return { ok: false, error: 'Invoice not found.' };
    const prev = s.invoices[idx];
    s.invoices[idx] = {
      ...prev,
      patientId: data.patientId,
      date: data.date || prev.date,
      items: cleanItems,
      ...totals,
      paymentMethod: data.paymentMethod || prev.paymentMethod || 'UPI',
      notes: String(data.notes || '').trim()
    };
    notify();
    return { ok: true, invoice: s.invoices[idx] };
  }

  const invNo = allocateInvoiceNumber();
  const seqNum = parseInt(invNo.replace(/\D/g, ''), 10);
  if (!Number.isNaN(seqNum) && seqNum >= s.nextInvoiceSeq) {
    s.nextInvoiceSeq = seqNum + 1;
  }

  const invDate = data.date || todayISO();
  const payments = totals.paidAmount > 0
    ? [{ id: generateUID('PAY'), date: invDate, amount: totals.paidAmount, method: data.paymentMethod || 'UPI' }]
    : [];

  const created = {
    id: generateUID('INV'),
    invoiceNumber: invNo,
    patientId: data.patientId,
    date: invDate,
    items: cleanItems,
    ...totals,
    paymentMethod: data.paymentMethod || 'UPI',
    notes: String(data.notes || '').trim(),
    payments
  };

  s.invoices.unshift(created);
  notify();
  return { ok: true, invoice: created };
}

export function recordInvoicePayment(invoiceId, { amount, method = 'UPI', date = todayISO() }) {
  const s = getState();
  const inv = (s.invoices || []).find((i) => i.id === invoiceId);
  if (!inv) return { ok: false, error: 'Invoice not found.' };
  const addAmt = Math.max(0, Number(amount) || 0);
  if (addAmt <= 0) return { ok: false, error: 'Enter a valid payment amount greater than zero.' };

  const newPaid = Math.min(inv.total, (Number(inv.paidAmount) || 0) + addAmt);
  inv.paidAmount = newPaid;
  inv.balance = Math.max(0, inv.total - newPaid);
  inv.paymentMethod = method;
  inv.paymentStatus = inv.balance === 0 ? 'Paid' : 'Partial';
  inv.payments = inv.payments || [];
  inv.payments.push({ id: generateUID('PAY'), date, amount: addAmt, method });

  notify();
  return { ok: true, invoice: inv };
}

export function deleteInvoice(id) {
  const s = getState();
  s.invoices = (s.invoices || []).filter((i) => i.id !== id);
  notify();
}

/* ==========================================================================
   Follow-ups CRUD
   ========================================================================== */

export function saveFollowup(data, editingId = null) {
  const s = getState();
  if (!data.patientId) return { ok: false, error: 'Please select a patient.' };
  if (!data.dueDate) return { ok: false, error: 'Follow-up date is required.' };
  if (!data.reason || !String(data.reason).trim()) return { ok: false, error: 'Follow-up reason is required.' };

  if (editingId) {
    const idx = s.followups.findIndex((f) => f.id === editingId);
    if (idx === -1) return { ok: false, error: 'Follow-up task not found.' };
    s.followups[idx] = {
      ...s.followups[idx],
      patientId: data.patientId,
      dueDate: data.dueDate,
      reason: String(data.reason).trim(),
      priority: data.priority || 'Medium',
      status: data.status || 'Pending',
      notes: String(data.notes || '').trim(),
      completedAt: data.status === 'Completed' ? (s.followups[idx].completedAt || todayISO()) : null
    };
    notify();
    return { ok: true, followup: s.followups[idx] };
  }

  const created = {
    id: generateUID('FU'),
    patientId: data.patientId,
    dueDate: data.dueDate,
    reason: String(data.reason).trim(),
    priority: data.priority || 'Medium',
    status: data.status || 'Pending',
    notes: String(data.notes || '').trim(),
    completedAt: data.status === 'Completed' ? todayISO() : null,
    createdAt: todayISO()
  };
  s.followups.unshift(created);
  notify();
  return { ok: true, followup: created };
}

export function toggleFollowupCompleted(id) {
  const s = getState();
  const task = s.followups.find((f) => f.id === id);
  if (!task) return null;
  if (task.status === 'Completed') {
    task.status = 'Pending';
    task.completedAt = null;
  } else {
    task.status = 'Completed';
    task.completedAt = todayISO();
  }
  notify();
  return task;
}

export function rescheduleFollowup(id, newDate) {
  const s = getState();
  const task = s.followups.find((f) => f.id === id);
  if (!task || !newDate) return null;
  task.dueDate = newDate;
  task.status = 'Pending';
  notify();
  return task;
}

export function deleteFollowup(id) {
  const s = getState();
  s.followups = s.followups.filter((f) => f.id !== id);
  notify();
}

/* ==========================================================================
   Calendar Events & Campaigns CRUD
   ========================================================================== */

export function saveCalendarEvent(data, editingId = null) {
  const s = getState();
  if (!data.title || !String(data.title).trim()) return { ok: false, error: 'Event title is required.' };
  if (!data.date) return { ok: false, error: 'Event date is required.' };

  if (editingId) {
    const idx = s.calendarEvents.findIndex((e) => e.id === editingId);
    if (idx === -1) return { ok: false, error: 'Event not found.' };
    s.calendarEvents[idx] = {
      ...s.calendarEvents[idx],
      title: String(data.title).trim(),
      date: data.date,
      time: data.time || '10:00',
      type: data.type || 'Appointment Reminder',
      patientId: data.patientId || '',
      notes: String(data.notes || '').trim()
    };
    notify();
    return { ok: true, event: s.calendarEvents[idx] };
  }

  const created = {
    id: generateUID('EVT'),
    title: String(data.title).trim(),
    date: data.date,
    time: data.time || '10:00',
    type: data.type || 'Appointment Reminder',
    patientId: data.patientId || '',
    notes: String(data.notes || '').trim()
  };
  s.calendarEvents.unshift(created);
  notify();
  return { ok: true, event: created };
}

export function deleteCalendarEvent(id) {
  const s = getState();
  s.calendarEvents = s.calendarEvents.filter((e) => e.id !== id);
  notify();
}

export function saveCampaign(data, editingId = null) {
  const s = getState();
  if (!data.name || !String(data.name).trim()) return { ok: false, error: 'Campaign name is required.' };
  if (!data.startDate || !data.endDate) return { ok: false, error: 'Start and end dates are required.' };

  if (editingId) {
    const idx = s.campaigns.findIndex((c) => c.id === editingId);
    if (idx === -1) return { ok: false, error: 'Campaign not found.' };
    const existingStatuses = s.campaigns[idx].patientStatuses || {};
    const nextStatuses = {};
    for (const pid of data.patientIds || []) {
      nextStatuses[pid] = existingStatuses[pid] || 'Pending';
    }
    s.campaigns[idx] = {
      ...s.campaigns[idx],
      name: String(data.name).trim(),
      type: data.type || 'WhatsApp Outreach',
      segment: data.segment || 'Overdue patients',
      treatmentFilter: data.treatmentFilter || '',
      startDate: data.startDate,
      endDate: data.endDate,
      status: data.status || 'Active',
      templateId: data.templateId || 'tpl-routine',
      patientIds: data.patientIds || [],
      patientStatuses: nextStatuses
    };
    notify();
    return { ok: true, campaign: s.campaigns[idx] };
  }

  const patientIds = data.patientIds || [];
  const created = {
    id: generateUID('CMP'),
    name: String(data.name).trim(),
    type: data.type || 'WhatsApp Outreach',
    segment: data.segment || 'Overdue patients',
    treatmentFilter: data.treatmentFilter || '',
    startDate: data.startDate,
    endDate: data.endDate,
    status: data.status || 'Active',
    templateId: data.templateId || 'tpl-routine',
    patientIds,
    patientStatuses: Object.fromEntries(patientIds.map((pid) => [pid, 'Pending'])),
    createdAt: todayISO()
  };
  s.campaigns.unshift(created);
  notify();
  return { ok: true, campaign: created };
}

export function setCampaignPatientStatus(campaignId, patientId, status) {
  const s = getState();
  const camp = s.campaigns.find((c) => c.id === campaignId);
  if (!camp) return null;
  camp.patientStatuses = camp.patientStatuses || {};
  camp.patientStatuses[patientId] = status;

  if (status === 'Contacted') {
    markPatientContacted(patientId, { channel: 'WhatsApp', outcome: 'Campaign Outreach', note: `Campaign outreach: ${camp.name}` });
    return camp;
  }
  if (status === 'Completed') {
    markPatientRecallCompleted(patientId, { note: `Completed via campaign: ${camp.name}` });
    return camp;
  }
  notify();
  return camp;
}

export function deleteCampaign(id) {
  const s = getState();
  s.campaigns = s.campaigns.filter((c) => c.id !== id);
  notify();
}

/* ==========================================================================
   Settings, Templates, Drafts, Backup & Strict Validation
   ========================================================================== */

export function updateSettings(patch) {
  const s = getState();
  s.settings = {
    ...s.settings,
    ...patch
  };
  notify();
  return s.settings;
}

export function saveTemplate(tpl) {
  const s = getState();
  const templates = s.settings.templates || [];
  const idx = templates.findIndex((t) => t.id === tpl.id);
  if (idx >= 0) {
    templates[idx] = { ...templates[idx], ...tpl };
  } else {
    templates.push({ id: tpl.id || generateUID('TPL'), language: tpl.language || 'en', name: tpl.name, body: tpl.body });
  }
  s.settings.templates = templates;
  notify();
}

export function resetDemoData() {
  const prevTheme = getState().settings?.theme || 'light';
  state = buildDemoDataset();
  state.settings.theme = prevTheme;
  clearAddPatientDraft();
  notify();
  return state;
}

export function clearAllData() {
  const prevTheme = getState().settings?.theme || 'light';
  state = buildEmptyDataset();
  state.settings.theme = prevTheme;
  clearAddPatientDraft();
  notify();
  return state;
}

export function getAddPatientDraft() {
  try {
    const raw = localStorage.getItem(PATIENT_DRAFT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || !parsed.data) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function saveAddPatientDraft(data) {
  try {
    if (!data || typeof data !== 'object') return;
    const cleaned = { ...data };
    delete cleaned.id;
    localStorage.setItem(
      PATIENT_DRAFT_KEY,
      JSON.stringify({
        savedAt: new Date().toISOString(),
        data: cleaned
      })
    );
  } catch {
    // Ignore storage quota errors
  }
}

export function clearAddPatientDraft() {
  try {
    localStorage.removeItem(PATIENT_DRAFT_KEY);
  } catch {
    // Ignore
  }
}

export function exportFullBackup() {
  return {
    app: 'ShrikantAI DentalDesk',
    schemaVersion: SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    data: getState()
  };
}

export function restoreFromBackup(rawObj) {
  if (!rawObj || typeof rawObj !== 'object') {
    return { ok: false, error: 'Backup file must be a valid JSON object.' };
  }
  const payload = rawObj?.data && typeof rawObj.data === 'object' ? rawObj.data : rawObj;
  if (!payload || !Array.isArray(payload.patients) || !Array.isArray(payload.followups)) {
    return { ok: false, error: 'Invalid backup structure. Expected ShrikantAI DentalDesk / Recall Radar JSON backup.' };
  }
  if (payload.patients.length > 25000) {
    return { ok: false, error: 'Backup exceeds safe browser storage record limits.' };
  }

  for (const p of payload.patients) {
    if (!p || typeof p !== 'object' || typeof p.id !== 'string' || typeof p.fullName !== 'string') {
      return { ok: false, error: 'Backup contains malformed patient entries.' };
    }
  }

  state = migrateLegacyOrParsed(payload);
  notify();
  return { ok: true, count: state.patients.length };
}
