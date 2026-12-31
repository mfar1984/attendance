/**
 * The made-up hospital behind `scripts/data-demo.mts`.
 *
 * Every person here is invented: given names and family names common in Malaysia, put together
 * so they read like a real roster in Sarawak, and matched to nobody. MyKad numbers, phones,
 * addresses and bank accounts are generated from a seeded random source in the right formats
 * (a MyKad's first six digits are the date of birth, the next two a birthplace code, and the last
 * digit odd for a man), not taken from anywhere. Email addresses use the reserved `.example`
 * domain, so no message can reach anybody. No photograph is used.
 */

/** Seeded so a reset produces the same people with the same numbers. */
export function rng(seed: number): () => number {
  let state = (seed * 2654435761) >>> 0 || 1;
  return () => {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    state >>>= 0;
    return state / 4294967296;
  };
}

export const pick = <T,>(r: () => number, list: readonly T[]): T => list[Math.floor(r() * list.length)] as T;
export const between = (r: () => number, low: number, high: number): number =>
  low + Math.floor(r() * (high - low + 1));

export type DeptCode = 'PEN' | 'KEC' | 'WAD' | 'FAR' | 'MAK' | 'RAD' | 'SEL';

export const DEPARTMENTS: ReadonlyArray<{ code: DeptCode; name: string }> = [
  { code: 'PEN', name: 'Pentadbiran' },
  { code: 'KEC', name: 'Kecemasan' },
  { code: 'WAD', name: 'Wad' },
  { code: 'FAR', name: 'Farmasi' },
  { code: 'MAK', name: 'Makmal' },
  { code: 'RAD', name: 'Radiologi' },
  { code: 'SEL', name: 'Penyelenggaraan' },
];

/**
 * How a person works.
 *   O  office hours, Monday to Friday (Pentadbiran on flexible hours)
 *   R  rotating pagi / petang / malam, two of each and two days off
 *   D  pagi or petang by week, five days in seven
 */
export type WorkMode = 'O' | 'R' | 'D';

/** Who logs in during the demo. */
export type DemoLogin = 'hr' | 'penyelia' | 'staf';

export interface DemoPerson {
  name: string;
  gender: 'M' | 'F';
  /** MyKad birthplace code (13 and 50–53 Sarawak, 12 Sabah, 01 Johor, 07 Pulau Pinang, ...). */
  pb: string;
  dept: DeptCode;
  position: string;
  salary: number;
  mode: WorkMode;
  head?: boolean;
  director?: boolean;
  login?: DemoLogin;
  /** Months since joining. Small numbers are the new hires on probation. */
  months: number;
  /** Year of birth. */
  born: number;
}

