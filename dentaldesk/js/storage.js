import { addDays, addMonths, generateUID, isValidEmail, isValidPhone, todayISO } from './utils.js';
import { calculateNextRecallDate, evaluatePatientRecall, RECALL_STATUS } from './recall-engine.js';

const STORAGE_KEY = 'shrikantai_recall_radar_v1';
const PATIENT_DRAFT_KEY = 'shrikantai_recall_radar_patient_draft_v1';
const SCHEMA_VERSION = 1;

export const TREATMENT_TYPES = [
  'Scaling & Polishing',
  'Routine Exam & X-Ray',
  'Root Canal Follow-up',
  'Orthodontic Adjustment',
  'Dental Implant Review',
  'Periodontal Maintenance',
  'Crown & Bridge Check',
  'Pediatric Check-up'
];

export const CONTACT_METHODS = ['WhatsApp', 'Phone Call', 'SMS', 'Email'];
export const PATIENT_STATUSES = ['Active', 'VIP', 'Needs Special Care', 'Inactive'];

export const DEFAULT_TEMPLATES = [
  {
    id: 'tpl-routine',
    name: 'Standard Dental Recall',
    body: `Hello {patient_name},\n\nIt's time for your dental follow-up at {clinic_name}.\n\nRegular dental check-ups help maintain your oral health.\n\nPlease contact our clinic to schedule your next visit.\n\nThank you,\n{clinic_name}`
  },
  {
    id: 'tpl-overdue',
    name: 'Overdue Recall Gentle Reminder',
    body: `Hello {patient_name},\n\nWe noticed your {treatment_type} recall was due on {recall_date} at {clinic_name}.\n\nStaying on schedule prevents bigger dental issues later. Reply here or call us at {clinic_phone} to book a convenient slot with {dentist_name}.\n\nWarm regards,\n{clinic_name}`
  },
  {
    id: 'tpl-implant',
    name: 'Implant & Perio Maintenance',
    body: `Hello {patient_name},\n\nThis is a reminder from {clinic_name} for your scheduled {treatment_type} review with {dentist_name}.\n\nRoutine maintenance keeps your restoration healthy long-term. Please call {clinic_phone} to reserve your visit.\n\nThank you,\n{clinic_name}`
  }
];

