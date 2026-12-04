// Single source of truth for the career, used by the banner texture, the captions and the static fallback.
export const CAREERS = [
  {
    company: "A.P. Moller – Maersk",
    lines: ["A.P. Moller", "– Maersk"],
    mark: "M",
    role: "Senior Associate",
    date: "Jan 2017 – Apr 2019",
    place: "Chennai, India",
    year: "2017",
    desc: "Finance operations for a global shipping network: payables, receivables and month-end support.",
  },
  {
    company: "Accenture",
    lines: ["Accenture"],
    mark: "›",
    role: "Analyst",
    date: "Apr 2019 – Sep 2020",
    place: "Chennai, India",
    year: "2019",
    desc: "Process-driven accounting work in SAP, with a focus on accuracy, controls and turnaround.",
  },
  {
    company: "McKinsey & Company",
    lines: ["McKinsey", "& Company"],
    mark: "Mc",
    role: "Senior Finance Associate",
    date: "Sep 2021 – Jan 2024",
    place: "Chennai, India",
    year: "2021",
    desc: "Travel & expense and payables for a global firm, on Concur and SAP FI.",
  },
  {
    company: "Viasat",
    lines: ["Viasat"],
    mark: "V",
    role: "Specialist",
    date: "From Jan 2024",
    place: "Hyderabad, India",
    year: "2024",
    desc: "Accounts payable, accounts receivable and travel & expense management on SAP FI and Concur.",
  },
  {
    company: "Garrett Advancing Motion",
    lines: ["Garrett Advancing", "Motion"],
    mark: "G",
    role: "Finance Operations",
    date: "Present",
    place: "",
    year: "Now",
    desc: "Currently advancing finance operations at Garrett Advancing Motion.",
  },
];

// The ribbon around the portrait. Card 0 is the portal the aircraft flies out of.
export const RIBBON = [
  { portal: true },
  {
    kind: "Skill",
    title: "Corporate Systems",
    sub: "SAP FI · Concur",
    seed: 1,
  },
  {
    kind: "Education",
    title: "Madras Christian College",
    sub: "Bachelor of Commerce",
    seed: 2,
  },
  {
    kind: "Skill",
    title: "Finance Operations",
    sub: "Accounts Payable · Receivable",
    seed: 3,
  },
  {
    kind: "Education",
    title: "University of Madras",
    sub: "Master of Commerce",
    seed: 4,
  },
  {
    kind: "Skill",
    title: "Business Rules",
    sub: "Workflows · Process controls",
    seed: 5,
  },
  {
    kind: "Career",
    title: "Career, 2017 to today",
    sub: "Maersk · Accenture · McKinsey · Viasat · Garrett",
    seed: 6,
  },
  {
    kind: "Skill",
    title: "Travel Management",
    sub: "Travel & Expense",
    seed: 7,
  },
];

// The pages that open on the flight map. Edit the words here.
export const ABOUT = {
  p1: "Now at Garrett Advancing Motion \u2014 Accounts Payable, Accounts Receivable and Travel & Expense Management.",
  p2: "Finance operations since 2017, across Maersk, Accenture, McKinsey, Viasat and Garrett, working in SAP FI and Concur with a focus on accuracy, controls and turnaround.",
  stats: [
    ["5", "Companies"],
    ["2017", "Since"],
    ["SAP FI \u00b7 Concur", "Systems"],
  ],
};
export const EDUCATION = [
  {
    school: ["Madras Christian", "College"],
    degree: "Bachelor of Commerce (B.Com)",
  },
  { school: ["University", "of Madras"], degree: "Master of Commerce (M.Com)" },
];
// Contact page (05) — order matches sequential drop: Instagram -> LinkedIn -> Gmail -> Phone.
// Paste your existing Instagram URL, LinkedIn URL, email address, and phone number in `href`.
export const CONTACT = {
  kicker: "05 · Contact",
  heading: "LET'S CONNECT",
  subheading: "The next conversation starts here.",
  items: [
    {
      id: "instagram",
      label: "Instagram",
      href: "https://www.instagram.com/pawanrockz36/",
    },
    { id: "linkedin", label: "LinkedIn", href: "" },
    { id: "gmail", label: "Gmail", href: "" },
    { id: "phone", label: "Phone", href: "" },
  ],
};
