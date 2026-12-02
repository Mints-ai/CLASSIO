export const MANAGEMENT_STORAGE_KEY = "classio-management-bento-v1";

export interface PupilRecord {
  id: string;
  name: string;
  grade: string;
  guardian: string;
  attendance: "Present" | "Absent" | "Not marked";
  annualFee: number;
  paidFee: number;
}

export const DEMO_PUPIL_RECORDS: PupilRecord[] = [
  { id: "p1", name: "Diya Shah", grade: "1A", guardian: "Nila Shah", attendance: "Present", annualFee: 48000, paidFee: 48000 },
  { id: "p2", name: "Ishan Rao", grade: "1A", guardian: "Sonia Rao", attendance: "Present", annualFee: 48000, paidFee: 32000 },
  { id: "p3", name: "Tara Singh", grade: "2A", guardian: "Amrita Singh", attendance: "Present", annualFee: 48000, paidFee: 24000 },
  { id: "p4", name: "Dev Sharma", grade: "2A", guardian: "Ritu Sharma", attendance: "Absent", annualFee: 48000, paidFee: 48000 },
  { id: "p5", name: "Arjun Iyer", grade: "3A", guardian: "Kavita Iyer", attendance: "Present", annualFee: 48000, paidFee: 18000 },
  { id: "p6", name: "Mira Patel", grade: "3A", guardian: "Neha Patel", attendance: "Present", annualFee: 48000, paidFee: 48000 },
  { id: "anaya", name: "Anaya Nair", grade: "4A", guardian: "Priya Nair", attendance: "Not marked", annualFee: 48000, paidFee: 30000 },
  { id: "p8", name: "Kabir Thomas", grade: "4A", guardian: "Leena Thomas", attendance: "Present", annualFee: 48000, paidFee: 48000 },
];

const INR_FORMATTER = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});
export const formatINR = (amount: number) => INR_FORMATTER.format(amount);