export function getDefaultSettings() {
  return {
    clinicName: 'ShrikantAI Dental Clinic',
    clinicPhone: '+91 98200 11223',
    clinicEmail: 'care@shrikantaidental.example',
    clinicAddress: 'Suite 304, Pearl Medical Plaza, Pune 411004',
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
 * Generates 34 realistic fictional dental patients + follow-ups + events + campaigns.
 * @returns {Record<string, any>}
 */
export function buildDemoDataset() {
  const today = todayISO();
  const settings = getDefaultSettings();

  const demoProfiles = [
    { name: 'Aarav Sharma', phone: '+91 98201 34011', email: 'aarav.sharma@example.com', dob: '1989-04-12', gender: 'Male', treatment: 'Scaling & Polishing', offsetDays: -19, interval: '6m', dentist: 'Dr. Shrikant Deshmukh', method: 'WhatsApp', status: 'Active', cycle: 'Pending', notes: 'Mild plaque buildup on lower lingual incisors; prefers morning slots.' },
    { name: 'Priya Nair', phone: '+91 98201 34012', email: 'priya.nair@example.com', dob: '1993-08-23', gender: 'Female', treatment: 'Root Canal Follow-up', offsetDays: -12, interval: '3m', dentist: 'Dr. Ananya Kulkarni', method: 'Phone Call', status: 'Active', cycle: 'Pending', notes: 'Tooth #36 post-RCT crown assessment needed.' },
    { name: 'Vikram Joshi', phone: '+91 98201 34013', email: 'vikram.joshi@example.com', dob: '1978-11-05', gender: 'Male', treatment: 'Dental Implant Review', offsetDays: -8, interval: '6m', dentist: 'Dr. Shrikant Deshmukh', method: 'WhatsApp', status: 'VIP', cycle: 'Pending', notes: 'Lower right molar implant torque & peri-implant tissue check.' },
    { name: 'Sneha Patil', phone: '+91 98201 34014', email: 'sneha.patil@example.com', dob: '1996-02-18', gender: 'Female', treatment: 'Orthodontic Adjustment', offsetDays: -5, interval: '1m', dentist: 'Dr. Rohan Mehta', method: 'WhatsApp', status: 'Active', cycle: 'Pending', notes: 'Clear aligner refinement check stage 9.' },
    { name: 'Rajesh Verma', phone: '+91 98201 34015', email: 'rajesh.verma@example.com', dob: '1969-07-30', gender: 'Male', treatment: 'Periodontal Maintenance', offsetDays: -3, interval: '3m', dentist: 'Dr. Shrikant Deshmukh', method: 'Phone Call', status: 'Needs Special Care', cycle: 'Pending', notes: 'Controlled diabetic; deep pocket monitoring quadrant 2.' },
    { name: 'Meera Iyer', phone: '+91 98201 34016', email: 'meera.iyer@example.com', dob: '1984-09-14', gender: 'Female', treatment: 'Crown & Bridge Check', offsetDays: -2, interval: '6m', dentist: 'Dr. Shrikant Deshmukh', method: 'WhatsApp', status: 'Active', cycle: 'Pending', notes: 'Zirconia bridge occlusion review.' },
    { name: 'Kabir Malhotra', phone: '+91 98201 34017', email: 'kabir.malhotra@example.com', dob: '2014-05-20', gender: 'Male', treatment: 'Pediatric Check-up', offsetDays: -1, interval: '6m', dentist: 'Dr. Rohan Mehta', method: 'Phone Call', status: 'Active', cycle: 'Pending', notes: 'Fluoride varnish & molar sealant check; parent prefers Saturday.' },
    { name: 'Neha Deshpande', phone: '+91 98201 34018', email: 'neha.d@example.com', dob: '1991-12-03', gender: 'Female', treatment: 'Scaling & Polishing', offsetDays: 0, interval: '6m', dentist: 'Dr. Ananya Kulkarni', method: 'WhatsApp', status: 'Active', cycle: 'Pending', notes: 'Routine 6-month prophylaxis.' },
    { name: 'Siddharth Rao', phone: '+91 98201 34019', email: 'siddharth.rao@example.com', dob: '1986-06-11', gender: 'Male', treatment: 'Routine Exam & X-Ray', offsetDays: 0, interval: '12m', dentist: 'Dr. Shrikant Deshmukh', method: 'Email', status: 'Active', cycle: 'Pending', notes: 'Annual bitewing radiographs due.' },
    { name: 'Anjali Kulkarni', phone: '+91 98201 34020', email: 'anjali.k@example.com', dob: '1990-01-27', gender: 'Female', treatment: 'Orthodontic Adjustment', offsetDays: 0, interval: '1m', dentist: 'Dr. Rohan Mehta', method: 'WhatsApp', status: 'Active', cycle: 'Pending', notes: 'Monthly archwire activation.' },
    { name: 'Rohan Banerjee', phone: '+91 98201 34021', email: 'rohan.b@example.com', dob: '1982-03-09', gender: 'Male', treatment: 'Scaling & Polishing', offsetDays: 2, interval: '6m', dentist: 'Dr. Ananya Kulkarni', method: 'WhatsApp', status: 'Active', cycle: 'Pending', notes: 'Sensitivity on upper premolar noted last visit.' },
    { name: 'Kavita Choudhary', phone: '+91 98201 34022', email: 'kavita.c@example.com', dob: '1975-10-16', gender: 'Female', treatment: 'Periodontal Maintenance', offsetDays: 3, interval: '3m', dentist: 'Dr. Shrikant Deshmukh', method: 'Phone Call', status: 'Active', cycle: 'Pending', notes: 'Quarterly periodontal maintenance.' },
    { name: 'Aditya Kapoor', phone: '+91 98201 34023', email: 'aditya.kapoor@example.com', dob: '1995-07-07', gender: 'Male', treatment: 'Root Canal Follow-up', offsetDays: 5, interval: '3m', dentist: 'Dr. Ananya Kulkarni', method: 'WhatsApp', status: 'Active', cycle: 'Pending', notes: 'Periapical healing check radiograph.' },
    { name: 'Divya Menon', phone: '+91 98201 34024', email: 'divya.menon@example.com', dob: '1988-02-28', gender: 'Female', treatment: 'Dental Implant Review', offsetDays: 6, interval: '6m', dentist: 'Dr. Shrikant Deshmukh', method: 'WhatsApp', status: 'VIP', cycle: 'Pending', notes: 'Annual implant hygiene check.' },
    { name: 'Suresh Gowda', phone: '+91 98201 34025', email: 'suresh.gowda@example.com', dob: '1972-09-02', gender: 'Male', treatment: 'Crown & Bridge Check', offsetDays: 7, interval: '6m', dentist: 'Dr. Shrikant Deshmukh', method: 'Phone Call', status: 'Active', cycle: 'Pending', notes: 'Margin integrity review on #46.' },
    { name: 'Tanvi Gokhale', phone: '+91 98201 34026', email: 'tanvi.g@example.com', dob: '1998-11-19', gender: 'Female', treatment: 'Scaling & Polishing', offsetDays: -4, interval: '6m', dentist: 'Dr. Ananya Kulkarni', method: 'WhatsApp', status: 'Active', cycle: 'Contacted', notes: 'Spoke on WhatsApp; asked to call back Friday.' },
    { name: 'Nikhil Sinha', phone: '+91 98201 34027', email: 'nikhil.sinha@example.com', dob: '1985-05-15', gender: 'Male', treatment: 'Routine Exam & X-Ray', offsetDays: 1, interval: '12m', dentist: 'Dr. Shrikant Deshmukh', method: 'SMS', status: 'Active', cycle: 'Contacted', notes: 'Sent reminder; awaiting confirmation of afternoon slot.' },
    { name: 'Pooja Bhatia', phone: '+91 98201 34028', email: 'pooja.bhatia@example.com', dob: '1992-08-04', gender: 'Female', treatment: 'Orthodontic Adjustment', offsetDays: -6, interval: '1m', dentist: 'Dr. Rohan Mehta', method: 'WhatsApp', status: 'Active', cycle: 'Contacted', notes: 'Travelling out of town until next week.' },
    { name: 'Harish Nambiar', phone: '+91 98201 34029', email: 'harish.n@example.com', dob: '1980-01-12', gender: 'Male', treatment: 'Scaling & Polishing', offsetDays: 14, interval: '6m', dentist: 'Dr. Ananya Kulkarni', method: 'WhatsApp', status: 'Active', cycle: 'Pending', notes: 'Regular recall patient.' },
    { name: 'Ritu Saxena', phone: '+91 98201 34030', email: 'ritu.saxena@example.com', dob: '1987-03-25', gender: 'Female', treatment: 'Pediatric Check-up', offsetDays: 18, interval: '6m', dentist: 'Dr. Rohan Mehta', method: 'WhatsApp', status: 'Active', cycle: 'Pending', notes: 'Accompanied by daughter Myra.' },
    { name: 'Manish Tiwari', phone: '+91 98201 34031', email: 'manish.t@example.com', dob: '1976-12-21', gender: 'Male', treatment: 'Periodontal Maintenance', offsetDays: 22, interval: '3m', dentist: 'Dr. Shrikant Deshmukh', method: 'Phone Call', status: 'Active', cycle: 'Pending', notes: 'Responsive to quarterly maintenance.' },
    { name: 'Shreya Chatterjee', phone: '+91 98201 34032', email: 'shreya.c@example.com', dob: '1994-06-08', gender: 'Female', treatment: 'Routine Exam & X-Ray', offsetDays: 27, interval: '12m', dentist: 'Dr. Ananya Kulkarni', method: 'Email', status: 'Active', cycle: 'Pending', notes: 'Routine checkup.' },
    { name: 'Deepak Hegde', phone: '+91 98201 34033', email: 'deepak.hegde@example.com', dob: '1983-10-03', gender: 'Male', treatment: 'Dental Implant Review', offsetDays: 35, interval: '6m', dentist: 'Dr. Shrikant Deshmukh', method: 'WhatsApp', status: 'VIP', cycle: 'Pending', notes: 'Two implants upper left; healthy gingiva.' },
    { name: 'Aishwarya Reddy', phone: '+91 98201 34034', email: 'aishwarya.r@example.com', dob: '1997-04-29', gender: 'Female', treatment: 'Scaling & Polishing', offsetDays: 42, interval: '6m', dentist: 'Dr. Ananya Kulkarni', method: 'WhatsApp', status: 'Active', cycle: 'Pending', notes: 'Prefers evening appointments after 5 PM.' },
    { name: 'Karan Bedi', phone: '+91 98201 34035', email: 'karan.bedi@example.com', dob: '1981-07-17', gender: 'Male', treatment: 'Crown & Bridge Check', offsetDays: 55, interval: '6m', dentist: 'Dr. Shrikant Deshmukh', method: 'Phone Call', status: 'Active', cycle: 'Pending', notes: 'PFM crown #25 check.' },
    { name: 'Nandini Rao', phone: '+91 98201 34036', email: 'nandini.rao@example.com', dob: '1965-09-29', gender: 'Female', treatment: 'Periodontal Maintenance', offsetDays: 64, interval: '3m', dentist: 'Dr. Shrikant Deshmukh', method: 'Phone Call', status: 'Needs Special Care', cycle: 'Pending', notes: 'Hypertensive; morning appointments recommended.' },
    { name: 'Varun Agarwal', phone: '+91 98201 34037', email: 'varun.a@example.com', dob: '1990-11-11', gender: 'Male', treatment: 'Scaling & Polishing', offsetDays: 150, interval: '6m', dentist: 'Dr. Ananya Kulkarni', method: 'WhatsApp', status: 'Active', cycle: 'Completed', completedDaysAgo: 2, notes: 'Completed recall scaling & polishing cleanly.' },
    { name: 'Ishita Bose', phone: '+91 98201 34038', email: 'ishita.bose@example.com', dob: '1993-02-06', gender: 'Female', treatment: 'Routine Exam & X-Ray', offsetDays: 170, interval: '6m', dentist: 'Dr. Shrikant Deshmukh', method: 'WhatsApp', status: 'Active', cycle: 'Completed', completedDaysAgo: 4, notes: 'No caries detected; next recall in 6 months.' },
    { name: 'Pranav Sawant', phone: '+91 98201 34039', email: 'pranav.s@example.com', dob: '1987-08-19', gender: 'Male', treatment: 'Root Canal Follow-up', offsetDays: 82, interval: '3m', dentist: 'Dr. Ananya Kulkarni', method: 'Phone Call', status: 'Active', cycle: 'Completed', completedDaysAgo: 7, notes: 'Radiograph shows complete healing.' },
    { name: 'Swati Sengupta', phone: '+91 98201 34040', email: 'swati.s@example.com', dob: '1979-05-01', gender: 'Female', treatment: 'Dental Implant Review', offsetDays: 165, interval: '6m', dentist: 'Dr. Shrikant Deshmukh', method: 'WhatsApp', status: 'VIP', cycle: 'Completed', completedDaysAgo: 10, notes: 'Implant check & hygiene completed.' },
    { name: 'Gaurav Khanna', phone: '+91 98201 34041', email: 'gaurav.k@example.com', dob: '1991-03-14', gender: 'Male', treatment: 'Orthodontic Adjustment', offsetDays: 25, interval: '1m', dentist: 'Dr. Rohan Mehta', method: 'WhatsApp', status: 'Active', cycle: 'Completed', completedDaysAgo: 5, notes: 'Aligner tray #11 dispensed.' },
    { name: 'Lakshmi Subramanian', phone: '+91 98201 34042', email: 'lakshmi.s@example.com', dob: '1974-01-22', gender: 'Female', treatment: 'Crown & Bridge Check', offsetDays: 160, interval: '6m', dentist: 'Dr. Shrikant Deshmukh', method: 'Phone Call', status: 'Active', cycle: 'Completed', completedDaysAgo: 12, notes: 'Occlusion balanced.' },
    { name: 'Yashwant Pawar', phone: '+91 98201 34043', email: 'yashwant.p@example.com', dob: '1986-10-09', gender: 'Male', treatment: 'Scaling & Polishing', offsetDays: 155, interval: '6m', dentist: 'Dr. Ananya Kulkarni', method: 'SMS', status: 'Active', cycle: 'Completed', completedDaysAgo: 15, notes: 'Prophylaxis completed.' },
    { name: 'Maya Fernandes', phone: '+91 98201 34044', email: 'maya.f@example.com', dob: '2012-07-24', gender: 'Female', treatment: 'Pediatric Check-up', offsetDays: 162, interval: '6m', dentist: 'Dr. Rohan Mehta', method: 'WhatsApp', status: 'Active', cycle: 'Completed', completedDaysAgo: 8, notes: 'Sealants intact.' }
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
        note: p.notes
      });
    } else if (p.cycle === 'Completed') {
      history.push({
        id: `HIST-${200 + index}`,
        date: lastVisitDate,
        action: 'Completed',
        channel: 'In Clinic',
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
      treatmentType: p.treatment,
      lastVisitDate,
      nextRecallDate,
      dentistName: p.dentist,
      clinicalNotes: p.notes,
      preferredContactMethod: p.method,
      recallInterval: p.interval,
      customIntervalDays: 90,
      patientStatus: p.status,
      recallCycleState: p.cycle,
      lastContactedAt: p.cycle === 'Contacted' ? addDays(today, -1) : null,
      lastCompletedAt: p.cycle === 'Completed' ? lastVisitDate : null,
      recallHistory: history,
      createdAt: addDays(today, -(34 - index)),
      isDemo: true
    };
  });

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
      reason: 'Post-RCT crown radiograph follow-up',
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
    },
    {
      id: 'EVT-3003',
      title: 'Aligner check reminder — Pooja Bhatia',
      date: addDays(today, 3),
      time: '12:00',
      type: 'Appointment Reminder',
      patientId: 'PAT-1018',
      notes: 'Patient returns from travel.'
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
      name: 'November Overdue Recall Recovery',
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
    patients,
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
    patients: [],
    followups: [],
    calendarEvents: [],
    campaigns: [],
    settings: getDefaultSettings()
  };
}