export const PEOPLE: readonly DemoPerson[] = [
  // Pentadbiran
  { name: 'Dr. Lau Ching Hong', gender: 'M', pb: '13', dept: 'PEN', position: 'Pengarah Hospital', salary: 18500, mode: 'O', director: true, months: 132, born: 1971 },
  { name: 'Awang Iskandar bin Awang Jaya', gender: 'M', pb: '13', dept: 'PEN', position: 'Ketua Pegawai Tadbir', salary: 7800, mode: 'O', head: true, months: 158, born: 1975 },
  { name: 'Dayang Nurfarhana binti Abang Sulaiman', gender: 'F', pb: '51', dept: 'PEN', position: 'Pegawai Sumber Manusia', salary: 5200, mode: 'O', login: 'hr', months: 64, born: 1988 },
  { name: 'Ting Sze Yuin', gender: 'F', pb: '13', dept: 'PEN', position: 'Penolong Pegawai Tadbir (Gaji)', salary: 3600, mode: 'O', months: 77, born: 1986 },
  { name: 'Mohd Rizal bin Jemat', gender: 'M', pb: '52', dept: 'PEN', position: 'Penolong Pegawai Tadbir', salary: 3400, mode: 'O', months: 49, born: 1990 },
  { name: 'Rosita anak Unggat', gender: 'F', pb: '13', dept: 'PEN', position: 'Pembantu Tadbir', salary: 2350, mode: 'O', months: 30, born: 1994 },
  { name: 'Kavitha a/p Subramaniam', gender: 'F', pb: '10', dept: 'PEN', position: 'Pembantu Tadbir (Kewangan)', salary: 2500, mode: 'O', months: 41, born: 1992 },
  { name: 'Hii Siew Ling', gender: 'F', pb: '13', dept: 'PEN', position: 'Pembantu Tadbir (Kaunter)', salary: 2100, mode: 'O', months: 4, born: 1999 },
  // Kecemasan
  { name: 'Dr. Ravindran a/l Muthusamy', gender: 'M', pb: '07', dept: 'KEC', position: 'Pakar Perubatan Kecemasan', salary: 14500, mode: 'O', head: true, months: 98, born: 1978 },
  { name: 'Dr. Nurul Aina binti Rosli', gender: 'F', pb: '03', dept: 'KEC', position: 'Pegawai Perubatan', salary: 7800, mode: 'R', months: 52, born: 1989 },
  { name: 'Dr. Tiong Kah Wei', gender: 'M', pb: '13', dept: 'KEC', position: 'Pegawai Perubatan', salary: 7200, mode: 'R', months: 37, born: 1991 },
  { name: 'Dr. Melissa anak Liman', gender: 'F', pb: '13', dept: 'KEC', position: 'Pegawai Perubatan', salary: 6800, mode: 'R', months: 22, born: 1993 },
  { name: 'Ahmad Syafiq bin Razali', gender: 'M', pb: '01', dept: 'KEC', position: 'Penolong Pegawai Perubatan', salary: 4200, mode: 'R', months: 70, born: 1987 },
  { name: 'Wilson anak Ngelai', gender: 'M', pb: '13', dept: 'KEC', position: 'Penolong Pegawai Perubatan', salary: 3900, mode: 'R', months: 45, born: 1990 },
  { name: 'Siti Hajar binti Kamarudin', gender: 'F', pb: '08', dept: 'KEC', position: 'Jururawat Terlatih', salary: 3500, mode: 'R', months: 60, born: 1989 },
  { name: 'Yii Pei Shan', gender: 'F', pb: '13', dept: 'KEC', position: 'Jururawat Terlatih', salary: 3300, mode: 'R', months: 38, born: 1993 },
  { name: 'Jerry anak Ngumbang', gender: 'M', pb: '13', dept: 'KEC', position: 'Jururawat Terlatih', salary: 3200, mode: 'R', months: 29, born: 1995 },
  { name: 'Noraini binti Ladi', gender: 'F', pb: '52', dept: 'KEC', position: 'Jururawat Terlatih', salary: 3100, mode: 'R', months: 26, born: 1995 },
  { name: 'Francis anak Sumok', gender: 'M', pb: '50', dept: 'KEC', position: 'Pembantu Perawatan Kesihatan', salary: 2200, mode: 'R', months: 55, born: 1988 },
  { name: 'Lucy Ubong Lawai', gender: 'F', pb: '53', dept: 'KEC', position: 'Jururawat Masyarakat', salary: 2600, mode: 'R', months: 33, born: 1994 },
  // Wad
  { name: 'Christina anak Sanggau', gender: 'F', pb: '13', dept: 'WAD', position: 'Ketua Jururawat', salary: 5600, mode: 'O', head: true, login: 'penyelia', months: 140, born: 1977 },
  { name: 'Wong Mei Ling', gender: 'F', pb: '13', dept: 'WAD', position: 'Jururawat Terlatih Kanan', salary: 4300, mode: 'R', months: 96, born: 1984 },
  { name: 'Nur Syazwani binti Ahmad', gender: 'F', pb: '11', dept: 'WAD', position: 'Jururawat Terlatih', salary: 3200, mode: 'R', months: 34, born: 1994 },
  { name: 'Ling Siew Hua', gender: 'F', pb: '13', dept: 'WAD', position: 'Jururawat Terlatih', salary: 3400, mode: 'R', login: 'staf', months: 47, born: 1992 },
  { name: 'Elizabeth anak Nyandoh', gender: 'F', pb: '50', dept: 'WAD', position: 'Jururawat Terlatih', salary: 3000, mode: 'R', months: 25, born: 1996 },
  { name: 'Agnes Bulan Usun', gender: 'F', pb: '53', dept: 'WAD', position: 'Jururawat Terlatih', salary: 2950, mode: 'R', months: 19, born: 1997 },
  { name: 'Farah Hanim binti Zulkifli', gender: 'F', pb: '14', dept: 'WAD', position: 'Jururawat Terlatih', salary: 3100, mode: 'R', months: 3, born: 1998 },
  { name: 'Juliet anak Lansing', gender: 'F', pb: '13', dept: 'WAD', position: 'Jururawat Terlatih', salary: 2900, mode: 'R', months: 5, born: 1999 },
  { name: 'Priya a/p Ganesan', gender: 'F', pb: '07', dept: 'WAD', position: 'Jururawat Terlatih', salary: 3150, mode: 'R', months: 40, born: 1993 },
  { name: 'Chieng Jia Hui', gender: 'F', pb: '13', dept: 'WAD', position: 'Jururawat Masyarakat', salary: 2500, mode: 'R', months: 28, born: 1996 },
  { name: 'Rosnah binti Matali', gender: 'F', pb: '52', dept: 'WAD', position: 'Jururawat Masyarakat', salary: 2550, mode: 'R', months: 62, born: 1988 },
  { name: 'Dennis anak Empaling', gender: 'M', pb: '13', dept: 'WAD', position: 'Pembantu Perawatan Kesihatan', salary: 2100, mode: 'R', months: 36, born: 1994 },
  { name: 'Khairul Anuar bin Yusof', gender: 'M', pb: '02', dept: 'WAD', position: 'Pembantu Perawatan Kesihatan', salary: 2150, mode: 'R', months: 44, born: 1991 },
  { name: 'Rachel Gimbang', gender: 'F', pb: '12', dept: 'WAD', position: 'Pembantu Perawatan Kesihatan', salary: 2000, mode: 'R', months: 14, born: 1998 },
  // Farmasi
  { name: 'Ngu Kok Leong', gender: 'M', pb: '13', dept: 'FAR', position: 'Ketua Pegawai Farmasi', salary: 9200, mode: 'O', head: true, months: 120, born: 1979 },
  { name: 'Aisyah binti Mohd Noor', gender: 'F', pb: '10', dept: 'FAR', position: 'Pegawai Farmasi', salary: 5600, mode: 'O', months: 58, born: 1989 },
  { name: 'Sia Wen Jie', gender: 'M', pb: '13', dept: 'FAR', position: 'Pegawai Farmasi', salary: 5100, mode: 'D', months: 31, born: 1993 },
  { name: 'Norazlina binti Jamil', gender: 'F', pb: '13', dept: 'FAR', position: 'Penolong Pegawai Farmasi', salary: 3500, mode: 'D', months: 66, born: 1988 },
  { name: 'Patrick anak Sijen', gender: 'M', pb: '50', dept: 'FAR', position: 'Penolong Pegawai Farmasi', salary: 3300, mode: 'D', months: 39, born: 1992 },
  { name: 'Kiu Hui Ming', gender: 'F', pb: '13', dept: 'FAR', position: 'Penolong Pegawai Farmasi', salary: 3200, mode: 'D', months: 27, born: 1995 },
  { name: 'Hamdi bin Narawi', gender: 'M', pb: '52', dept: 'FAR', position: 'Pembantu Farmasi', salary: 2200, mode: 'O', months: 50, born: 1990 },
  // Makmal
  { name: 'Lee Chun Kiat', gender: 'M', pb: '13', dept: 'MAK', position: 'Pegawai Sains (Patologi)', salary: 6800, mode: 'O', head: true, months: 104, born: 1982 },
  { name: 'Suresh a/l Krishnan', gender: 'M', pb: '08', dept: 'MAK', position: 'Juruteknologi Makmal Perubatan', salary: 4100, mode: 'R', months: 72, born: 1986 },
  { name: 'Ranee anak Bujang', gender: 'F', pb: '13', dept: 'MAK', position: 'Juruteknologi Makmal Perubatan', salary: 3700, mode: 'R', months: 46, born: 1991 },
  { name: 'Mohd Firdaus bin Ismail', gender: 'M', pb: '01', dept: 'MAK', position: 'Juruteknologi Makmal Perubatan', salary: 3600, mode: 'R', months: 35, born: 1993 },
  { name: 'Tiong Siew Ping', gender: 'F', pb: '13', dept: 'MAK', position: 'Juruteknologi Makmal Perubatan', salary: 3500, mode: 'R', months: 30, born: 1994 },
  { name: 'Jacob Ngau Jau', gender: 'M', pb: '53', dept: 'MAK', position: 'Juruteknologi Makmal Perubatan', salary: 3400, mode: 'R', months: 21, born: 1996 },
  { name: 'Siti Mariam binti Bujang', gender: 'F', pb: '13', dept: 'MAK', position: 'Pembantu Makmal', salary: 2100, mode: 'O', months: 57, born: 1989 },
  // Radiologi
  { name: 'Deepa a/p Rajendran', gender: 'F', pb: '14', dept: 'RAD', position: 'Ketua Pegawai Pengimejan Diagnostik', salary: 6200, mode: 'O', head: true, months: 88, born: 1983 },
  { name: 'Abang Hafizuddin bin Abang Osman', gender: 'M', pb: '13', dept: 'RAD', position: 'Juru X-ray', salary: 3800, mode: 'D', months: 54, born: 1990 },
  { name: 'Alvin Majiun', gender: 'M', pb: '12', dept: 'RAD', position: 'Juru X-ray', salary: 3600, mode: 'D', months: 42, born: 1992 },
  { name: 'Nor Hidayah binti Saini', gender: 'F', pb: '52', dept: 'RAD', position: 'Juru X-ray', salary: 3400, mode: 'D', months: 32, born: 1994 },
  { name: 'Rayner anak Langgi', gender: 'M', pb: '13', dept: 'RAD', position: 'Juru X-ray', salary: 3300, mode: 'D', months: 7, born: 1998 },
  { name: 'Wong Kah Lok', gender: 'M', pb: '13', dept: 'RAD', position: 'Pembantu Pengimejan', salary: 2200, mode: 'O', months: 23, born: 1997 },
  // Penyelenggaraan
  { name: 'Azman bin Hamdan', gender: 'M', pb: '13', dept: 'SEL', position: 'Jurutera Penyelenggaraan', salary: 6500, mode: 'O', head: true, months: 110, born: 1980 },
  { name: 'Yong Chee Keong', gender: 'M', pb: '13', dept: 'SEL', position: 'Juruteknik Elektrik', salary: 3100, mode: 'D', months: 61, born: 1988 },
  { name: 'Muhammad Hafiz bin Abdullah', gender: 'M', pb: '13', dept: 'SEL', position: 'Juruteknik Mekanikal', salary: 3000, mode: 'D', months: 43, born: 1991 },
  { name: 'Stanley anak Gani', gender: 'M', pb: '51', dept: 'SEL', position: 'Juruteknik Biomedikal', salary: 3400, mode: 'D', months: 48, born: 1990 },
  { name: 'Roslan bin Seman', gender: 'M', pb: '13', dept: 'SEL', position: 'Pemandu Ambulans', salary: 2300, mode: 'R', months: 84, born: 1984 },
  { name: 'Bujang bin Sapuan', gender: 'M', pb: '52', dept: 'SEL', position: 'Pekerja Am', salary: 1900, mode: 'D', months: 96, born: 1982 },
];

