export const documentTypes = [
  "Aadhaar",
  "Driving licence",
  "Passport",
  "Voter ID",
  "PAN card",
  "Other ID",
] as const;
export type DocumentType = (typeof documentTypes)[number];
export function isDocumentType(value: unknown): value is DocumentType {
  return documentTypes.some((type) => type === value);
}