let state = null;
const listeners = new Set();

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
  persist();
  for (const fn of listeners) {
    try {
      fn(state);
    } catch {
      // Keep subscribers isolated
    }
  }
}

export function initStorage() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object' && Array.isArray(parsed.patients)) {
        state = {
          ...buildEmptyDataset(),
          ...parsed,
          settings: {
            ...getDefaultSettings(),
            ...(parsed.settings || {})
          }
        };
        return state;
      }
    }
  } catch {
    // Corrupted JSON fallback to clean demo dataset
  }
  state = buildDemoDataset();
  persist();
  return state;
}

export function getState() {
  if (!state) return initStorage();
  return state;
}

export function getPatients() {
  return getState().patients;
}

export function getPatientById(id) {
  return getPatients().find((p) => p.id === id) || null;
}

export function getFollowups() {
  return getState().followups;
}

export function getCalendarEvents() {
  return getState().calendarEvents;
}

export function getCampaigns() {
  return getState().campaigns;
}

export function getSettings() {
  return getState().settings;
}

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

/**
 * Validates patient form input.
 * @param {Record<string, any>} data
 * @param {string | null} editingId
 * @returns {string | null} Error message or null if valid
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
      treatmentType: data.treatmentType || TREATMENT_TYPES[0],
      lastVisitDate: data.lastVisitDate || prev.lastVisitDate,
      nextRecallDate: data.nextRecallDate,
      dentistName: data.dentistName || '',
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

  const created = {
    id: newId,
    fullName: String(data.fullName).trim(),
    mobile: String(data.mobile).trim(),
    email: String(data.email || '').trim(),
    dob: data.dob || '',
    gender: data.gender || '',
    treatmentType: data.treatmentType || TREATMENT_TYPES[0],
    lastVisitDate: data.lastVisitDate || todayISO(),
    nextRecallDate: data.nextRecallDate,
    dentistName: data.dentistName || s.settings.dentists?.[0]?.name || '',
    clinicalNotes: String(data.clinicalNotes || '').trim(),
    preferredContactMethod: data.preferredContactMethod || 'WhatsApp',
    recallInterval: data.recallInterval || s.settings.defaultRecallInterval || '6m',
    customIntervalDays: Number(data.customIntervalDays) || 90,
    patientStatus: data.patientStatus || 'Active',
    recallCycleState: 'Pending',
    lastContactedAt: null,
    lastCompletedAt: null,
    recallHistory: [],
    createdAt: todayISO(),
    isDemo: false
  };

  s.patients.unshift(created);
  notify();
  return { ok: true, patient: created };
}

export function deletePatient(id) {
  const s = getState();
  const before = s.patients.length;
  s.patients = s.patients.filter((p) => p.id !== id);
  if (s.patients.length === before) return false;
  s.followups = s.followups.filter((f) => f.patientId !== id);
  s.calendarEvents = s.calendarEvents.filter((e) => e.patientId !== id);
  for (const camp of s.campaigns) {
    camp.patientIds = (camp.patientIds || []).filter((pid) => pid !== id);
    if (camp.patientStatuses) delete camp.patientStatuses[id];
  }
  notify();
  return true;
}

/**
 * Marks a patient as contacted in Recall Queue or Campaigns.
 * Strictly NEVER marks recall Completed.
 */