/** Applicants for the open postings. Invented like the staff. */
export const APPLICANTS: ReadonlyArray<{ name: string; gender: 'M' | 'F'; pb: string; born: number; posting: number }> = [
  { name: 'Nurul Izzati binti Hassan', gender: 'F', pb: '13', born: 2000, posting: 0 },
  { name: 'Grace anak Jimbun', gender: 'F', pb: '13', born: 1999, posting: 0 },
  { name: 'Lim Hui Xin', gender: 'F', pb: '13', born: 2001, posting: 0 },
  { name: 'Siti Nabilah binti Morshidi', gender: 'F', pb: '52', born: 1998, posting: 0 },
  { name: 'Brenda Lah Anyie', gender: 'F', pb: '53', born: 2000, posting: 0 },
  { name: 'Amirul Hakim bin Sulaiman', gender: 'M', pb: '13', born: 1999, posting: 1 },
  { name: 'Ting Yi Heng', gender: 'M', pb: '13', born: 1997, posting: 1 },
  { name: 'Vanessa anak Ugil', gender: 'F', pb: '50', born: 2000, posting: 1 },
  { name: 'Mohd Shahrul bin Bujang', gender: 'M', pb: '13', born: 1993, posting: 2 },
  { name: 'Edwin anak Nyabong', gender: 'M', pb: '13', born: 1995, posting: 2 },
  { name: 'Tan Wei Siong', gender: 'M', pb: '01', born: 1996, posting: 2 },
  { name: 'Hafsah binti Julaihi', gender: 'F', pb: '51', born: 2001, posting: 0 },
];

