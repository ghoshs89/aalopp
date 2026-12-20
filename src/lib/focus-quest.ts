/**
 * Featured "Race Track Focus Quest" pack targeting Aishik's highest-leverage IXL growth areas:
 * Measurement & Data, Quadrilaterals, Rounding, and Opinion-Evidence.
 */
export const FOCUS_IXL_ID = "focus:ixl";

export function isFocusIxlSkill(code: string): boolean {
  return (
    code.startsWith("MATH-MD-") ||
    code === "MATH-GEO-QUADRILATERALS" ||
    code === "MATH-NBT-ROUNDING" ||
    code === "LANG-EN-OPINION-EVIDENCE"
  );
}