export function markPatientContacted(patientId, { channel = 'WhatsApp', note = '' } = {}) {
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
    note: note || `Outreach logged via ${channel}.`
  });

  // Sync manual contact status into active campaigns containing this patient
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

/**
 * Marks a patient's recall visit as Completed and calculates next recall cycle.
 */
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

/**
 * Reschedules a patient's next recall date and records history.
 */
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
    note: note || `Recall date moved to ${newDate}.`
  });

  notify();
  return p;
}

export function addPatientRecallNote(patientId, note, channel = 'Staff Note') {
  const s = getState();
  const p = s.patients.find((item) => item.id === patientId);
  if (!p || !note.trim()) return null;

  p.recallHistory = p.recallHistory || [];
  p.recallHistory.unshift({
    id: generateUID('HIST'),
    date: todayISO(),
    action: 'Note',
    channel,
    note: note.trim()
  });

  notify();
  return p;
}

/* Follow-ups CRUD */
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

/* Calendar Events CRUD */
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

/* Campaigns CRUD */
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
    markPatientContacted(patientId, { channel: 'WhatsApp', note: `Campaign outreach: ${camp.name}` });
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

/* Settings & Templates */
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
    templates.push({ id: tpl.id || generateUID('TPL'), name: tpl.name, body: tpl.body });
  }
  s.settings.templates = templates;
  notify();
}

/* Demo Data, Backup, Restore & Clear */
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

/* Add Patient Form Draft Persistence */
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
    delete cleaned.id; // Always allocate a fresh Patient ID upon resume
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
    app: 'ShrikantAI Recall Radar',
    exportedAt: new Date().toISOString(),
    data: getState()
  };
}

export function restoreFromBackup(rawObj) {
  const payload = rawObj?.data && Array.isArray(rawObj.data.patients) ? rawObj.data : rawObj;
  if (!payload || !Array.isArray(payload.patients) || !Array.isArray(payload.followups)) {
    return { ok: false, error: 'Invalid backup file structure. Expected ShrikantAI Recall Radar JSON backup.' };
  }
  state = {
    ...buildEmptyDataset(),
    ...payload,
    settings: {
      ...getDefaultSettings(),
      ...(payload.settings || {})
    }
  };
  notify();
  return { ok: true, count: state.patients.length };
}