/** A MyKad number in its 12-digit stored form, matching the date of birth and gender. */
export function mykad(r: () => number, born: number, gender: 'M' | 'F', pb: string): { icNo: string; dateOfBirth: Date } {
  const month = between(r, 1, 12);
  const days = new Date(Date.UTC(born, month, 0)).getUTCDate();
  const day = between(r, 1, days);
  const yy = String(born % 100).padStart(2, '0');
  const serial = String(between(r, 0, 999)).padStart(3, '0');
  const odd = [1, 3, 5, 7, 9];
  const even = [0, 2, 4, 6, 8];
  const last = pick(r, gender === 'M' ? odd : even);
  const icNo = `${yy}${String(month).padStart(2, '0')}${String(day).padStart(2, '0')}${pb}${serial}${String(last)}`;
  return { icNo, dateOfBirth: new Date(Date.UTC(born, month - 1, day)) };
}

/** A Malaysian mobile number, digits only, as the staff screens store them. */
export function mobile(r: () => number): string {
  const prefix = pick(r, ['013', '016', '019', '014', '011', '012', '017', '018']);
  const length = prefix === '011' ? 8 : 7;
  let rest = String(between(r, 2, 9));
  while (rest.length < length) rest += String(between(r, 0, 9));
  return `${prefix}${rest}`;
}

