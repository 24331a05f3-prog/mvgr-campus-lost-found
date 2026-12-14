import { CategoryOption, DepartmentOffice, PortalConfig } from '../types/models';

export const DEFAULT_COLLEGE_NAME =
  import.meta.env.VITE_COLLEGE_NAME || 'MVGR College of Engineering';

export const DEFAULT_COLLEGE_DOMAIN = (
  import.meta.env.VITE_COLLEGE_EMAIL_DOMAIN || 'mvgrce.edu.in'
).toLowerCase();

export const DEFAULT_EXPIRY_DAYS = Number(import.meta.env.VITE_POST_EXPIRY_DAYS || 30);
export const DEFAULT_REMINDER_DAYS = Number(
  import.meta.env.VITE_EXPIRY_REMINDER_DAYS || 5
);
export const DEFAULT_DAILY_POST_LIMIT = Number(
  import.meta.env.VITE_DAILY_POST_LIMIT || 10
);
export const DEFAULT_MATCH_THRESHOLD = Number(
  import.meta.env.VITE_MATCH_THRESHOLD || 35
);

export const DEFAULT_CATEGORIES: CategoryOption[] = [
  { id: 'id_card', label: 'ID Card', highValue: true },
  { id: 'phone', label: 'Phone', highValue: true },
  { id: 'wallet', label: 'Wallet', highValue: true },
  { id: 'laptop', label: 'Laptop', highValue: true },
  { id: 'keys', label: 'Keys', highValue: true },
  { id: 'bag', label: 'Bag / Backpack', highValue: false },
  { id: 'books', label: 'Books / Notes', highValue: false },
  { id: 'water_bottle', label: 'Water Bottle', highValue: false },
  { id: 'electronics', label: 'Electronics & Chargers', highValue: false },
  { id: 'clothing', label: 'Clothing / Jacket', highValue: false },
  { id: 'other', label: 'Other', highValue: false },
];

export const DEFAULT_LOCATIONS: string[] = [
  'Main Administrative Block',
  'CSE & IT Block (Block A)',
  'ECE & EEE Block (Block B)',
  'Mechanical & Civil Block (Block C)',
  'Central Library & Reading Hall',
  'Main Auditorium / Seminar Hall',
  'College Canteen & Food Court',
  'Sports Complex & Cricket Ground',
  'Bus Parking & Main Gate',
  'Hostel Road & Quadrangle',
  'Drawing Hall & Workshops',
];

export const DEFAULT_OFFICES: DepartmentOffice[] = [
  {
    id: 'cse_office',
    name: 'CSE Office',
    building: 'Block A, Ground Floor (Room A-102)',
    hours: 'Mon–Sat, 9:00 AM – 4:30 PM',
  },
  {
    id: 'ece_office',
    name: 'ECE Office',
    building: 'Block B, First Floor (Room B-201)',
    hours: 'Mon–Sat, 9:00 AM – 4:30 PM',
  },
  {
    id: 'mech_office',
    name: 'Mechanical Office',
    building: 'Block C, Ground Floor (Room C-104)',
    hours: 'Mon–Sat, 9:00 AM – 4:30 PM',
  },
  {
    id: 'eee_office',
    name: 'EEE Office',
    building: 'Block B, Ground Floor (Room B-105)',
    hours: 'Mon–Sat, 9:00 AM – 4:30 PM',
  },
  {
    id: 'library_desk',
    name: 'Central Library Helpdesk',
    building: 'Central Library Entrance',
    hours: 'Mon–Sat, 8:30 AM – 6:00 PM',
  },
  {
    id: 'central_office',
    name: 'Central Student Affairs Office',
    building: 'Main Administrative Block (Room 101)',
    hours: 'Mon–Sat, 9:00 AM – 5:00 PM',
  },
];

export const DEFAULT_PORTAL_CONFIG: PortalConfig = {
  collegeName: DEFAULT_COLLEGE_NAME,
  collegeDomain: DEFAULT_COLLEGE_DOMAIN,
  expiryDays: DEFAULT_EXPIRY_DAYS,
  reminderDaysBeforeExpiry: DEFAULT_REMINDER_DAYS,
  dailyPostLimit: DEFAULT_DAILY_POST_LIMIT,
  matchThreshold: DEFAULT_MATCH_THRESHOLD,
  categories: DEFAULT_CATEGORIES,
  locations: DEFAULT_LOCATIONS,
  offices: DEFAULT_OFFICES,
};

export const HIGH_VALUE_CATEGORY_IDS = new Set(
  DEFAULT_CATEGORIES.filter((c) => c.highValue).map((c) => c.id)
);

export function isHighValueCategory(
  categoryId: string,
  categories: CategoryOption[] = DEFAULT_CATEGORIES
): boolean {
  const match = categories.find((c) => c.id === categoryId);
  return match ? match.highValue : HIGH_VALUE_CATEGORY_IDS.has(categoryId);
}

export function getCategoryLabel(
  categoryId: string,
  categories: CategoryOption[] = DEFAULT_CATEGORIES
): string {
  return categories.find((c) => c.id === categoryId)?.label || categoryId;
}