const STREETS = [
  'Jalan Pedada', 'Jalan Lanang', 'Jalan Oya', 'Jalan Salim', 'Jalan Teku', 'Jalan Ulu Oya',
  'Jalan Bukit Lima', 'Jalan Deshon', 'Jalan Kampung Nyabor', 'Jalan Tunku Osman', 'Jalan Sentosa',
  'Jalan Wong King Huo', 'Jalan Upper Lanang', 'Jalan Brooke',
];
const AREAS = ['Taman Sri Dagang', 'Taman Muhibbah', 'Taman Rejang', 'Sibu Jaya', 'Taman Bandar Baru', 'Kampung Bahagia Jaya'];

export function address(r: () => number): { addressLine1: string; addressLine2: string; city: string; state: string; postcode: string } {
  const sibuJaya = r() < 0.2;
  return {
    addressLine1: `No. ${String(between(r, 1, 88))}, Lorong ${String(between(r, 1, 14))}`,
    addressLine2: sibuJaya ? 'Sibu Jaya' : `${pick(r, STREETS)}, ${pick(r, AREAS)}`,
    city: 'Sibu',
    state: 'Sarawak',
    postcode: sibuJaya ? '96000' : pick(r, ['96000', '96007', '96008', '96009']),
  };
}

const BANKS: ReadonlyArray<{ name: string; digits: number }> = [
  { name: 'Maybank', digits: 12 },
  { name: 'CIMB Bank', digits: 10 },
  { name: 'Public Bank', digits: 10 },
  { name: 'RHB Bank', digits: 14 },
  { name: 'Bank Islam', digits: 14 },
  { name: 'Hong Leong Bank', digits: 11 },
  { name: 'AmBank', digits: 13 },
  { name: 'Bank Rakyat', digits: 12 },
  { name: 'BSN', digits: 16 },
];

export function bank(r: () => number): { bankName: string; accountNo: string } {
  const choice = pick(r, BANKS);
  let accountNo = String(between(r, 1, 9));
  while (accountNo.length < choice.digits) accountNo += String(between(r, 0, 9));
  return { bankName: choice.name, accountNo };
}

/** `firstname.lastname@hospital.example`, from the name as printed. */
export function emailFor(name: string, taken: Set<string>): string {
  const words = name
    .replace(/^Dr\.\s+/, '')
    .replace(/\b(bin|binti|anak|a\/l|a\/p)\b/gi, ' ')
    .toLowerCase()
    .split(/[^a-z]+/)
    .filter((word) => word !== '');
  const base = words.length > 1 ? `${words[0]}.${words.at(-1)}` : (words[0] ?? 'staf');
  let email = `${base}@hospital.example`;
  let n = 2;
  while (taken.has(email)) email = `${base}${String(n++)}@hospital.example`;
  taken.add(email);
  return email;
}

/** Initials for the generated avatar: the first letters of the first two meaningful words. */
export function initials(name: string): string {
  const words = name
    .replace(/^Dr\.\s+/, '')
    .split(/\s+/)
    .filter((word) => !/^(bin|binti|anak|a\/l|a\/p)$/i.test(word));
  return words
    .slice(0, 2)
    .map((word) => word[0]?.toUpperCase() ?? '')
    .join('');
}
